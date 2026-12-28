// Standalone Community Auth Middleware — Supabase Auth JWT Only
// Zero Firebase dependency, zero hardcoded URLs, zero hardcoded fallback keys, zero hardcoded admin emails.

import type { NextFunction, Request, Response } from 'express';

export interface StandaloneCommunityUser {
  uid: string;
  email: string;
  role: 'admin' | 'user';
  displayName?: string;
  photoURL?: string;
  provider: 'supabase';
}

export interface StandaloneAuthenticatedRequest extends Request {
  communityUser?: StandaloneCommunityUser;
}

export interface AuthVerifierConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  adminEmails: Set<string>;
}

export function loadStandaloneAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthVerifierConfig {
  const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (
    env.SUPABASE_PUBLISHABLE_KEY ||
    env.SUPABASE_ANON_KEY ||
    env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  const rawAdmins = (env.COMMUNITY_ADMIN_EMAILS || '').trim();
  const adminEmails = new Set(
    rawAdmins
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );

  return { supabaseUrl, supabaseAnonKey, adminEmails };
}

export function extractBearerToken(authorizationHeader: string | undefined): string | null {
  if (!authorizationHeader || typeof authorizationHeader !== 'string') return null;
  const trimmed = authorizationHeader.trim();
  if (!trimmed.toLowerCase().startsWith('bearer ')) return null;
  const token = trimmed.slice(7).trim();
  if (!token || token.length < 16 || token.length > 8192) return null;
  return token;
}

export function createStandaloneAuthMiddleware(
  configOverride?: AuthVerifierConfig,
  fetchFn: typeof fetch = fetch
) {
  const getConfig = () => configOverride || loadStandaloneAuthConfig();

  async function verifyToken(token: string): Promise<StandaloneCommunityUser | null> {
    const config = getConfig();
    if (!config.supabaseUrl || !config.supabaseAnonKey) {
      throw new Error('Standalone Community auth is not configured (missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY).');
    }

    const res = await fetchFn(`${config.supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: config.supabaseAnonKey
      }
    });

    if (!res.ok) return null;

    const payload = (await res.json()) as {
      id?: unknown;
      email?: unknown;
      user_metadata?: Record<string, unknown>;
    };

    const uid = typeof payload?.id === 'string' ? payload.id.trim() : '';
    const email = typeof payload?.email === 'string' ? payload.email.trim().toLowerCase() : '';
    if (!uid || !email) return null;

    const meta = payload.user_metadata || {};
    const displayName =
      typeof meta.full_name === 'string'
        ? meta.full_name
        : typeof meta.name === 'string'
        ? meta.name
        : undefined;
    const photoURL = typeof meta.avatar_url === 'string' ? meta.avatar_url : undefined;

    return {
      uid,
      email,
      role: config.adminEmails.has(email) ? 'admin' : 'user',
      displayName,
      photoURL,
      provider: 'supabase'
    };
  }

  async function requireCommunityUser(req: StandaloneAuthenticatedRequest, res: Response, next: NextFunction) {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({
        success: false,
        error: { code: 'AUTH_REQUIRED', message: 'Sign in required to access Community.' },
        timestamp: new Date().toISOString()
      });
    }

    try {
      const user = await verifyToken(token);
      if (!user) {
        return res.status(401).json({
          success: false,
          error: { code: 'INVALID_SESSION', message: 'Your session is invalid or expired. Please sign in again.' },
          timestamp: new Date().toISOString()
        });
      }
      req.communityUser = user;
      return next();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication service unavailable.';
      return res.status(503).json({
        success: false,
        error: { code: 'AUTH_UNAVAILABLE', message: msg },
        timestamp: new Date().toISOString()
      });
    }
  }

  async function optionalCommunityUser(req: StandaloneAuthenticatedRequest, _res: Response, next: NextFunction) {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) return next();

    try {
      const user = await verifyToken(token);
      if (user) req.communityUser = user;
    } catch {
      // Optional auth treats verifier failures as unauthenticated read.
    }
    return next();
  }

  return { verifyToken, requireCommunityUser, optionalCommunityUser };
}
