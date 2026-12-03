// ULTRA+ Server-Authoritative Parental PIN Hashing, Verification & Signed Override Tokens
// Uses salted crypto.scryptSync + timingSafeEqual and HMAC-SHA256 short-lived override tokens.

import crypto from 'crypto';
import { supabaseAdmin, isServerSupabaseConfigured } from './supabaseServer';
import { ParentalOverrideTokenPayload } from '../../src/types/classification';
import { isValidUuid, resolveSupabaseProfileFilter } from '../../src/utils/profileIdentifier';

interface StoredPinRecord {
  profileId: string;
  userId: string;
  pinHash: string;
  pinSalt: string;
  updatedAt: string;
}

const PIN_KEY_LEN = 64;
const DEFAULT_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const EPHEMERAL_SERVER_SECRET =
  process.env.PARENTAL_TOKEN_SECRET ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  crypto.randomBytes(32).toString('hex');

class ParentalSecurityService {
  private memoryPinVault = new Map<string, StoredPinRecord>();

  private vaultKey(userId: string, profileId: string): string {
    return `${userId || 'guest'}:${profileId}`;
  }

  public normalizePinInput(rawPin: string): string {
    return String(rawPin || '').trim();
  }

  public validatePinFormat(rawPin: string): string | null {
    const clean = this.normalizePinInput(rawPin);
    if (!/^\d{4,8}$/.test(clean)) {
      return 'Parental PIN must be 4 to 8 numeric digits.';
    }
    return null;
  }

  public hashPin(pin: string, existingSalt?: string): { hash: string; salt: string } {
    const clean = this.normalizePinInput(pin);
    const salt = existingSalt || crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(clean, salt, PIN_KEY_LEN);
    return {
      hash: derived.toString('hex'),
      salt
    };
  }

  public verifyHash(pin: string, storedHash: string, storedSalt: string): boolean {
    if (!storedHash || !storedSalt) return false;
    try {
      const clean = this.normalizePinInput(pin);
      const derived = crypto.scryptSync(clean, storedSalt, PIN_KEY_LEN);
      const expected = Buffer.from(storedHash, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  private async fetchStoredPin(userId: string, profileId: string): Promise<StoredPinRecord | null> {
    const key = this.vaultKey(userId, profileId);
    const cached = this.memoryPinVault.get(key);
    if (cached) return cached;

    const profileFilter = resolveSupabaseProfileFilter({ profileId });
    if (isServerSupabaseConfigured && isValidUuid(userId) && profileFilter) {
      try {
        const { data, error } = await supabaseAdmin
          .from('profiles')
          .select('id, profile_id, user_id, pin_hash, pin_salt, pin, updated_at')
          .eq(profileFilter.column, profileFilter.value)
          .eq('user_id', userId)
          .maybeSingle();

        if (!error && data) {
          if (data.pin_hash && data.pin_salt) {
            const rec: StoredPinRecord = {
              profileId,
              userId,
              pinHash: data.pin_hash,
              pinSalt: data.pin_salt,
              updatedAt: data.updated_at || new Date().toISOString()
            };
            this.memoryPinVault.set(key, rec);
            return rec;
          }
          // One-time transparent upgrade if a legacy plaintext `pin` existed in Postgres row
          if (data.pin && /^\d{4,8}$/.test(String(data.pin).trim())) {
            const { hash, salt } = this.hashPin(String(data.pin));
            await supabaseAdmin
              .from('profiles')
              .update({
                pin_hash: hash,
                pin_salt: salt,
                pin: null,
                is_locked: true,
                updated_at: new Date().toISOString()
              })
              .eq(profileFilter.column, profileFilter.value)
              .eq('user_id', userId);

            const rec: StoredPinRecord = {
              profileId,
              userId,
              pinHash: hash,
              pinSalt: salt,
              updatedAt: new Date().toISOString()
            };
            this.memoryPinVault.set(key, rec);
            return rec;
          }
        }
      } catch {
        // Fallback cleanly to memory vault if Supabase unavailable
      }
    }

    return null;
  }

  public async getPinStatus(userId: string, profileId: string): Promise<{ hasPin: boolean }> {
    const record = await this.fetchStoredPin(userId, profileId);
    return { hasPin: Boolean(record?.pinHash && record?.pinSalt) };
  }

  public async setPin(params: {
    userId: string;
    profileId: string;
    newPin: string;
    currentPin?: string;
    allowOverrideWithoutCurrent?: boolean;
  }): Promise<{ hasPin: boolean; token: string }> {
    const formatError = this.validatePinFormat(params.newPin);
    if (formatError) {
      throw new Error(formatError);
    }

    const existing = await this.fetchStoredPin(params.userId, params.profileId);
    if (existing && !params.allowOverrideWithoutCurrent) {
      if (!params.currentPin || !this.verifyHash(params.currentPin, existing.pinHash, existing.pinSalt)) {
        throw new Error('Current Parental PIN is incorrect.');
      }
    }

    const { hash, salt } = this.hashPin(params.newPin);
    const updatedAt = new Date().toISOString();
    const record: StoredPinRecord = {
      profileId: params.profileId,
      userId: params.userId || 'guest',
      pinHash: hash,
      pinSalt: salt,
      updatedAt
    };

    this.memoryPinVault.set(this.vaultKey(record.userId, record.profileId), record);

    const profileFilter = resolveSupabaseProfileFilter({ profileId: params.profileId });
    if (isServerSupabaseConfigured && isValidUuid(record.userId) && profileFilter) {
      try {
        await supabaseAdmin
          .from('profiles')
          .update({
            pin_hash: hash,
            pin_salt: salt,
            pin: null,
            is_locked: true,
            updated_at: updatedAt
          })
          .eq(profileFilter.column, profileFilter.value)
          .eq('user_id', record.userId);
      } catch {
        // Ignore if optional columns not yet applied remotely
      }
    }

    const token = this.createOverrideToken({
      userId: record.userId,
      profileId: params.profileId,
      action: 'modify_controls'
    });

    return { hasPin: true, token };
  }

  public async verifyPin(params: {
    userId: string;
    profileId: string;
    pin: string;
    action: ParentalOverrideTokenPayload['action'];
    tmdbId?: number;
  }): Promise<{ verified: boolean; token?: string; expiresAt?: number }> {
    const existing = await this.fetchStoredPin(params.userId || 'guest', params.profileId);
    if (!existing) {
      return { verified: false };
    }

    const ok = this.verifyHash(params.pin, existing.pinHash, existing.pinSalt);
    if (!ok) {
      return { verified: false };
    }

    const exp = Date.now() + DEFAULT_TOKEN_TTL_MS;
    const token = this.createOverrideToken({
      userId: params.userId || 'guest',
      profileId: params.profileId,
      action: params.action,
      tmdbId: params.tmdbId,
      exp
    });

    return { verified: true, token, expiresAt: exp };
  }

  public async removePin(params: {
    userId: string;
    profileId: string;
    currentPin: string;
  }): Promise<{ hasPin: boolean }> {
    const existing = await this.fetchStoredPin(params.userId || 'guest', params.profileId);
    if (existing) {
      if (!params.currentPin || !this.verifyHash(params.currentPin, existing.pinHash, existing.pinSalt)) {
        throw new Error('Current Parental PIN is incorrect.');
      }
    }

    const key = this.vaultKey(params.userId || 'guest', params.profileId);
    this.memoryPinVault.delete(key);

    const profileFilter = resolveSupabaseProfileFilter({ profileId: params.profileId });
    if (isServerSupabaseConfigured && isValidUuid(params.userId) && profileFilter) {
      try {
        await supabaseAdmin
          .from('profiles')
          .update({
            pin_hash: null,
            pin_salt: null,
            pin: null,
            is_locked: false,
            updated_at: new Date().toISOString()
          })
          .eq(profileFilter.column, profileFilter.value)
          .eq('user_id', params.userId);
      } catch {
        // Ignore if optional columns unavailable remotely
      }
    }

    return { hasPin: false };
  }

  public createOverrideToken(params: {
    userId: string;
    profileId: string;
    action: ParentalOverrideTokenPayload['action'];
    tmdbId?: number;
    exp?: number;
  }): string {
    const payload: ParentalOverrideTokenPayload = {
      userId: params.userId || 'guest',
      profileId: params.profileId,
      action: params.action,
      tmdbId: params.tmdbId,
      exp: params.exp || Date.now() + DEFAULT_TOKEN_TTL_MS
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', EPHEMERAL_SERVER_SECRET)
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  public verifyOverrideToken(
    token?: string | null,
    expected?: {
      profileId?: string;
      action?: ParentalOverrideTokenPayload['action'];
      tmdbId?: number;
    }
  ): { valid: boolean; payload?: ParentalOverrideTokenPayload } {
    if (!token || typeof token !== 'string' || !token.includes('.')) {
      return { valid: false };
    }

    try {
      const [encoded, providedSig] = token.split('.');
      if (!encoded || !providedSig) return { valid: false };

      const expectedSig = crypto
        .createHmac('sha256', EPHEMERAL_SERVER_SECRET)
        .update(encoded)
        .digest('base64url');

      const a = Buffer.from(providedSig, 'utf8');
      const b = Buffer.from(expectedSig, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return { valid: false };
      }

      const payload = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8')
      ) as ParentalOverrideTokenPayload;

      if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
        return { valid: false };
      }

      if (expected?.profileId && payload.profileId !== expected.profileId) {
        return { valid: false };
      }
      if (expected?.action && payload.action !== expected.action) {
        return { valid: false };
      }
      if (
        typeof expected?.tmdbId === 'number' &&
        typeof payload.tmdbId === 'number' &&
        payload.tmdbId !== expected.tmdbId
      ) {
        return { valid: false };
      }

      return { valid: true, payload };
    } catch {
      return { valid: false };
    }
  }
}

export const parentalSecurityService = new ParentalSecurityService();
