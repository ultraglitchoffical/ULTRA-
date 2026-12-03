import { GuestMigrationSummary, WatchProgress } from '../../types/index';
import { guestLocalProgressStorage, localProgressStorage } from './GuestLocalProgressStorage';
import { supabaseProgressStorage } from './SupabaseProgressStorage';
import { buildProgressKey, resolveProgressConflict } from './PlaybackProgressResolver';

const SESSION_DISMISSED_KEY = 'ultra_guest_migration_dismissed_session';

export interface GuestMigrationResult {
  action: 'merged' | 'discarded' | 'skipped';
  migratedCount: number;
  remainingLocalCount: number;
  cloudFailures: number;
}

class GuestProgressMigrationService {
  public getGuestMigrationSummary(): GuestMigrationSummary | null {
    if (typeof window !== 'undefined') {
      try {
        if (window.sessionStorage.getItem(SESSION_DISMISSED_KEY) === 'true') {
          return null;
        }
      } catch {
        // ignore sessionStorage error
      }
    }

    const guest = guestLocalProgressStorage.loadAll();
    if (!guest.ok || guest.records.length === 0) {
      return null;
    }

    const moviesCount = guest.records.filter((r) => r.type === 'movie').length;
    const tvEpisodesCount = guest.records.filter((r) => r.type === 'tv').length;

    return {
      guestBrowserId: guestLocalProgressStorage.getOrCreateGuestBrowserId(),
      items: guest.records,
      moviesCount,
      tvEpisodesCount
    };
  }

  public clearSessionDismissal(): void {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.removeItem(SESSION_DISMISSED_KEY);
    } catch {
      // ignore
    }
  }

  public markSessionSkipped(): void {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(SESSION_DISMISSED_KEY, 'true');
    } catch {
      // ignore
    }
  }

  /**
   * Merges validated guest progress into the selected authenticated profile's
   * scoped localStorage cleanly (and mirrors to optional Supabase cloud if configured),
   * never requiring SQL setup for migration to succeed.
   */
  public async migrateGuestProgressToAccount(
    userId: string,
    profileId: string
  ): Promise<GuestMigrationResult> {
    const guest = guestLocalProgressStorage.loadAll();
    if (!guest.ok || guest.records.length === 0) {
      return { action: 'merged', migratedCount: 0, remainingLocalCount: 0, cloudFailures: 0 };
    }

    const memberLoaded = await supabaseProgressStorage.loadAll(userId, profileId);
    const existingByKey = new Map<string, WatchProgress>();
    memberLoaded.records.forEach((c) => {
      existingByKey.set(buildProgressKey(c.tmdbId, c.type, c.seasonNumber, c.episodeNumber), c);
    });

    const itemsToPush: WatchProgress[] = [];
    const autoSatisfiedKeys: string[] = [];

    for (const guestItem of guest.records) {
      const key = buildProgressKey(
        guestItem.tmdbId,
        guestItem.type,
        guestItem.seasonNumber,
        guestItem.episodeNumber
      );
      const existingMember = existingByKey.get(key);
      if (existingMember) {
        const winner = resolveProgressConflict(existingMember, guestItem);
        if (winner === existingMember) {
          autoSatisfiedKeys.push(key);
        } else {
          itemsToPush.push({ ...winner, userId, profileId });
        }
      } else {
        itemsToPush.push({ ...guestItem, userId, profileId });
      }
    }

    // Write directly into member scoped localStorage synchronously first
    const localMigratedKeys: string[] = [];
    for (const item of itemsToPush) {
      const savedLocal = localProgressStorage.saveSync({ userId, profileId }, item);
      if (savedLocal.ok && savedLocal.saved) {
        localMigratedKeys.push(
          buildProgressKey(item.tmdbId, item.type, item.seasonNumber, item.episodeNumber)
        );
      }
    }

    // Mirror optionally to Supabase if configured (non-blocking if table doesn't exist)
    if (!supabaseProgressStorage.isCloudOptionalUnavailable() && itemsToPush.length > 0) {
      await supabaseProgressStorage.batchSaveVerified(userId, profileId, itemsToPush).catch(() => {});
    }

    const keysToRemove = [...autoSatisfiedKeys, ...localMigratedKeys];
    if (keysToRemove.length > 0) {
      guestLocalProgressStorage.removeKeys(keysToRemove);
    }

    const remaining = guestLocalProgressStorage.loadAll().records.length;
    if (remaining === 0) {
      this.clearSessionDismissal();
    }

    return {
      action: 'merged',
      migratedCount: keysToRemove.length,
      remainingLocalCount: remaining,
      cloudFailures: 0
    };
  }

  public discardGuestProgress(): GuestMigrationResult {
    guestLocalProgressStorage.clearAll();
    this.clearSessionDismissal();
    return {
      action: 'discarded',
      migratedCount: 0,
      remainingLocalCount: 0,
      cloudFailures: 0
    };
  }

  public skipMigrationForSession(): GuestMigrationResult {
    this.markSessionSkipped();
    return {
      action: 'skipped',
      migratedCount: 0,
      remainingLocalCount: guestLocalProgressStorage.loadAll().records.length,
      cloudFailures: 0
    };
  }
}

export const guestProgressMigrationService = new GuestProgressMigrationService();
