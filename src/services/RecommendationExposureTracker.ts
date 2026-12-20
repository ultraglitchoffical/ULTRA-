// ULTRA+ Recommendation Exposure Tracker & Repetition Control Engine (v2 Profile-Scoped)
// Tracks title exposure across platform surfaces per active profile, applies dynamic decay penalties,
// enforces global page deduplication by compound media key (movie:id / tv:id), and guards against fatigue.

export interface ExposureRecord {
  key: string; // e.g. "movie:123" | "tv:456" | "id:123"
  contentId: number;
  mediaType?: 'movie' | 'tv';
  exposureCount: number;
  firstShownAt: number; // Timestamp ms
  lastShownAt: number;  // Timestamp ms
  surfaces: Record<string, number>; // Surface name -> impression count
  lastSurface?: string;
  clickedCount?: number;
  lastClickedAt?: number;
  skippedCount?: number;
}

const STORAGE_KEY_PREFIX = 'ultrastream_recommendation_exposure_v2';
const LEGACY_STORAGE_KEY = 'ultrastream_recommendation_exposure_v1';
const MAX_TRACKED_ITEMS = 500;
const HALF_LIFE_HOURS = 24; // Exposure penalty decays by 50% every 24 hours

class RecommendationExposureTrackerClass {
  private activeScope = 'guest';
  private records: Map<string, ExposureRecord> = new Map();
  private sessionExposures: Set<string> = new Set();
  private activePageSeenKeys: Set<string> = new Set();
  private activePageSeenIds: Set<number> = new Set();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.loadFromStorage();
  }

  private getStorageKey(scope = this.activeScope): string {
    return `${STORAGE_KEY_PREFIX}:${scope || 'guest'}`;
  }

  private makeKey(contentId: number, mediaType?: 'movie' | 'tv'): string {
    return mediaType ? `${mediaType}:${contentId}` : `id:${contentId}`;
  }

  private findRecord(contentId: number, mediaType?: 'movie' | 'tv'): ExposureRecord | undefined {
    if (mediaType) {
      return (
        this.records.get(`${mediaType}:${contentId}`) ||
        this.records.get(`id:${contentId}`)
      );
    }
    return (
      this.records.get(`id:${contentId}`) ||
      this.records.get(`movie:${contentId}`) ||
      this.records.get(`tv:${contentId}`)
    );
  }

  /**
   * Switch active profile scope so exposure history never leaks across profiles.
   */
  public setActiveProfileScope(profileId?: string | null) {
    const nextScope = (profileId || 'guest').trim() || 'guest';
    if (nextScope === this.activeScope && this.records.size > 0) return;

    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
      this.flushStorage();
    }

    this.activeScope = nextScope;
    this.records.clear();
    this.sessionExposures.clear();
    this.activePageSeenKeys.clear();
    this.activePageSeenIds.clear();
    this.loadFromStorage();
  }

  private loadFromStorage() {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
    try {
      let raw = localStorage.getItem(this.getStorageKey());
      if (!raw && this.activeScope === 'guest') {
        raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      }
      if (!raw) return;

      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const now = Date.now();
        const cutOff = now - 7 * 24 * 60 * 60 * 1000; // Keep last 7 days
        for (const item of parsed) {
          if (item && item.contentId && item.lastShownAt > cutOff) {
            const key = item.key || this.makeKey(item.contentId, item.mediaType);
            this.records.set(key, { ...item, key });
          }
        }
      }
    } catch {
      // Ignore parse error
    }
  }

  private flushStorage() {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
    try {
      const arr = Array.from(this.records.values())
        .sort((a, b) => b.lastShownAt - a.lastShownAt)
        .slice(0, MAX_TRACKED_ITEMS);
      localStorage.setItem(this.getStorageKey(), JSON.stringify(arr));
    } catch {
      // Storage quota safety
    }
  }

  private scheduleSave() {
    if (typeof window === 'undefined') return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flushStorage();
    }, 450);
  }

  /**
   * Record that a title was displayed to the user on a specific surface
   */
  public trackExposure(contentId: number, surface: string, mediaType?: 'movie' | 'tv') {
    if (!contentId || contentId <= 0) return;

    const now = Date.now();
    const key = this.makeKey(contentId, mediaType);
    let rec = this.records.get(key) || (mediaType ? this.records.get(`id:${contentId}`) : undefined);

    if (!rec) {
      rec = {
        key,
        contentId,
        mediaType,
        exposureCount: 1,
        firstShownAt: now,
        lastShownAt: now,
        surfaces: { [surface]: 1 },
        lastSurface: surface
      };
    } else {
      rec = {
        ...rec,
        key,
        mediaType: mediaType || rec.mediaType,
        exposureCount: rec.exposureCount + 1,
        lastShownAt: now,
        lastSurface: surface,
        surfaces: {
          ...rec.surfaces,
          [surface]: (rec.surfaces[surface] || 0) + 1
        }
      };
    }

    this.records.set(key, rec);
    this.sessionExposures.add(key);
    this.activePageSeenKeys.add(key);
    this.activePageSeenIds.add(contentId);

    this.scheduleSave();
  }

  /**
   * Track bulk impressions for a rendered page rail
   */
  public trackBulkExposure(
    items: Array<number | { id: number; type?: 'movie' | 'tv' }>,
    surface: string
  ) {
    for (const entry of items) {
      if (typeof entry === 'number') {
        this.trackExposure(entry, surface);
      } else if (entry && entry.id) {
        this.trackExposure(entry.id, surface, entry.type);
      }
    }
  }

  /**
   * Track user click / play / skip / dismissal interaction to update engagement signals
   */
  public trackInteraction(
    contentId: number,
    action: 'click' | 'play' | 'skip' | 'not_interested',
    mediaType?: 'movie' | 'tv'
  ) {
    if (!contentId) return;
    const key = this.makeKey(contentId, mediaType);
    let rec = this.findRecord(contentId, mediaType);
    const now = Date.now();

    if (!rec) {
      rec = {
        key,
        contentId,
        mediaType,
        exposureCount: 1,
        firstShownAt: now,
        lastShownAt: now,
        surfaces: {},
        lastSurface: 'interaction'
      };
    }

    if (action === 'click' || action === 'play') {
      rec.clickedCount = (rec.clickedCount || 0) + 1;
      rec.lastClickedAt = now;
    } else if (action === 'skip' || action === 'not_interested') {
      rec.skippedCount = (rec.skippedCount || 0) + 1;
    }
    this.records.set(rec.key, rec);
    this.scheduleSave();
  }

  /**
   * Calculate the exposure penalty score (0 to 65 points reduction)
   */
  public getExposurePenalty(contentId: number, targetSurface?: string, mediaType?: 'movie' | 'tv'): number {
    if (!contentId) return 0;

    const rec = this.findRecord(contentId, mediaType);
    if (!rec) return 0;

    const now = Date.now();
    const hoursSinceLast = Math.max(0, (now - rec.lastShownAt) / (1000 * 60 * 60));
    const timeDecay = Math.pow(0.5, hoursSinceLast / HALF_LIFE_HOURS);

    let surfaceMultiplier = 1.0;
    if (rec.lastSurface === 'hero' || targetSurface === 'hero') {
      surfaceMultiplier = 2.1;
    } else if (rec.lastSurface === 'top_picks' || targetSurface === 'top_picks') {
      surfaceMultiplier = 1.5;
    } else if (rec.lastSurface === 'quick_watch' || targetSurface === 'quick_watch') {
      surfaceMultiplier = 1.7;
    }

    let rawPenalty = Math.min(35, rec.exposureCount * 4.5) * timeDecay * surfaceMultiplier;

    // Additional penalty if clicked repeatedly without engaging recently
    if (
      rec.clickedCount &&
      rec.clickedCount > 3 &&
      (!rec.lastClickedAt || now - rec.lastClickedAt > 3 * 24 * 60 * 60 * 1000)
    ) {
      rawPenalty += 10;
    }

    if (rec.skippedCount && rec.skippedCount > 0) {
      rawPenalty += rec.skippedCount * 14;
    }

    return Math.min(65, Math.round(rawPenalty * 10) / 10);
  }

  /**
   * Check if a title should be filtered out from a section due to active page deduplication or overexposure
   */
  public isOverexposedOrDuplicate(params: {
    contentId: number;
    mediaType?: 'movie' | 'tv';
    activePageSeenIds?: Set<number>;
    activePageSeenKeys?: Set<string>;
    surface?: string;
    allowSamePageRepeat?: boolean;
  }): boolean {
    const {
      contentId,
      mediaType,
      activePageSeenIds,
      activePageSeenKeys,
      surface,
      allowSamePageRepeat
    } = params;
    if (!contentId) return false;

    if (!allowSamePageRepeat) {
      if (mediaType) {
        const key = `${mediaType}:${contentId}`;
        const keySet = activePageSeenKeys || this.activePageSeenKeys;
        if (keySet.has(key)) return true;
      }
      const idSet = activePageSeenIds || this.activePageSeenIds;
      if (!mediaType && idSet.has(contentId)) {
        return true;
      }
      if (activePageSeenIds && activePageSeenIds.has(contentId)) {
        return true;
      }
    }

    const penalty = this.getExposurePenalty(contentId, surface, mediaType);
    return penalty >= 48;
  }

  public resetPageSession() {
    this.activePageSeenKeys.clear();
    this.activePageSeenIds.clear();
  }

  public getPageSeenIds(): Set<number> {
    return this.activePageSeenIds;
  }

  public getPageSeenKeys(): Set<string> {
    return this.activePageSeenKeys;
  }

  public markPageSeen(contentId: number, mediaType?: 'movie' | 'tv') {
    if (!contentId) return;
    this.activePageSeenIds.add(contentId);
    if (mediaType) {
      this.activePageSeenKeys.add(`${mediaType}:${contentId}`);
    }
  }

  public clearAllHistory() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.records.clear();
    this.sessionExposures.clear();
    this.activePageSeenKeys.clear();
    this.activePageSeenIds.clear();
    try {
      localStorage.removeItem(this.getStorageKey());
      if (this.activeScope === 'guest') {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    } catch {
      // Ignore storage error
    }
  }
}

export const RecommendationExposureTracker = new RecommendationExposureTrackerClass();
