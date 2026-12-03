import { WatchProgress } from '../../types/index';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import {
  buildProgressKey,
  buildScopedProgressRecordId,
  getRecordFreshnessMs,
  mergeProgressCollections,
  normalizeProgressInput
} from './PlaybackProgressResolver';
import { localProgressStorage } from './GuestLocalProgressStorage';

function isMissingTableError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const status = Number(error.status || error.statusCode || 0);
  const msg = String(error.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    status === 404 ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('relation')
  );
}

function mapRowToWatchProgress(row: any): WatchProgress | null {
  if (!row) return null;
  return normalizeProgressInput({
    id: row.id,
    userId: row.user_id,
    profileId: row.profile_id,
    contentId: Number(row.tmdb_id),
    tmdbId: Number(row.tmdb_id),
    type: row.content_type === 'tv' ? 'tv' : 'movie',
    title: row.title || `Title #${row.tmdb_id}`,
    posterPath: row.poster_path ?? null,
    backdropPath: row.backdrop_path ?? null,
    seasonNumber: row.season_number ?? undefined,
    episodeNumber: row.episode_number ?? undefined,
    episodeTitle: row.episode_title ?? undefined,
    currentTime: Number(row.position_seconds || 0),
    duration: Number(row.duration_seconds || 0),
    percentage: Number(row.progress_percent || 0),
    completed: Boolean(row.completed),
    providerId: row.provider_id || 'cinesrc',
    hiddenFromContinueWatching: Boolean(row.hidden_from_continue),
    lastWatchedAt: row.last_watched_at || row.updated_at,
    updatedAt: row.updated_at || row.last_watched_at
  });
}

function buildRowFromProgress(userId: string, profileId: string, p: WatchProgress) {
  const id = buildScopedProgressRecordId(profileId, p.tmdbId, p.type, p.seasonNumber, p.episodeNumber);
  const nowIso = new Date().toISOString();
  return {
    id,
    user_id: userId,
    profile_id: profileId,
    tmdb_id: p.tmdbId,
    content_type: p.type,
    title: p.title,
    poster_path: p.posterPath ?? null,
    backdrop_path: p.backdropPath ?? null,
    season_number: p.type === 'tv' ? (p.seasonNumber ?? 1) : null,
    episode_number: p.type === 'tv' ? (p.episodeNumber || 1) : null,
    episode_title: p.episodeTitle ?? null,
    position_seconds: Math.max(0, Math.round(p.currentTime)),
    duration_seconds: Math.max(0, Math.round(p.duration)),
    progress_percent: Math.min(100, Math.max(0, Number(p.percentage || 0))),
    completed: Boolean(p.completed),
    hidden_from_continue: Boolean(p.hiddenFromContinueWatching),
    provider_id: p.providerId || 'cinesrc',
    last_watched_at: p.lastWatchedAt || p.updatedAt || nowIso,
    updated_at: p.updatedAt || nowIso
  };
}

export class SupabaseProgressStorage {
  private cloudTableUnavailable = false;
  private loggedMissingTableOnce = false;

  public isCloudOptionalUnavailable(): boolean {
    return this.cloudTableUnavailable || !isSupabaseConfigured;
  }

  public resetCircuitBreakerForTests(): void {
    this.cloudTableUnavailable = false;
    this.loggedMissingTableOnce = false;
  }

  private tripCircuitBreakerIfMissingTable(error: any): boolean {
    if (isMissingTableError(error)) {
      this.cloudTableUnavailable = true;
      if (!this.loggedMissingTableOnce) {
        this.loggedMissingTableOnce = true;
        console.info(
          '[SupabaseProgressStorage] Optional cloud table watch_progress unavailable; running cleanly in browser-local mode.'
        );
      }
      return true;
    }
    return false;
  }

  public clearAllMemberLocalCaches(): void {
    // Only clear legacy un-scoped temp keys if present; never wipe v2 profile-scoped local storage
    // so authenticated users keep offline/local progress intact across sign-out and sign-in.
    if (typeof window === 'undefined') return;
    try {
      const legacyPrefixes = ['ultra_cloud_progress_cache_', 'ultra_cloud_progress_pending_'];
      const toDelete: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && legacyPrefixes.some((p) => k.startsWith(p))) {
          toDelete.push(k);
        }
      }
      toDelete.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // ignore
    }
  }

  /**
   * Optional cloud reconciliation against Supabase (`public.watch_progress`).
   * Never throws or blocks if the SQL migration has not been applied; merges cleanly with scoped localStorage.
   */
  public async loadAll(
    userId: string,
    profileId: string
  ): Promise<{ ok: boolean; records: WatchProgress[]; cloudReachable: boolean }> {
    if (!userId || !profileId) {
      return { ok: false, records: [], cloudReachable: false };
    }

    const localLoaded = localProgressStorage.loadAllSync({ userId, profileId });

    if (this.isCloudOptionalUnavailable()) {
      return {
        ok: true,
        records: localLoaded.records,
        cloudReachable: false
      };
    }

    try {
      const { data, error } = await supabase
        .from('watch_progress')
        .select('*')
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .order('last_watched_at', { ascending: false });

      if (error) {
        this.tripCircuitBreakerIfMissingTable(error);
        return {
          ok: true,
          records: localLoaded.records,
          cloudReachable: false
        };
      }

      const cloudRecords = (data || [])
        .map(mapRowToWatchProgress)
        .filter((r): r is WatchProgress => Boolean(r));

      const merged = mergeProgressCollections(localLoaded.records, cloudRecords);

      // Push any strictly newer local records up to cloud cleanly
      const cloudMap = new Map<string, WatchProgress>();
      cloudRecords.forEach((rec) => {
        cloudMap.set(buildProgressKey(rec.tmdbId, rec.type, rec.seasonNumber, rec.episodeNumber), rec);
      });

      const localNewer = localLoaded.records.filter((loc) => {
        const key = buildProgressKey(loc.tmdbId, loc.type, loc.seasonNumber, loc.episodeNumber);
        const existingCloud = cloudMap.get(key);
        return !existingCloud || getRecordFreshnessMs(loc) > getRecordFreshnessMs(existingCloud);
      });

      if (localNewer.length > 0) {
        const rows = localNewer.map((p) => buildRowFromProgress(userId, profileId, p));
        await supabase.from('watch_progress').upsert(rows, { onConflict: 'id' });
      }

      // Update scoped localStorage with merged result
      for (const item of merged) {
        if (cloudMap.has(buildProgressKey(item.tmdbId, item.type, item.seasonNumber, item.episodeNumber))) {
          localProgressStorage.saveSync({ userId, profileId }, item);
        }
      }

      return { ok: true, records: merged, cloudReachable: true };
    } catch {
      return {
        ok: true,
        records: localLoaded.records,
        cloudReachable: false
      };
    }
  }

  /**
   * Optional background cloud write for signed-in profiles.
   */
  public async save(
    userId: string,
    profileId: string,
    progress: WatchProgress,
    options?: { forceOverwrite?: boolean }
  ): Promise<{ ok: boolean; syncedToCloud: boolean; saved: WatchProgress | null }> {
    const localResult = localProgressStorage.saveSync({ userId, profileId }, progress, options);
    const saved = localResult.saved;
    if (!saved) {
      return { ok: false, syncedToCloud: false, saved: null };
    }

    if (this.isCloudOptionalUnavailable()) {
      return { ok: localResult.ok, syncedToCloud: false, saved };
    }

    try {
      const rowPayload = buildRowFromProgress(userId, profileId, saved);
      if (!options?.forceOverwrite) {
        const { data: remoteExisting, error: fetchErr } = await supabase
          .from('watch_progress')
          .select('*')
          .eq('user_id', userId)
          .eq('profile_id', profileId)
          .eq('id', rowPayload.id)
          .maybeSingle();

        if (fetchErr) {
          this.tripCircuitBreakerIfMissingTable(fetchErr);
          return { ok: true, syncedToCloud: false, saved };
        }

        const mappedRemote = mapRowToWatchProgress(remoteExisting);
        if (mappedRemote && getRecordFreshnessMs(mappedRemote) > getRecordFreshnessMs(saved)) {
          localProgressStorage.saveSync({ userId, profileId }, mappedRemote);
          return { ok: true, syncedToCloud: true, saved: mappedRemote };
        }
      }

      const { data: upserted, error } = await supabase
        .from('watch_progress')
        .upsert(rowPayload, { onConflict: 'id' })
        .select('*')
        .maybeSingle();

      if (error) {
        this.tripCircuitBreakerIfMissingTable(error);
        return { ok: true, syncedToCloud: false, saved };
      }

      const persisted = mapRowToWatchProgress(upserted) || saved;
      localProgressStorage.saveSync({ userId, profileId }, persisted);
      void this.syncWatchHistoryEntry(userId, profileId, persisted);
      return { ok: true, syncedToCloud: true, saved: persisted };
    } catch {
      return { ok: true, syncedToCloud: false, saved };
    }
  }

  public async batchSaveVerified(
    userId: string,
    profileId: string,
    items: WatchProgress[]
  ): Promise<{ syncedKeys: string[]; failedCount: number }> {
    if (!userId || !profileId || items.length === 0) {
      return { syncedKeys: [], failedCount: 0 };
    }

    const syncedKeys: string[] = [];
    let failedCount = 0;

    for (const item of items) {
      const res = await this.save(userId, profileId, item);
      if (res.ok && res.saved) {
        syncedKeys.push(buildProgressKey(item.tmdbId, item.type, item.seasonNumber, item.episodeNumber));
      } else {
        failedCount += 1;
      }
    }

    return { syncedKeys, failedCount };
  }

  public async hideFromContinueWatching(
    userId: string,
    profileId: string,
    tmdbId: number,
    type: 'movie' | 'tv',
    seasonNumber?: number,
    episodeNumber?: number
  ): Promise<{ ok: boolean; syncedToCloud: boolean }> {
    const localRes = localProgressStorage.hideFromContinueWatchingSync(
      { userId, profileId },
      tmdbId,
      type,
      seasonNumber,
      episodeNumber
    );

    if (this.isCloudOptionalUnavailable()) {
      return { ok: localRes.ok, syncedToCloud: false };
    }

    try {
      const id = buildScopedProgressRecordId(profileId, tmdbId, type, seasonNumber, episodeNumber);
      const { error } = await supabase
        .from('watch_progress')
        .update({ hidden_from_continue: true, updated_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .eq('id', id);

      if (error) {
        this.tripCircuitBreakerIfMissingTable(error);
        return { ok: localRes.ok, syncedToCloud: false };
      }
      return { ok: true, syncedToCloud: true };
    } catch {
      return { ok: localRes.ok, syncedToCloud: false };
    }
  }

  public async clearAllContinueWatching(
    userId: string,
    profileId: string
  ): Promise<{ ok: boolean; syncedToCloud: boolean }> {
    const localRes = localProgressStorage.clearAllContinueWatchingSync({ userId, profileId });

    if (this.isCloudOptionalUnavailable()) {
      return { ok: localRes.ok, syncedToCloud: false };
    }

    try {
      const { error } = await supabase
        .from('watch_progress')
        .update({ hidden_from_continue: true, updated_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('profile_id', profileId);

      if (error) {
        this.tripCircuitBreakerIfMissingTable(error);
        return { ok: localRes.ok, syncedToCloud: false };
      }
      return { ok: true, syncedToCloud: true };
    } catch {
      return { ok: localRes.ok, syncedToCloud: false };
    }
  }

  private async syncWatchHistoryEntry(userId: string, profileId: string, p: WatchProgress): Promise<void> {
    if (this.isCloudOptionalUnavailable()) return;
    if (p.currentTime < 5 && !p.completed) return;

    try {
      const histId = `hist_${buildScopedProgressRecordId(profileId, p.tmdbId, p.type, p.seasonNumber, p.episodeNumber)}`;
      await supabase.from('watch_history').upsert(
        {
          id: histId,
          user_id: userId,
          profile_id: profileId,
          content_id: p.tmdbId,
          type: p.type,
          title: p.title,
          poster_path: p.posterPath ?? null,
          backdrop_path: p.backdropPath ?? null,
          season_number: p.type === 'tv' ? (p.seasonNumber ?? 1) : null,
          episode_number: p.type === 'tv' ? (p.episodeNumber || 1) : null,
          episode_title: p.episodeTitle ?? null,
          progress_percentage: Math.round(p.percentage),
          watched_at: p.lastWatchedAt || p.updatedAt || new Date().toISOString()
        },
        { onConflict: 'id' }
      );
    } catch {
      // Non-fatal mirror to watch_history
    }
  }
}

export const supabaseProgressStorage = new SupabaseProgressStorage();
