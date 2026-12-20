// ULTRA+ Centralized TMDB Score Manager
// Single source of truth for TMDB scores with Stale-While-Revalidate caching,
// batch request deduplication, validation, and real-time subscription listeners.

export interface ScoreData {
  tmdbId: number;
  type: 'movie' | 'tv';
  rating: number; // 0.0 - 10.0 (0 means unrated / no votes)
  voteCount: number;
  imdbRating?: number;
  lastUpdated: number;
}

type ScoreListener = (score: ScoreData) => void;

const CACHE_KEY_PREFIX = 'ultra_tmdb_score_v1_';
const STALE_AFTER_MS = 6 * 60 * 60 * 1000; // 6 hours
const BATCH_DEBOUNCE_MS = 100; // Batch request accumulator window

class TMDBScoreManager {
  private memoryScores = new Map<string, ScoreData>();
  private listeners = new Map<string, Set<ScoreListener>>();
  private pendingBatchRequests = new Map<string, { id: number; type: 'movie' | 'tv' }>();
  private batchTimer: ReturnType<typeof setTimeout> | null = null;
  private isProcessingBatch = false;

  constructor() {
    this.loadFromStorage();
  }

  private makeKey(id: number, type: 'movie' | 'tv'): string {
    return `${type}:${id}`;
  }

  private loadFromStorage(): void {
    if (typeof window === 'undefined') return;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(CACHE_KEY_PREFIX)) {
          const itemKey = key.replace(CACHE_KEY_PREFIX, '');
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw) as ScoreData;
            if (this.isValidScoreData(parsed)) {
              this.memoryScores.set(itemKey, parsed);
            }
          }
        }
      }
    } catch {
      // localStorage access fallback
    }
  }

  private pendingStorageWrites = new Map<string, ScoreData>();
  private storageFlushTimer: ReturnType<typeof setTimeout> | null = null;

  private saveToStorage(key: string, data: ScoreData): void {
    if (typeof window === 'undefined') return;
    this.pendingStorageWrites.set(key, data);
    if (!this.storageFlushTimer) {
      this.storageFlushTimer = setTimeout(() => {
        this.storageFlushTimer = null;
        try {
          for (const [k, score] of this.pendingStorageWrites.entries()) {
            localStorage.setItem(`${CACHE_KEY_PREFIX}${k}`, JSON.stringify(score));
          }
        } catch {
          // Quota exceeded or private mode
        }
        this.pendingStorageWrites.clear();
      }, 500);
    }
  }

  /**
   * Validates numeric score data before accepting into system
   */
  public isValidScoreData(data: any): data is ScoreData {
    if (!data || typeof data !== 'object') return false;
    if (typeof data.tmdbId !== 'number' || isNaN(data.tmdbId) || data.tmdbId <= 0) return false;
    if (data.type !== 'movie' && data.type !== 'tv') return false;
    if (typeof data.rating !== 'number' || isNaN(data.rating)) return false;
    if (data.rating < 0 || data.rating > 10) return false;
    return true;
  }

  /**
   * Formats raw rating float to guaranteed single decimal place string or standard display
   */
  public formatRating(rating: number | undefined | null, voteCount?: number): string {
    if (rating === undefined || rating === null || isNaN(rating)) return 'NR';
    if (voteCount !== undefined && voteCount === 0) return 'Unrated';
    if (rating <= 0) return 'NR';
    return rating.toFixed(1);
  }

  /**
   * Registers a score in the manager if valid and newer/fresher
   */
  public registerScore(
    tmdbId: number,
    type: 'movie' | 'tv',
    rating: number,
    voteCount = 0,
    imdbRating?: number
  ): ScoreData {
    const key = this.makeKey(tmdbId, type);
    
    // Ensure numeric validity and precision rounding
    const validRating = (isNaN(rating) || rating < 0 || rating > 10) ? 0 : Number(rating.toFixed(1));
    const validVoteCount = (isNaN(voteCount) || voteCount < 0) ? 0 : voteCount;
    const validImdb = (imdbRating !== undefined && !isNaN(imdbRating) && imdbRating > 0 && imdbRating <= 10)
      ? Number(imdbRating.toFixed(1))
      : undefined;

    const existing = this.memoryScores.get(key);

    // If we already have a valid non-zero score and new score is zero (e.g. network failure), PRESERVE cached valid score!
    if (existing && existing.rating > 0 && validRating === 0) {
      return existing;
    }

    const nextImdb = validImdb || existing?.imdbRating;
    const isUnchanged =
      existing &&
      existing.rating === validRating &&
      existing.voteCount === validVoteCount &&
      existing.imdbRating === nextImdb;

    const updatedData: ScoreData = {
      tmdbId,
      type,
      rating: validRating,
      voteCount: validVoteCount,
      imdbRating: nextImdb,
      lastUpdated: Date.now()
    };

    if (isUnchanged) {
      // Silently refresh timestamp in memory without re-notifying all card subscribers
      this.memoryScores.set(key, updatedData);
      if (Date.now() - existing.lastUpdated > STALE_AFTER_MS) {
        this.saveToStorage(key, updatedData);
      }
      return updatedData;
    }

    // Store in memory & persistence
    this.memoryScores.set(key, updatedData);
    this.saveToStorage(key, updatedData);

    // Notify active subscribers
    this.notifyListeners(key, updatedData);

    return updatedData;
  }

  /**
   * Get cached score immediately (Stale-While-Revalidate pattern)
   */
  public getScore(tmdbId: number, type: 'movie' | 'tv', fallbackRating?: number, fallbackVotes?: number): ScoreData {
    const key = this.makeKey(tmdbId, type);
    let cached = this.memoryScores.get(key);

    if (!cached && fallbackRating !== undefined && !isNaN(fallbackRating)) {
      cached = this.registerScore(tmdbId, type, fallbackRating, fallbackVotes || 0);
    }

    // Check if score is stale or missing and schedule background revalidation
    if (!cached || (Date.now() - cached.lastUpdated > STALE_AFTER_MS)) {
      this.scheduleRevalidation(tmdbId, type);
    }

    return cached || {
      tmdbId,
      type,
      rating: fallbackRating && !isNaN(fallbackRating) ? Number(fallbackRating.toFixed(1)) : 0,
      voteCount: fallbackVotes || 0,
      lastUpdated: 0
    };
  }

  /**
   * Subscribe to real-time score updates for a content item
   */
  public subscribe(tmdbId: number, type: 'movie' | 'tv', callback: ScoreListener): () => void {
    const key = this.makeKey(tmdbId, type);
    if (!this.listeners.has(key)) {
      this.listeners.set(key, new Set());
    }
    const set = this.listeners.get(key)!;
    set.add(callback);

    // Immediately trigger with current score if available
    const current = this.memoryScores.get(key);
    if (current) {
      callback(current);
    }

    return () => {
      set.delete(callback);
      if (set.size === 0) {
        this.listeners.delete(key);
      }
    };
  }

  private notifyListeners(key: string, data: ScoreData): void {
    const set = this.listeners.get(key);
    if (set) {
      set.forEach((cb) => {
        try {
          cb(data);
        } catch (err) {
          console.error('Error in TMDB score listener:', err);
        }
      });
    }
  }

  /**
   * Schedule background revalidation with request batching & deduplication
   */
  private scheduleRevalidation(tmdbId: number, type: 'movie' | 'tv'): void {
    const key = this.makeKey(tmdbId, type);
    if (this.pendingBatchRequests.has(key)) return;

    this.pendingBatchRequests.set(key, { id: tmdbId, type });

    if (this.batchTimer) clearTimeout(this.batchTimer);
    this.batchTimer = setTimeout(() => {
      this.processBatchRequests();
    }, BATCH_DEBOUNCE_MS);
  }

  private async processBatchRequests(): Promise<void> {
    if (this.isProcessingBatch || this.pendingBatchRequests.size === 0) return;
    this.isProcessingBatch = true;

    const itemsToFetch = Array.from(this.pendingBatchRequests.values());
    this.pendingBatchRequests.clear();

    try {
      // Call backend batch score endpoint
      const res = await fetch('/api/tmdb/scores/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: itemsToFetch })
      });

      if (res.ok) {
        const json = await res.json();
        const results = json.data as Array<{
          id: number;
          type: 'movie' | 'tv';
          rating: number;
          voteCount: number;
          imdbRating?: number;
        }>;

        if (Array.isArray(results)) {
          results.forEach((item) => {
            if (item && item.id && item.type) {
              this.registerScore(item.id, item.type, item.rating, item.voteCount, item.imdbRating);
            }
          });
        }
      }
    } catch {
      // Fail silently, preserving existing valid cached scores
    } finally {
      this.isProcessingBatch = false;
      // Process remaining if any came in during batch processing
      if (this.pendingBatchRequests.size > 0) {
        this.processBatchRequests();
      }
    }
  }
}

export const tmdbScoreManager = new TMDBScoreManager();
