import { ProgressStorageSyncStatus, WatchProgress } from '../../types/index';
import { localProgressStorage } from './GuestLocalProgressStorage';
import { supabaseProgressStorage } from './SupabaseProgressStorage';
import {
  buildProgressKey,
  getContinueWatchingItems,
  getTitleResumeAction,
  mergeProgressCollections,
  normalizeProgressInput,
  TitleResumeAction
} from './PlaybackProgressResolver';

export interface ProgressStorageScope {
  userId?: string | null;
  profileId?: string | null;
}

class PlaybackProgressManager {
  private syncStatus: ProgressStorageSyncStatus = 'idle';
  private listeners = new Set<(status: ProgressStorageSyncStatus) => void>();

  public getSyncStatus(): ProgressStorageSyncStatus {
    return this.syncStatus;
  }

  public subscribeSyncStatus(listener: (status: ProgressStorageSyncStatus) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setSyncStatus(next: ProgressStorageSyncStatus): void {
    if (this.syncStatus === next) return;
    this.syncStatus = next;
    this.listeners.forEach((fn) => fn(next));
  }

  public isAuthenticatedScope(scope: ProgressStorageScope): scope is { userId: string; profileId: string } {
    return Boolean(scope.userId && scope.profileId && scope.profileId !== 'guest');
  }

  /**
   * Synchronous read from scoped localStorage (guest OR member+profile) so initial render,
   * page refreshes, and direct watch-URL navigation immediately know resume timestamps
   * without waiting on async network fetches.
   */
  public loadAllSync(scope: ProgressStorageScope): {
    records: WatchProgress[];
    continueWatching: WatchProgress[];
    syncStatus: ProgressStorageSyncStatus;
  } {
    const localRes = localProgressStorage.loadAllSync(scope);
    const status: ProgressStorageSyncStatus = !localRes.ok
      ? 'sync_unavailable'
      : localRes.records.length > 0
      ? 'saved_local'
      : 'idle';

    return {
      records: localRes.records,
      continueWatching: getContinueWatchingItems(localRes.records),
      syncStatus: status
    };
  }

  /**
   * Synchronous resume-second lookup for WatchPage initial iframe URL anchor.
   */
  public getItemResumeSecondsSync(
    scope: ProgressStorageScope,
    type: 'movie' | 'tv',
    tmdbId: number,
    seasonNumber?: number,
    episodeNumber?: number
  ): number {
    const rec = localProgressStorage.getForItemSync(scope, tmdbId, type, seasonNumber, episodeNumber);
    if (!rec || rec.completed || rec.currentTime < 5 || rec.percentage >= 90) {
      return 0;
    }
    return Math.floor(rec.currentTime);
  }

  public async loadAll(scope: ProgressStorageScope): Promise<{
    records: WatchProgress[];
    continueWatching: WatchProgress[];
    syncStatus: ProgressStorageSyncStatus;
  }> {
    const localSnapshot = this.loadAllSync(scope);

    if (this.isAuthenticatedScope(scope) && !supabaseProgressStorage.isCloudOptionalUnavailable()) {
      const cloudRes = await supabaseProgressStorage.loadAll(scope.userId, scope.profileId);
      const merged = mergeProgressCollections(localSnapshot.records, cloudRes.records);
      const status: ProgressStorageSyncStatus = cloudRes.cloudReachable
        ? 'synced_cloud'
        : localProgressStorage.isStorageAvailable()
        ? 'saved_local'
        : 'sync_unavailable';
      this.setSyncStatus(status);
      return {
        records: merged,
        continueWatching: getContinueWatchingItems(merged),
        syncStatus: status
      };
    }

    this.setSyncStatus(localSnapshot.syncStatus);
    return localSnapshot;
  }

  /**
   * Synchronously commits progress to scoped localStorage first (surviving unload/refresh),
   * and optionally mirrors asynchronously to Supabase for signed-in accounts when configured.
   */
  public saveProgressSync(
    rawProgress: Partial<WatchProgress> & {
      tmdbId: number;
      type: 'movie' | 'tv';
      title: string;
      currentTime: number;
      duration?: number;
      explicitEnded?: boolean;
    },
    scope: ProgressStorageScope,
    options?: { forceOverwrite?: boolean }
  ): { saved: WatchProgress | null; syncStatus: ProgressStorageSyncStatus } {
    const normalized = normalizeProgressInput({
      ...rawProgress,
      hiddenFromContinueWatching: rawProgress.hiddenFromContinueWatching ?? false
    });

    if (!normalized) {
      return { saved: null, syncStatus: this.syncStatus };
    }

    const localRes = localProgressStorage.saveSync(scope, normalized, options);
    const localStatus: ProgressStorageSyncStatus = localRes.ok ? 'saved_local' : 'sync_unavailable';
    this.setSyncStatus(localStatus);

    return { saved: localRes.saved, syncStatus: localStatus };
  }

  public async saveProgress(
    rawProgress: Partial<WatchProgress> & {
      tmdbId: number;
      type: 'movie' | 'tv';
      title: string;
      currentTime: number;
      duration?: number;
      explicitEnded?: boolean;
    },
    scope: ProgressStorageScope,
    options?: { forceOverwrite?: boolean }
  ): Promise<{ saved: WatchProgress | null; syncStatus: ProgressStorageSyncStatus }> {
    const syncRes = this.saveProgressSync(rawProgress, scope, options);
    if (!syncRes.saved) {
      return syncRes;
    }

    if (this.isAuthenticatedScope(scope) && !supabaseProgressStorage.isCloudOptionalUnavailable()) {
      this.setSyncStatus('saving');
      const cloudRes = await supabaseProgressStorage.save(scope.userId, scope.profileId, syncRes.saved, options);
      const nextStatus: ProgressStorageSyncStatus = cloudRes.syncedToCloud
        ? 'synced_cloud'
        : localProgressStorage.isStorageAvailable()
        ? 'saved_local'
        : 'sync_unavailable';
      this.setSyncStatus(nextStatus);
      return { saved: cloudRes.saved || syncRes.saved, syncStatus: nextStatus };
    }

    return syncRes;
  }

  public async dismissFromContinueWatching(
    tmdbId: number,
    type: 'movie' | 'tv',
    seasonNumber: number | undefined,
    episodeNumber: number | undefined,
    scope: ProgressStorageScope
  ): Promise<{ ok: boolean; syncStatus: ProgressStorageSyncStatus }> {
    const localRes = localProgressStorage.hideFromContinueWatchingSync(
      scope,
      tmdbId,
      type,
      seasonNumber,
      episodeNumber
    );

    if (this.isAuthenticatedScope(scope) && !supabaseProgressStorage.isCloudOptionalUnavailable()) {
      const cloudRes = await supabaseProgressStorage.hideFromContinueWatching(
        scope.userId,
        scope.profileId,
        tmdbId,
        type,
        seasonNumber,
        episodeNumber
      );
      const status: ProgressStorageSyncStatus = cloudRes.syncedToCloud ? 'synced_cloud' : 'saved_local';
      this.setSyncStatus(status);
      return { ok: localRes.ok || cloudRes.ok, syncStatus: status };
    }

    const status: ProgressStorageSyncStatus = localRes.ok ? 'saved_local' : 'sync_unavailable';
    this.setSyncStatus(status);
    return { ok: localRes.ok, syncStatus: status };
  }

  public async restartTitleProgress(
    base: {
      tmdbId: number;
      type: 'movie' | 'tv';
      title: string;
      posterPath?: string | null;
      backdropPath?: string | null;
      seasonNumber?: number;
      episodeNumber?: number;
      episodeTitle?: string;
      duration?: number;
      providerId?: string;
      releaseDate?: string;
    },
    scope: ProgressStorageScope
  ): Promise<{ saved: WatchProgress | null; syncStatus: ProgressStorageSyncStatus }> {
    const nowIso = new Date().toISOString();
    return this.saveProgress(
      {
        tmdbId: base.tmdbId,
        contentId: base.tmdbId,
        type: base.type,
        title: base.title,
        posterPath: base.posterPath ?? null,
        backdropPath: base.backdropPath ?? null,
        releaseDate: base.releaseDate,
        seasonNumber: base.seasonNumber,
        episodeNumber: base.episodeNumber,
        episodeTitle: base.episodeTitle,
        currentTime: 0,
        duration: base.duration || 0,
        percentage: 0,
        completed: false,
        hiddenFromContinueWatching: false,
        providerId: base.providerId || 'cinesrc',
        lastWatchedAt: nowIso,
        updatedAt: nowIso
      },
      scope,
      { forceOverwrite: true }
    );
  }

  public async clearContinueWatching(scope: ProgressStorageScope): Promise<void> {
    localProgressStorage.clearAllContinueWatchingSync(scope);

    if (this.isAuthenticatedScope(scope) && !supabaseProgressStorage.isCloudOptionalUnavailable()) {
      const res = await supabaseProgressStorage.clearAllContinueWatching(scope.userId, scope.profileId);
      this.setSyncStatus(res.syncedToCloud ? 'synced_cloud' : 'saved_local');
      return;
    }

    this.setSyncStatus(localProgressStorage.isStorageAvailable() ? 'saved_local' : 'sync_unavailable');
  }

  public resolveContinueWatching(records: WatchProgress[]): WatchProgress[] {
    return getContinueWatchingItems(records);
  }

  public resolveTitleAction(
    records: WatchProgress[],
    type: 'movie' | 'tv',
    tmdbId: number
  ): TitleResumeAction {
    return getTitleResumeAction(records, type, tmdbId);
  }

  public findEpisodeProgress(
    records: WatchProgress[],
    tmdbId: number,
    seasonNumber: number,
    episodeNumber: number
  ): WatchProgress | null {
    const key = buildProgressKey(tmdbId, 'tv', seasonNumber, episodeNumber);
    return (
      records.find(
        (r) => buildProgressKey(r.tmdbId, r.type, r.seasonNumber, r.episodeNumber) === key
      ) || null
    );
  }

  public findMovieProgress(records: WatchProgress[], tmdbId: number): WatchProgress | null {
    const key = buildProgressKey(tmdbId, 'movie');
    return (
      records.find(
        (r) => buildProgressKey(r.tmdbId, r.type, r.seasonNumber, r.episodeNumber) === key
      ) || null
    );
  }

  public mergeRecords(a: WatchProgress[], b: WatchProgress[]): WatchProgress[] {
    return mergeProgressCollections(a, b);
  }

  public purgeAuthenticatedSessionCaches(): void {
    supabaseProgressStorage.clearAllMemberLocalCaches();
    this.setSyncStatus('idle');
  }
}

export const playbackProgressManager = new PlaybackProgressManager();
