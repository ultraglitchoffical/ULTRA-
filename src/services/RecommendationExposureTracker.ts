// ULTRA+ Recommendation Exposure Tracker & Repetition Control Engine
// Tracks title exposure across platform surfaces, applies dynamic decay penalties,
// enforces global page deduplication, and guards against content fatigue.

export interface ExposureRecord {
  contentId: number;
  exposureCount: number;
  firstShownAt: number; // Timestamp ms
  lastShownAt: number;  // Timestamp ms
  surfaces: Record<string, number>; // Surface name -> impression count
  lastSurface?: string;
  clickedCount?: number;
  lastClickedAt?: number;
  skippedCount?: number;
}

const STORAGE_KEY = 'ultrastream_recommendation_exposure_v1';
const MAX_TRACKED_ITEMS = 500;
const HALF_LIFE_HOURS = 24; // Exposure penalty decays by 50% every 24 hours

class RecommendationExposureTrackerClass {
  private records: Map<number, ExposureRecord> = new Map();
  private sessionExposures: Set<number> = new Set();
  private activePageSeenIds: Set<number> = new Set();

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const now = Date.now();
          const cutOff = now - 7 * 24 * 60 * 60 * 1000; // Keep last 7 days
          for (const item of parsed) {
            if (item && item.contentId && item.lastShownAt > cutOff) {
              this.records.set(item.contentId, item);
            }
          }
        }
      }
    } catch {
      // Ignore parse error
    }
  }

  private saveToStorage() {
    try {
      const arr = Array.from(this.records.values())
        .sort((a, b) => b.lastShownAt - a.lastShownAt)
        .slice(0, MAX_TRACKED_ITEMS);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
    } catch {
      // Storage quota safety
    }
  }

  /**
   * Record that a title was displayed to the user on a specific surface
   */
  public trackExposure(contentId: number, surface: string) {
    if (!contentId || contentId <= 0) return;

    const now = Date.now();
    let rec = this.records.get(contentId);

    if (!rec) {
      rec = {
        contentId,
        exposureCount: 1,
        firstShownAt: now,
        lastShownAt: now,
        surfaces: { [surface]: 1 },
        lastSurface: surface
      };
    } else {
      rec.exposureCount += 1;
      rec.lastShownAt = now;
      rec.lastSurface = surface;
      rec.surfaces[surface] = (rec.surfaces[surface] || 0) + 1;
    }

    this.records.set(contentId, rec);
    this.sessionExposures.add(contentId);
    this.activePageSeenIds.add(contentId);

    // Save periodically (debounced or on update)
    this.saveToStorage();
  }

  /**
   * Track bulk impressions for a rendered page rail
   */
  public trackBulkExposure(contentIds: number[], surface: string) {
    for (const id of contentIds) {
      this.trackExposure(id, surface);
    }
  }

  /**
   * Track user click / play interaction to update engagement signals
   */
  public trackInteraction(contentId: number, action: 'click' | 'play' | 'skip' | 'not_interested') {
    if (!contentId) return;
    const rec = this.records.get(contentId);
    if (!rec) return;

    const now = Date.now();
    if (action === 'click' || action === 'play') {
      rec.clickedCount = (rec.clickedCount || 0) + 1;
      rec.lastClickedAt = now;
    } else if (action === 'skip' || action === 'not_interested') {
      rec.skippedCount = (rec.skippedCount || 0) + 1;
    }
    this.saveToStorage();
  }

  /**
   * Calculate the exposure penalty score (0 to 60 points reduction)
   * Higher penalty means the title has been overexposed recently.
   */
  public getExposurePenalty(contentId: number, targetSurface?: string): number {
    if (!contentId) return 0;

    const rec = this.records.get(contentId);
    if (!rec) return 0;

    const now = Date.now();
    const hoursSinceLast = Math.max(0, (now - rec.lastShownAt) / (1000 * 60 * 60));

    // Time decay multiplier (decays every 24h)
    const timeDecay = Math.pow(0.5, hoursSinceLast / HALF_LIFE_HOURS);

    // Surface weight factor (Hero impressions are penalized heavier than a general catalog rail)
    let surfaceMultiplier = 1.0;
    if (rec.lastSurface === 'hero' || targetSurface === 'hero') {
      surfaceMultiplier = 2.2;
    } else if (rec.lastSurface === 'top_picks' || targetSurface === 'top_picks') {
      surfaceMultiplier = 1.6;
    } else if (rec.lastSurface === 'quick_watch' || targetSurface === 'quick_watch') {
      surfaceMultiplier = 1.8;
    }

    // Base penalty calculated from recency and total exposure count
    let rawPenalty = Math.min(35, rec.exposureCount * 5) * timeDecay * surfaceMultiplier;

    // Additional penalty if repeatedly clicked/opened but never played/completed
    if (rec.clickedCount && rec.clickedCount > 3 && (!rec.lastClickedAt || now - rec.lastClickedAt > 3 * 24 * 60 * 60 * 1000)) {
      rawPenalty += 10;
    }

    // Heavy penalty for skipped/rejected titles
    if (rec.skippedCount && rec.skippedCount > 0) {
      rawPenalty += rec.skippedCount * 12;
    }

    return Math.min(65, Math.round(rawPenalty * 10) / 10);
  }

  /**
   * Check if a title should be filtered out from a section due to active page deduplication or heavy overexposure
   */
  public isOverexposedOrDuplicate(params: {
    contentId: number;
    activePageSeenIds?: Set<number>;
    surface?: string;
    allowSamePageRepeat?: boolean;
  }): boolean {
    const { contentId, activePageSeenIds, surface, allowSamePageRepeat } = params;
    if (!contentId) return false;

    // 1. Same-page strict deduplication (unless explicitly allowed, e.g. Continue Watching, Favorites)
    if (!allowSamePageRepeat) {
      const seen = activePageSeenIds || this.activePageSeenIds;
      if (seen.has(contentId)) {
        return true;
      }
    }

    // 2. Heavy overexposure check (> 45 penalty score)
    const penalty = this.getExposurePenalty(contentId, surface);
    return penalty >= 45;
  }

  /**
   * Reset session seen set when starting a new page load
   */
  public resetPageSession() {
    this.activePageSeenIds.clear();
  }

  /**
   * Get active page seen IDs for deduplication
   */
  public getPageSeenIds(): Set<number> {
    return this.activePageSeenIds;
  }

  /**
   * Mark content ID as rendered on current page
   */
  public markPageSeen(contentId: number) {
    if (contentId) {
      this.activePageSeenIds.add(contentId);
    }
  }

  /**
   * Clear all exposure history
   */
  public clearAllHistory() {
    this.records.clear();
    this.sessionExposures.clear();
    this.activePageSeenIds.clear();
    localStorage.removeItem(STORAGE_KEY);
  }
}

export const RecommendationExposureTracker = new RecommendationExposureTrackerClass();
