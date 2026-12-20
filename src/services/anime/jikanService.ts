// ULTRA+ Centralized Anime Data Engine powered by Tenrai API v1 (MyAnimeList Catalog)
// Tenrai implements Jikan v4 response schemas to serve the full MAL catalog with reliable public servers.
// Enforces Tenrai public rate limits (4 req/sec & 120 req/min sliding window), request deduplication,
// dual-tier caching (memory LRU + sessionStorage), AbortController timeouts, and 429/5xx exponential backoff with Retry-After.

import type {
  JikanAnime,
  JikanAnimeFull,
  JikanCharacterEntry,
  JikanEpisode,
  JikanExternalLink,
  JikanForumTopic,
  JikanGenre,
  JikanNewsItem,
  JikanPaginatedResponse,
  JikanPicture,
  JikanProducer,
  JikanRecentRecommendationItem,
  JikanRecommendationEntry,
  JikanRelationEntry,
  JikanResponse,
  JikanReview,
  JikanScheduleFilter,
  JikanSearchParams,
  JikanSeasonArchiveEntry,
  JikanSeasonName,
  JikanStaffEntry,
  JikanStatistics,
  JikanStreamingLink,
  JikanThemesData,
  JikanTopCharacter,
  JikanTopFilter,
  JikanQueryAnimeType,
  JikanAnimeRating,
  JikanVideoEpisode,
  JikanVideosData,
  JikanWatchEpisodeItem,
  JikanWatchPromoItem
} from '../../types/jikan';

export const TENRAI_API_BASE_URL = 'https://api.tenrai.org/v1';
export const JIKAN_API_BASE_URL = TENRAI_API_BASE_URL; // Backwards-compatible alias

const MIN_REQUEST_INTERVAL_MS = 265; // ~3.77 req/sec (safely under Tenrai's 4 req/sec public ceiling)
const MAX_REQUESTS_PER_MINUTE = 110; // Safety margin under Tenrai's 120 req/min ceiling
const SLIDING_WINDOW_MS = 60_000;
const DEFAULT_TIMEOUT_MS = 14_000;
const MAX_MEMORY_CACHE_ENTRIES = 180;
const SESSION_CACHE_PREFIX = 'ultra_tenrai_v1_';

export const TENRAI_TTL = {
  SHORT: 5 * 60 * 1000, // 5 min: airing, recent forum/promos
  MEDIUM: 15 * 60 * 1000, // 15 min: search, top, seasons, schedules, recs
  LONG: 60 * 60 * 1000, // 60 min: static genres, producers, season archive, anime details
  NONE: 0 // /random/anime
} as const;
export const JIKAN_TTL = TENRAI_TTL;

export interface JikanRequestOptions {
  signal?: AbortSignal;
  ttlMs?: number;
  skipCache?: boolean;
  timeoutMs?: number;
  retries?: number;
}

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttlMs: number;
}

export class TenraiApiError extends Error {
  status: number;
  url: string;
  isRateLimited: boolean;

  constructor(message: string, status: number, url: string) {
    super(message);
    this.name = 'TenraiApiError';
    this.status = status;
    this.url = url;
    this.isRateLimited = status === 429;
  }
}
export const JikanApiError = TenraiApiError; // Backwards-compatible alias

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function buildQueryString(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  const keys = Object.keys(params).sort();
  for (const key of keys) {
    const val = params[key];
    if (val === undefined || val === null || val === '') continue;
    sp.set(key, String(val));
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

function combineAbortSignals(callerSignal?: AbortSignal, timeoutMs = DEFAULT_TIMEOUT_MS): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort(new DOMException(`Jikan request timed out after ${timeoutMs}ms`, 'TimeoutError'));
  }, timeoutMs);

  const onCallerAbort = () => {
    controller.abort(callerSignal?.reason ?? new DOMException('Aborted', 'AbortError'));
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      clearTimeout(timeoutId);
      controller.abort(callerSignal.reason);
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timeoutId);
      callerSignal?.removeEventListener('abort', onCallerAbort);
    }
  };
}

class JikanServiceEngine {
  private memoryCache = new Map<string, CacheEntry<unknown>>();
  private inFlight = new Map<string, Promise<unknown>>();
  private dispatchTimestamps: number[] = [];
  private queueTail: Promise<void> = Promise.resolve();
  private lastDispatchAt = 0;

  private readCache<T>(key: string): T | null {
    const now = Date.now();
    const mem = this.memoryCache.get(key);
    if (mem) {
      if (now - mem.timestamp < mem.ttlMs) {
        this.memoryCache.delete(key);
        this.memoryCache.set(key, mem);
        return mem.data as T;
      }
      this.memoryCache.delete(key);
    }

    if (typeof sessionStorage !== 'undefined') {
      try {
        const raw = sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${key}`);
        if (raw) {
          const parsed = JSON.parse(raw) as CacheEntry<T>;
          if (parsed && typeof parsed.timestamp === 'number' && now - parsed.timestamp < parsed.ttlMs) {
            this.memoryCache.set(key, parsed);
            return parsed.data;
          }
          sessionStorage.removeItem(`${SESSION_CACHE_PREFIX}${key}`);
        }
      } catch {
        // Ignore sessionStorage parse/access issues
      }
    }

    return null;
  }

  private writeCache<T>(key: string, data: T, ttlMs: number): void {
    if (ttlMs <= 0) return;
    const entry: CacheEntry<T> = { data, timestamp: Date.now(), ttlMs };

    if (this.memoryCache.has(key)) {
      this.memoryCache.delete(key);
    }
    this.memoryCache.set(key, entry);

    while (this.memoryCache.size > MAX_MEMORY_CACHE_ENTRIES) {
      const oldestKey = this.memoryCache.keys().next().value;
      if (oldestKey === undefined) break;
      this.memoryCache.delete(oldestKey);
    }

    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.setItem(`${SESSION_CACHE_PREFIX}${key}`, JSON.stringify(entry));
      } catch {
        // Evict oldest session keys if storage quota is tight
        try {
          const jikanKeys: string[] = [];
          for (let i = 0; i < sessionStorage.length; i++) {
            const k = sessionStorage.key(i);
            if (k && k.startsWith(SESSION_CACHE_PREFIX)) jikanKeys.push(k);
          }
          for (const k of jikanKeys.slice(0, Math.ceil(jikanKeys.length / 2))) {
            sessionStorage.removeItem(k);
          }
          sessionStorage.setItem(`${SESSION_CACHE_PREFIX}${key}`, JSON.stringify(entry));
        } catch {
          // Ignore persistent quota overflow
        }
      }
    }
  }

  public clearCache(pattern?: string): void {
    if (!pattern) {
      this.memoryCache.clear();
      if (typeof sessionStorage !== 'undefined') {
        try {
          const toDelete: string[] = [];
          for (let i = 0; i < sessionStorage.length; i++) {
            const k = sessionStorage.key(i);
            if (k && k.startsWith(SESSION_CACHE_PREFIX)) toDelete.push(k);
          }
          toDelete.forEach((k) => sessionStorage.removeItem(k));
        } catch {
          // ignore
        }
      }
      return;
    }

    for (const key of this.memoryCache.keys()) {
      if (key.includes(pattern)) {
        this.memoryCache.delete(key);
      }
    }
  }

  private enqueueRateLimited<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    const task = this.queueTail.then(async () => {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const now = Date.now();
      // 1. Prune sliding window older than 60 seconds
      this.dispatchTimestamps = this.dispatchTimestamps.filter((ts) => now - ts < SLIDING_WINDOW_MS);

      // 2. Wait if per-minute quota is reached
      if (this.dispatchTimestamps.length >= MAX_REQUESTS_PER_MINUTE) {
        const oldest = this.dispatchTimestamps[0];
        const waitForWindowMs = Math.max(50, oldest + SLIDING_WINDOW_MS - now + 60);
        await sleep(waitForWindowMs, signal);
        const afterWait = Date.now();
        this.dispatchTimestamps = this.dispatchTimestamps.filter((ts) => afterWait - ts < SLIDING_WINDOW_MS);
      }

      // 3. Wait for per-second interval (>= 365ms)
      const sinceLast = Date.now() - this.lastDispatchAt;
      if (sinceLast < MIN_REQUEST_INTERVAL_MS) {
        await sleep(MIN_REQUEST_INTERVAL_MS - sinceLast, signal);
      }

      const dispatchTime = Date.now();
      this.lastDispatchAt = dispatchTime;
      this.dispatchTimestamps.push(dispatchTime);
    });

    this.queueTail = task.then(
      () => undefined,
      () => undefined
    );

    return task.then(() => fn());
  }

  public async request<T>(
    endpoint: string,
    query?: Record<string, string | number | boolean | undefined | null>,
    options: JikanRequestOptions = {}
  ): Promise<T> {
    const qs = query ? buildQueryString(query) : '';
    const path = `${endpoint}${qs}`;
    const url = `${JIKAN_API_BASE_URL}${path}`;
    const ttlMs = options.ttlMs ?? JIKAN_TTL.MEDIUM;
    const skipCache = Boolean(options.skipCache) || ttlMs <= 0;
    const maxRetries = options.retries ?? 2;
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

    if (!skipCache) {
      const cached = this.readCache<T>(path);
      if (cached !== null) {
        return cached;
      }

      const existing = this.inFlight.get(path);
      if (existing) {
        return existing as Promise<T>;
      }
    }

    const executeFetch = async (): Promise<T> => {
      let attempt = 0;

      while (true) {
        if (options.signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }

        const result = await this.enqueueRateLimited(async () => {
          const { signal, cleanup } = combineAbortSignals(options.signal, timeoutMs);
          try {
            const headers: Record<string, string> = { Accept: 'application/json' };
            const serverKey = typeof process !== 'undefined' && process.env?.VITE_TENRAI_SERVER_KEY
              ? process.env.VITE_TENRAI_SERVER_KEY
              : (import.meta as any)?.env?.VITE_TENRAI_SERVER_KEY;
            if (serverKey) {
              headers['X-Server-Key'] = serverKey;
            }

            const response = await fetch(url, {
              method: 'GET',
              headers,
              signal
            });

            if (response.ok) {
              const payload = (await response.json()) as T;
              return { ok: true as const, payload };
            }

            let errMessage = `Tenrai HTTP ${response.status}`;
            try {
              const errJson = (await response.json()) as { message?: string; error?: string; type?: string };
              if (errJson?.error && errJson?.message) {
                errMessage = `${errJson.message}: ${errJson.error}`;
              } else if (errJson?.error) {
                errMessage = errJson.error;
              } else if (errJson?.message) {
                errMessage = errJson.message;
              }
            } catch {
              // ignore non-json error body
            }

            const retryAfterHeader = response.headers.get('Retry-After');
            const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
            // Add a 150ms buffer to ensure Cloudflare/Tenrai sliding window has rolled over
            const retryAfterMs =
              Number.isFinite(retryAfterSec) && retryAfterSec > 0
                ? Math.round(retryAfterSec * 1000) + 150
                : undefined;

            return {
              ok: false as const,
              status: response.status,
              message: errMessage,
              retryAfterMs
            };
          } finally {
            cleanup();
          }
        }, options.signal);

        if (result.ok) {
          if (!skipCache) {
            this.writeCache(path, result.payload, ttlMs);
          }
          return result.payload;
        }

        const canRetry = attempt < maxRetries && (result.status === 429 || result.status >= 500);
        if (!canRetry) {
          if (result.status === 404) {
            console.warn(`[Tenrai API] Resource not found (404) for ${path}: ${result.message}`);
          } else {
            console.error(`[Tenrai API] Request failed permanently (${result.status}) for ${path}: ${result.message}`);
          }
          throw new TenraiApiError(result.message, result.status, url);
        }

        attempt++;
        const backoffMs =
          result.retryAfterMs ?? Math.min(1200 * Math.pow(2, attempt - 1), 6000);
        if (result.status === 429) {
          console.warn(`[Tenrai API] Rate limited (429) on ${path}. Waiting ${backoffMs}ms before retry ${attempt}/${maxRetries}`);
        } else {
          console.warn(`[Tenrai API] HTTP ${result.status} on ${path}. Retrying in ${backoffMs}ms (attempt ${attempt}/${maxRetries})`);
        }
        await sleep(backoffMs, options.signal);
      }
    };

    if (skipCache) {
      return executeFetch();
    }

    const promise = executeFetch().finally(() => {
      this.inFlight.delete(path);
    });
    this.inFlight.set(path, promise);
    return promise;
  }

  // ==========================================
  // DOCUMENTED ANIME ENDPOINTS
  // ==========================================

  /** GET /anime — Anime search and advanced filtering */
  searchAnime(params: JikanSearchParams = {}, options?: JikanRequestOptions): Promise<JikanPaginatedResponse<JikanAnime>> {
    return this.request<JikanPaginatedResponse<JikanAnime>>('/anime', params as Record<string, string | number | boolean | undefined>, {
      ttlMs: JIKAN_TTL.MEDIUM,
      ...options
    });
  }

  /** GET /anime/{id} — Core anime metadata */
  getAnimeDetails(malId: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanAnime>> {
    return this.request<JikanResponse<JikanAnime>>(`/anime/${malId}`, undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /anime/{id}/full — Full anime metadata (relations, themes, external, streaming) */
  getAnimeFullDetails(malId: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanAnimeFull>> {
    return this.request<JikanResponse<JikanAnimeFull>>(`/anime/${malId}/full`, undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /anime/{id}/recommendations — Community anime recommendations for a specific MAL entry */
  getAnimeRecommendations(malId: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanRecommendationEntry[]>> {
    return this.request<JikanResponse<JikanRecommendationEntry[]>>(`/anime/${malId}/recommendations`, undefined, {
      ttlMs: JIKAN_TTL.MEDIUM,
      ...options
    });
  }

  /** GET /anime/{id}/relations */
  getAnimeRelations(malId: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanRelationEntry[]>> {
    return this.request<JikanResponse<JikanRelationEntry[]>>(`/anime/${malId}/relations`, undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /anime/{id}/characters */
  getAnimeCharacters(malId: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanCharacterEntry[]>> {
    return this.request<JikanResponse<JikanCharacterEntry[]>>(`/anime/${malId}/characters`, undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /anime/{id}/staff */
  getAnimeStaff(malId: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanStaffEntry[]>> {
    return this.request<JikanResponse<JikanStaffEntry[]>>(`/anime/${malId}/staff`, undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /anime/{id}/episodes */
  getAnimeEpisodes(malId: number, page = 1, options?: JikanRequestOptions): Promise<JikanPaginatedResponse<JikanEpisode>> {
    return this.request<JikanPaginatedResponse<JikanEpisode>>(`/anime/${malId}/episodes`, { page }, {
      ttlMs: JIKAN_TTL.MEDIUM,
      ...options
    });
  }

  /** GET /anime/{id}/episodes/{episode} */
  getAnimeEpisodeById(malId: number, episode: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanEpisode>> {
    return this.request<JikanResponse<JikanEpisode>>(`/anime/${malId}/episodes/${episode}`, undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /anime/{id}/statistics */
  getAnimeStatistics(malId: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanStatistics>> {
    return this.request<JikanResponse<JikanStatistics>>(`/anime/${malId}/statistics`, undefined, {
      ttlMs: JIKAN_TTL.MEDIUM,
      ...options
    });
  }

  /** GET /anime/{id}/reviews */
  getAnimeReviews(malId: number, page = 1, options?: JikanRequestOptions): Promise<JikanPaginatedResponse<JikanReview>> {
    return this.request<JikanPaginatedResponse<JikanReview>>(`/anime/${malId}/reviews`, { page }, {
      ttlMs: JIKAN_TTL.MEDIUM,
      ...options
    });
  }

  /** GET /anime/{id}/news */
  getAnimeNews(malId: number, page = 1, options?: JikanRequestOptions): Promise<JikanPaginatedResponse<JikanNewsItem>> {
    return this.request<JikanPaginatedResponse<JikanNewsItem>>(`/anime/${malId}/news`, { page }, {
      ttlMs: JIKAN_TTL.SHORT,
      ...options
    });
  }

  /** GET /anime/{id}/forum */
  getAnimeForum(malId: number, filter?: 'all' | 'episode' | 'other', options?: JikanRequestOptions): Promise<JikanResponse<JikanForumTopic[]>> {
    return this.request<JikanResponse<JikanForumTopic[]>>(`/anime/${malId}/forum`, filter ? { filter } : undefined, {
      ttlMs: JIKAN_TTL.SHORT,
      ...options
    });
  }

  /** GET /anime/{id}/pictures */
  getAnimePictures(malId: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanPicture[]>> {
    return this.request<JikanResponse<JikanPicture[]>>(`/anime/${malId}/pictures`, undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /anime/{id}/videos */
  getAnimeVideos(malId: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanVideosData>> {
    return this.request<JikanResponse<JikanVideosData>>(`/anime/${malId}/videos`, undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /anime/{id}/videos/episodes */
  getAnimeVideoEpisodes(malId: number, page = 1, options?: JikanRequestOptions): Promise<JikanPaginatedResponse<JikanVideoEpisode>> {
    return this.request<JikanPaginatedResponse<JikanVideoEpisode>>(`/anime/${malId}/videos/episodes`, { page }, {
      ttlMs: JIKAN_TTL.MEDIUM,
      ...options
    });
  }

  /** GET /anime/{id}/themes */
  getAnimeThemes(malId: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanThemesData>> {
    return this.request<JikanResponse<JikanThemesData>>(`/anime/${malId}/themes`, undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /anime/{id}/external */
  getAnimeExternal(malId: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanExternalLink[]>> {
    return this.request<JikanResponse<JikanExternalLink[]>>(`/anime/${malId}/external`, undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /anime/{id}/streaming */
  getAnimeStreaming(malId: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanStreamingLink[]>> {
    return this.request<JikanResponse<JikanStreamingLink[]>>(`/anime/${malId}/streaming`, undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  // ==========================================
  // DOCUMENTED DISCOVERY ENDPOINTS
  // ==========================================

  /** GET /top/anime */
  getTopAnime(
    params: {
      type?: JikanQueryAnimeType;
      filter?: JikanTopFilter;
      rating?: JikanAnimeRating;
      sfw?: boolean;
      page?: number;
      limit?: number;
    } = {},
    options?: JikanRequestOptions
  ): Promise<JikanPaginatedResponse<JikanAnime>> {
    return this.request<JikanPaginatedResponse<JikanAnime>>('/top/anime', params, {
      ttlMs: JIKAN_TTL.MEDIUM,
      ...options
    });
  }

  /** Convenience: GET /top/anime?filter=airing */
  getCurrentlyAiringAnime(params: { page?: number; limit?: number; sfw?: boolean; type?: JikanQueryAnimeType } = {}, options?: JikanRequestOptions) {
    return this.getTopAnime({ ...params, filter: 'airing' }, { ttlMs: JIKAN_TTL.SHORT, ...options });
  }

  /** Convenience: GET /top/anime?filter=upcoming */
  getUpcomingAnime(params: { page?: number; limit?: number; sfw?: boolean; type?: JikanQueryAnimeType } = {}, options?: JikanRequestOptions) {
    return this.getTopAnime({ ...params, filter: 'upcoming' }, { ttlMs: JIKAN_TTL.MEDIUM, ...options });
  }

  /** GET /seasons/now */
  getSeasonNow(
    params: { page?: number; limit?: number; filter?: JikanQueryAnimeType; sfw?: boolean; continuing?: boolean } = {},
    options?: JikanRequestOptions
  ): Promise<JikanPaginatedResponse<JikanAnime>> {
    return this.request<JikanPaginatedResponse<JikanAnime>>('/seasons/now', params, {
      ttlMs: JIKAN_TTL.MEDIUM,
      ...options
    });
  }

  /** GET /seasons/upcoming */
  getSeasonUpcoming(
    params: { page?: number; limit?: number; filter?: JikanQueryAnimeType; sfw?: boolean } = {},
    options?: JikanRequestOptions
  ): Promise<JikanPaginatedResponse<JikanAnime>> {
    return this.request<JikanPaginatedResponse<JikanAnime>>('/seasons/upcoming', params, {
      ttlMs: JIKAN_TTL.MEDIUM,
      ...options
    });
  }

  /** GET /seasons/{year}/{season} */
  getSeason(
    year: number,
    season: JikanSeasonName,
    params: { page?: number; limit?: number; filter?: JikanQueryAnimeType; sfw?: boolean } = {},
    options?: JikanRequestOptions
  ): Promise<JikanPaginatedResponse<JikanAnime>> {
    return this.request<JikanPaginatedResponse<JikanAnime>>(`/seasons/${year}/${season}`, params, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /seasons — Archive list of available seasonal years & seasons */
  getSeasonsList(options?: JikanRequestOptions): Promise<JikanResponse<JikanSeasonArchiveEntry[]>> {
    return this.request<JikanResponse<JikanSeasonArchiveEntry[]>>('/seasons', undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /schedules */
  getSchedules(
    params: { filter?: JikanScheduleFilter; kids?: boolean; sfw?: boolean; page?: number; limit?: number } = {},
    options?: JikanRequestOptions
  ): Promise<JikanPaginatedResponse<JikanAnime>> {
    return this.request<JikanPaginatedResponse<JikanAnime>>('/schedules', params, {
      ttlMs: JIKAN_TTL.SHORT,
      ...options
    });
  }

  /** GET /genres/anime */
  getAnimeGenres(
    filter?: 'genres' | 'explicit_genres' | 'themes' | 'demographics',
    options?: JikanRequestOptions
  ): Promise<JikanResponse<JikanGenre[]>> {
    return this.request<JikanResponse<JikanGenre[]>>('/genres/anime', filter ? { filter } : undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /random/anime — Returns one random anime entry (never cached) */
  getRandomAnime(options?: JikanRequestOptions): Promise<JikanResponse<JikanAnime>> {
    return this.request<JikanResponse<JikanAnime>>('/random/anime', undefined, {
      ...options,
      ttlMs: JIKAN_TTL.NONE,
      skipCache: true
    });
  }

  /** Fetches a deduplicated batch of genuine random anime entries via GET /random/anime */
  async getRandomAnimeBatch(
    count = 8,
    predicate?: (anime: JikanAnime) => boolean,
    options?: JikanRequestOptions
  ): Promise<JikanAnime[]> {
    const collected: JikanAnime[] = [];
    const seen = new Set<number>();
    const maxAttempts = Math.min(20, count * 2);

    for (let i = 0; i < maxAttempts && collected.length < count; i++) {
      if (options?.signal?.aborted) break;
      try {
        const res = await this.getRandomAnime(options);
        const anime = res?.data;
        if (!anime || !anime.mal_id || seen.has(anime.mal_id)) continue;
        seen.add(anime.mal_id);
        if (predicate && !predicate(anime)) continue;
        collected.push(anime);
      } catch (err: any) {
        if (err?.name === 'AbortError') break;
      }
    }

    return collected;
  }

  /** GET /recommendations/anime — Recent anime-to-anime recommendations across MAL */
  getRecentAnimeRecommendations(page = 1, options?: JikanRequestOptions): Promise<JikanPaginatedResponse<JikanRecentRecommendationItem>> {
    return this.request<JikanPaginatedResponse<JikanRecentRecommendationItem>>('/recommendations/anime', { page }, {
      ttlMs: JIKAN_TTL.SHORT,
      ...options
    });
  }

  /**
   * GET /anime/trending — Native Tenrai endpoint returning real-time trending anime entries
   */
  getTrendingAnime(
    params: { page?: number; limit?: number } = {},
    options?: JikanRequestOptions
  ): Promise<JikanPaginatedResponse<JikanAnime>> {
    return this.request<JikanPaginatedResponse<JikanAnime>>('/anime/trending', params, {
      ttlMs: TENRAI_TTL.SHORT,
      ...options
    });
  }

  /**
   * GET /top/episodes — Native Tenrai/Jikan endpoint for top-rated episodic anime content
   */
  getTopEpisodes(
    params: { page?: number; limit?: number } = {},
    options?: JikanRequestOptions
  ): Promise<JikanPaginatedResponse<unknown>> {
    return this.request<JikanPaginatedResponse<unknown>>('/top/episodes', params, {
      ttlMs: TENRAI_TTL.MEDIUM,
      ...options
    });
  }

  /**
   * GET /top/videos — Top promotional video releases and trailers
   */
  getTopVideos(
    params: { page?: number; limit?: number } = {},
    options?: JikanRequestOptions
  ): Promise<JikanPaginatedResponse<unknown>> {
    return this.request<JikanPaginatedResponse<unknown>>('/top/videos', params, {
      ttlMs: TENRAI_TTL.MEDIUM,
      ...options
    });
  }

  /**
   * GET /top/reviews — Community reviews leaderboard
   */
  getTopReviews(
    params: { page?: number; limit?: number } = {},
    options?: JikanRequestOptions
  ): Promise<JikanPaginatedResponse<JikanReview>> {
    return this.request<JikanPaginatedResponse<JikanReview>>('/top/reviews', params, {
      ttlMs: TENRAI_TTL.MEDIUM,
      ...options
    });
  }

  /**
   * Note: GET /watch/episodes was a Jikan-only scraper route discontinued and unsupported by Tenrai v1.
   * Use getTopEpisodes() or getAnimeVideoEpisodes() on Tenrai instead.
   */
  getRecentWatchEpisodes(_options?: JikanRequestOptions): Promise<JikanPaginatedResponse<JikanWatchEpisodeItem>> {
    console.warn('[Tenrai API] /watch/episodes route is unsupported by Tenrai v1 API. Use getTopEpisodes() instead.');
    throw new TenraiApiError('Route GET /watch/episodes is unsupported by Tenrai API v1. Use /top/episodes instead.', 404, `${TENRAI_API_BASE_URL}/watch/episodes`);
  }

  /**
   * Note: GET /watch/episodes/popular was a Jikan-only scraper route discontinued and unsupported by Tenrai v1.
   */
  getPopularWatchEpisodes(_options?: JikanRequestOptions): Promise<JikanPaginatedResponse<JikanWatchEpisodeItem>> {
    console.warn('[Tenrai API] /watch/episodes/popular route is unsupported by Tenrai v1 API. Use getTopEpisodes() instead.');
    throw new TenraiApiError('Route GET /watch/episodes/popular is unsupported by Tenrai API v1. Use /top/episodes instead.', 404, `${TENRAI_API_BASE_URL}/watch/episodes/popular`);
  }

  /**
   * Note: GET /watch/promos was a Jikan-only scraper route discontinued and unsupported by Tenrai v1.
   * Use getTopVideos() or getAnimeVideos() on Tenrai instead.
   */
  getRecentWatchPromos(_page = 1, _options?: JikanRequestOptions): Promise<JikanPaginatedResponse<JikanWatchPromoItem>> {
    console.warn('[Tenrai API] /watch/promos route is unsupported by Tenrai v1 API. Use getTopVideos() instead.');
    throw new TenraiApiError('Route GET /watch/promos is unsupported by Tenrai API v1. Use /top/videos instead.', 404, `${TENRAI_API_BASE_URL}/watch/promos`);
  }

  /**
   * Note: GET /watch/promos/popular was a Jikan-only scraper route discontinued and unsupported by Tenrai v1.
   */
  getPopularWatchPromos(_options?: JikanRequestOptions): Promise<JikanPaginatedResponse<JikanWatchPromoItem>> {
    console.warn('[Tenrai API] /watch/promos/popular route is unsupported by Tenrai v1 API. Use getTopVideos() instead.');
    throw new TenraiApiError('Route GET /watch/promos/popular is unsupported by Tenrai API v1. Use /top/videos instead.', 404, `${TENRAI_API_BASE_URL}/watch/promos/popular`);
  }

  /** GET /producers — Studios & producers catalog */
  getProducers(
    params: { page?: number; limit?: number; q?: string; order_by?: 'mal_id' | 'count' | 'favorites' | 'established'; sort?: 'asc' | 'desc'; letter?: string } = {},
    options?: JikanRequestOptions
  ): Promise<JikanPaginatedResponse<JikanProducer>> {
    return this.request<JikanPaginatedResponse<JikanProducer>>('/producers', params, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /producers/{id} */
  getProducerById(producerId: number, options?: JikanRequestOptions): Promise<JikanResponse<JikanProducer>> {
    return this.request<JikanResponse<JikanProducer>>(`/producers/${producerId}`, undefined, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }

  /** GET /top/characters — Popular anime characters ranking */
  getTopCharacters(params: { page?: number; limit?: number } = {}, options?: JikanRequestOptions): Promise<JikanPaginatedResponse<JikanTopCharacter>> {
    return this.request<JikanPaginatedResponse<JikanTopCharacter>>('/top/characters', params, {
      ttlMs: JIKAN_TTL.LONG,
      ...options
    });
  }
}

export const jikanService = new JikanServiceEngine();
export const tenraiService = jikanService; // Alias for seamless migration
export { JikanServiceEngine as TenraiServiceEngine };
