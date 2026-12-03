import { WatchProgress } from '../../types/index';
import {
  buildProgressKey,
  getRecordTimestampMs,
  mergeProgressCollections,
  normalizeProgressInput
} from './PlaybackProgressResolver';

export const GUEST_BROWSER_ID_KEY = 'ultra_guest_browser_id';
export const GUEST_PROGRESS_STORAGE_KEY = 'ultrastream_guest_watch_progress_v1';
export const MEMBER_PROGRESS_KEY_PREFIX = 'ultra_watch_progress_v2_';

const LEGACY_CLOUD_CACHE_PREFIX = 'ultra_cloud_progress_cache_';
const LEGACY_CLOUD_PENDING_PREFIX = 'ultra_cloud_progress_pending_';
const MAX_STORED_RECORDS_PER_SCOPE = 250;

export interface LocalScopeRef {
  userId?: string | null;
  profileId?: string | null;
}

interface StoredProgressEnvelopeV2 {
  schemaVersion: 2;
  scopeKey: string;
  updatedAt: string;
  records: WatchProgress[];
}

function getStorageSafe(): Storage | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }
  if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
    try {
      return (globalThis as any).localStorage as Storage;
    } catch {
      return null;
    }
  }
  return null;
}

function sanitizeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function resolveScopeStorageKey(scope?: LocalScopeRef | null): {
  isMember: boolean;
  scopeId: string;
  storageKey: string;
  userId?: string;
  profileId?: string;
} {
  const userId = scope?.userId?.trim();
  const profileId = scope?.profileId?.trim();
  if (userId && profileId && profileId !== 'guest') {
    const scopeId = `${sanitizeSegment(userId)}_${sanitizeSegment(profileId)}`;
    return {
      isMember: true,
      scopeId,
      storageKey: `${MEMBER_PROGRESS_KEY_PREFIX}${scopeId}`,
      userId,
      profileId
    };
  }
  return {
    isMember: false,
    scopeId: 'guest',
    storageKey: GUEST_PROGRESS_STORAGE_KEY
  };
}

/**
 * Unified localStorage-first progress persistence layer supporting BOTH:
 * 1. Guest visitors (isolated in `ultrastream_guest_watch_progress_v1`)
 * 2. Signed-in ULTRA+ members & profiles (strictly isolated per `userId_profileId`)
 *
 * Includes schema versioning, transparent legacy migration, corrupt-JSON self-healing,
 * and quota-exceeded pruning so active playback writes never crash or disappear silently.
 */
export class LocalProgressStorage {
  public isStorageAvailable(): boolean {
    const storage = getStorageSafe();
    if (!storage) return false;
    try {
      const probeKey = '__ultra_storage_probe__';
      storage.setItem(probeKey, '1');
      storage.removeItem(probeKey);
      return true;
    } catch {
      return false;
    }
  }

  public getOrCreateGuestBrowserId(): string {
    const storage = getStorageSafe();
    if (!storage) return 'guest_ephemeral';
    try {
      const existing = storage.getItem(GUEST_BROWSER_ID_KEY);
      if (existing && existing.trim()) return existing;
      const created = `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      storage.setItem(GUEST_BROWSER_ID_KEY, created);
      return created;
    } catch {
      return 'guest_ephemeral';
    }
  }

  private parseStoredPayload(raw: string | null): { records: WatchProgress[]; corrupt: boolean } {
    if (!raw) return { records: [], corrupt: false };
    try {
      const parsed = JSON.parse(raw);
      let rawList: unknown[] | null = null;
      if (Array.isArray(parsed)) {
        rawList = parsed;
      } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as StoredProgressEnvelopeV2).records)) {
        rawList = (parsed as StoredProgressEnvelopeV2).records;
      } else {
        return { records: [], corrupt: true };
      }

      const valid: WatchProgress[] = [];
      for (const entry of rawList) {
        if (!entry || typeof entry !== 'object') continue;
        const normalized = normalizeProgressInput(entry as any);
        if (normalized) {
          valid.push(normalized);
        }
      }
      return { records: mergeProgressCollections(valid, []), corrupt: false };
    } catch {
      return { records: [], corrupt: true };
    }
  }

  private writeWithQuotaRecovery(storage: Storage, storageKey: string, scopeId: string, records: WatchProgress[]): boolean {
    const trimmed = [...records]
      .sort((a, b) => getRecordTimestampMs(b) - getRecordTimestampMs(a))
      .slice(0, MAX_STORED_RECORDS_PER_SCOPE);

    const serialize = (list: WatchProgress[]) =>
      JSON.stringify({
        schemaVersion: 2,
        scopeKey: scopeId,
        updatedAt: new Date().toISOString(),
        records: list
      } satisfies StoredProgressEnvelopeV2);

    try {
      storage.setItem(storageKey, serialize(trimmed));
      return true;
    } catch {
      // QuotaExceeded recovery: prune hidden items first, then completed, then oldest entries
      const activeOnly = trimmed.filter((r) => !r.hiddenFromContinueWatching && !r.completed);
      const completedOnly = trimmed.filter((r) => !r.hiddenFromContinueWatching && r.completed);
      const hiddenOnly = trimmed.filter((r) => r.hiddenFromContinueWatching);

      const candidatePools: WatchProgress[][] = [
        [...activeOnly, ...completedOnly.slice(0, 30)],
        [...activeOnly, ...hiddenOnly.slice(0, 15)],
        activeOnly.slice(0, 50),
        activeOnly.slice(0, 20),
        activeOnly.slice(0, 5),
        activeOnly.slice(0, 1)
      ];

      for (const pool of candidatePools) {
        if (pool.length === 0) continue;
        try {
          storage.setItem(storageKey, serialize(pool));
          return true;
        } catch {
          // try tighter pool
        }
      }
      return false;
    }
  }

  private migrateLegacyMemberStorageIfNeeded(
    storage: Storage,
    userId: string,
    profileId: string,
    targetStorageKey: string,
    scopeId: string
  ): WatchProgress[] {
    const suffix = `${userId}_${profileId}`;
    const legacyCache = this.parseStoredPayload(storage.getItem(`${LEGACY_CLOUD_CACHE_PREFIX}${suffix}`)).records;
    const legacyPending = this.parseStoredPayload(storage.getItem(`${LEGACY_CLOUD_PENDING_PREFIX}${suffix}`)).records;
    const merged = mergeProgressCollections(legacyCache, legacyPending);
    if (merged.length > 0) {
      this.writeWithQuotaRecovery(storage, targetStorageKey, scopeId, merged);
    }
    return merged;
  }

  public loadAllSync(scope?: LocalScopeRef | null): {
    ok: boolean;
    records: WatchProgress[];
    recoveredFromCorruption?: boolean;
  } {
    const storage = getStorageSafe();
    if (!storage) return { ok: false, records: [] };

    const resolved = resolveScopeStorageKey(scope);
    let raw: string | null = null;
    try {
      raw = storage.getItem(resolved.storageKey);
    } catch {
      return { ok: false, records: [] };
    }

    if (!raw && resolved.isMember && resolved.userId && resolved.profileId) {
      const migrated = this.migrateLegacyMemberStorageIfNeeded(
        storage,
        resolved.userId,
        resolved.profileId,
        resolved.storageKey,
        resolved.scopeId
      );
      return { ok: true, records: migrated };
    }

    const parsed = this.parseStoredPayload(raw);
    if (parsed.corrupt) {
      try {
        storage.removeItem(resolved.storageKey);
      } catch {
        // ignore
      }
      return { ok: true, records: [], recoveredFromCorruption: true };
    }

    return { ok: true, records: parsed.records };
  }

  public getForItemSync(
    scope: LocalScopeRef | null | undefined,
    tmdbId: number,
    type: 'movie' | 'tv',
    seasonNumber?: number,
    episodeNumber?: number
  ): WatchProgress | null {
    const { records } = this.loadAllSync(scope);
    const targetKey = buildProgressKey(tmdbId, type, seasonNumber, episodeNumber);
    return (
      records.find(
        (r) => buildProgressKey(r.tmdbId, r.type, r.seasonNumber, r.episodeNumber) === targetKey
      ) || null
    );
  }

  public saveSync(
    scope: LocalScopeRef | null | undefined,
    progress: WatchProgress,
    options?: { forceOverwrite?: boolean }
  ): { ok: boolean; records: WatchProgress[]; saved: WatchProgress | null } {
    const resolved = resolveScopeStorageKey(scope);
    const normalized = normalizeProgressInput({
      ...progress,
      userId: resolved.isMember ? resolved.userId : undefined,
      profileId: resolved.isMember ? resolved.profileId : 'guest'
    });

    if (!normalized) {
      return { ok: this.isStorageAvailable(), records: this.loadAllSync(scope).records, saved: null };
    }

    const storage = getStorageSafe();
    if (!storage) {
      return { ok: false, records: [], saved: null };
    }

    const ownerPrefix = resolved.isMember ? resolved.profileId! : `guest_${this.getOrCreateGuestBrowserId()}`;
    const targetKey = buildProgressKey(
      normalized.tmdbId,
      normalized.type,
      normalized.seasonNumber,
      normalized.episodeNumber
    );

    const { records } = this.loadAllSync(scope);
    const existing = records.find(
      (r) => buildProgressKey(r.tmdbId, r.type, r.seasonNumber, r.episodeNumber) === targetKey
    );

    const baseTime = existing ? Math.max(Date.now(), getRecordTimestampMs(existing) + 1) : Date.now();
    const recordToSave: WatchProgress = {
      ...normalized,
      id: normalized.id || `${ownerPrefix}_${targetKey}`,
      lastWatchedAt: options?.forceOverwrite ? new Date(baseTime).toISOString() : normalized.lastWatchedAt,
      updatedAt: options?.forceOverwrite ? new Date(baseTime).toISOString() : normalized.updatedAt
    };

    const merged = options?.forceOverwrite
      ? [
          recordToSave,
          ...records.filter(
            (r) => buildProgressKey(r.tmdbId, r.type, r.seasonNumber, r.episodeNumber) !== targetKey
          )
        ]
      : mergeProgressCollections(records, [recordToSave]);

    const ok = this.writeWithQuotaRecovery(storage, resolved.storageKey, resolved.scopeId, merged);
    const storedRecord =
      merged.find(
        (r) => buildProgressKey(r.tmdbId, r.type, r.seasonNumber, r.episodeNumber) === targetKey
      ) || recordToSave;

    return { ok, records: merged, saved: ok ? storedRecord : recordToSave };
  }

  public hideFromContinueWatchingSync(
    scope: LocalScopeRef | null | undefined,
    tmdbId: number,
    type: 'movie' | 'tv',
    seasonNumber?: number,
    episodeNumber?: number
  ): { ok: boolean; records: WatchProgress[] } {
    const storage = getStorageSafe();
    if (!storage) return { ok: false, records: [] };

    const resolved = resolveScopeStorageKey(scope);
    const { records } = this.loadAllSync(scope);
    const targetKey = buildProgressKey(tmdbId, type, seasonNumber, episodeNumber);

    let found = false;
    const updated = records.map((rec) => {
      if (buildProgressKey(rec.tmdbId, rec.type, rec.seasonNumber, rec.episodeNumber) === targetKey) {
        found = true;
        const bumpMs = Math.max(Date.now(), getRecordTimestampMs(rec) + 1, Date.parse(rec.updatedAt || '0') + 1);
        return {
          ...rec,
          hiddenFromContinueWatching: true,
          updatedAt: new Date(bumpMs).toISOString()
        };
      }
      return rec;
    });

    if (!found) {
      return { ok: true, records };
    }

    const ok = this.writeWithQuotaRecovery(storage, resolved.storageKey, resolved.scopeId, updated);
    return { ok, records: updated };
  }

  public clearAllContinueWatchingSync(scope: LocalScopeRef | null | undefined): {
    ok: boolean;
    records: WatchProgress[];
  } {
    const storage = getStorageSafe();
    if (!storage) return { ok: false, records: [] };

    const resolved = resolveScopeStorageKey(scope);
    const { records } = this.loadAllSync(scope);
    if (records.length === 0) return { ok: true, records: [] };

    const nowMs = Date.now();
    const updated = records.map((rec) => {
      const bumpMs = Math.max(nowMs, getRecordTimestampMs(rec) + 1, Date.parse(rec.updatedAt || '0') + 1);
      return {
        ...rec,
        hiddenFromContinueWatching: true,
        updatedAt: new Date(bumpMs).toISOString()
      };
    });

    const ok = this.writeWithQuotaRecovery(storage, resolved.storageKey, resolved.scopeId, updated);
    return { ok, records: updated };
  }

  public removeKeysSync(scope: LocalScopeRef | null | undefined, keysToRemove: string[]): boolean {
    const storage = getStorageSafe();
    if (!storage) return false;

    const resolved = resolveScopeStorageKey(scope);
    const removeSet = new Set(keysToRemove);
    const { records } = this.loadAllSync(scope);
    const remaining = records.filter(
      (r) => !removeSet.has(buildProgressKey(r.tmdbId, r.type, r.seasonNumber, r.episodeNumber))
    );

    if (remaining.length === 0) {
      try {
        storage.removeItem(resolved.storageKey);
        return true;
      } catch {
        return false;
      }
    }
    return this.writeWithQuotaRecovery(storage, resolved.storageKey, resolved.scopeId, remaining);
  }

  public clearScopeSync(scope: LocalScopeRef | null | undefined): boolean {
    const storage = getStorageSafe();
    if (!storage) return false;
    const resolved = resolveScopeStorageKey(scope);
    try {
      storage.removeItem(resolved.storageKey);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Legacy-compatible Guest wrapper delegating to unified LocalProgressStorage with guest scope.
 */
export class GuestLocalProgressStorage {
  private readonly core = new LocalProgressStorage();

  public isStorageAvailable(): boolean {
    return this.core.isStorageAvailable();
  }

  public getOrCreateGuestBrowserId(): string {
    return this.core.getOrCreateGuestBrowserId();
  }

  public loadAll(): { ok: boolean; records: WatchProgress[] } {
    const res = this.core.loadAllSync(null);
    return { ok: res.ok, records: res.records };
  }

  public getForItem(
    tmdbId: number,
    type: 'movie' | 'tv',
    seasonNumber?: number,
    episodeNumber?: number
  ): WatchProgress | null {
    return this.core.getForItemSync(null, tmdbId, type, seasonNumber, episodeNumber);
  }

  public save(
    progress: WatchProgress,
    options?: { forceOverwrite?: boolean }
  ): { ok: boolean; records: WatchProgress[]; saved: WatchProgress | null } {
    return this.core.saveSync(null, progress, options);
  }

  public hideFromContinueWatching(
    tmdbId: number,
    type: 'movie' | 'tv',
    seasonNumber?: number,
    episodeNumber?: number
  ): { ok: boolean; records: WatchProgress[] } {
    return this.core.hideFromContinueWatchingSync(null, tmdbId, type, seasonNumber, episodeNumber);
  }

  public restartProgress(
    tmdbId: number,
    type: 'movie' | 'tv',
    seasonNumber?: number,
    episodeNumber?: number
  ): { ok: boolean; records: WatchProgress[] } {
    const existing = this.getForItem(tmdbId, type, seasonNumber, episodeNumber);
    if (!existing) {
      return { ok: true, records: this.loadAll().records };
    }
    const nowIso = new Date().toISOString();
    const res = this.core.saveSync(
      null,
      {
        ...existing,
        currentTime: 0,
        percentage: 0,
        completed: false,
        hiddenFromContinueWatching: false,
        lastWatchedAt: nowIso,
        updatedAt: nowIso
      },
      { forceOverwrite: true }
    );
    return { ok: res.ok, records: res.records };
  }

  public clearAll(): boolean {
    return this.core.clearScopeSync(null);
  }

  public removeKeys(keysToRemove: string[]): boolean {
    return this.core.removeKeysSync(null, keysToRemove);
  }
}

export const localProgressStorage = new LocalProgressStorage();
export const guestLocalProgressStorage = new GuestLocalProgressStorage();
