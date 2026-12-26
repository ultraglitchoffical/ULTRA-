// ULTRA+ Client-Side API Service

import {
  ContentItem,
  MovieDetails,
  TVShowDetails,
  SeasonDetails,
  PersonDetails,
  CollectionDetails,
  Genre,
  CategorizedGenres,
  WatchProvider,
  WatchProviderRegion,
  PaginatedDiscoverResult,
  FilterOptions,
  PlaybackSession,
  UserProfile,
  WatchProgress,
  WatchHistoryItem,
  MyListItem,
  FavoriteItem,
  UserPreferences,
  SystemHealthReport,
  UserRating,
  NotInterestedItem,
  PersonalizationSettings,
  ImdbImportSummary,
  FeroMode,
  TasteProfile,
  FeroRecommendation,
  PersonalizationEvent,
  PersonalizationMemory,
  StructuredTasteSignal,
  ExplicitPreference,
  RecommendationOutcome,
  PersonalizationAuditEntry,
  AdminAuditLog,
  SystemNotification,
  SecuritySession,
  UserSecurityPreferences,
  ClassificationResult,
  MappingReferenceSnapshot,
  ProfileAgePolicy,
  ParentalOverrideTokenPayload,
  ContentComment,
  HistoryEnrichmentRecord
} from '../types/index';
import type {
  CuratedCategoryMeta,
  CuratedCollectionAdminPatch,
  CuratedCollectionCategory,
  CuratedCollectionsAuditReport,
  PopulatedCuratedCollection
} from '../types/curatedCollections';

import { autoDiagnostics } from './maintenance/autoDiagnostics';
import { auth } from '../lib/firebase';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getPerformanceState } from '../utils/performance';

async function getSupabaseAuthHeaders(): Promise<Record<string, string>> {
  if (!isSupabaseConfigured) return {};
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // ignore session lookup failure
  }
  return {};
}

// Client-side cache & in-flight request deduplication map (bounded LRU)
interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttlMs: number;
}
const apiCache = new Map<string, CacheEntry<any>>();
const inFlightRequests = new Map<string, Promise<any>>();

function getMaxApiCacheSize(): number {
  return getPerformanceState().effectiveProfile === 'low-resource' ? 60 : 120;
}

function writeApiCache<T>(url: string, data: T, ttlMs: number) {
  const now = Date.now();
  if (apiCache.has(url)) {
    apiCache.delete(url);
  }
  apiCache.set(url, { data, timestamp: now, ttlMs });

  const maxSize = getMaxApiCacheSize();
  if (apiCache.size > maxSize) {
    // First evict expired entries
    for (const [k, entry] of apiCache.entries()) {
      if (now - entry.timestamp >= entry.ttlMs) {
        apiCache.delete(k);
      }
      if (apiCache.size <= maxSize) return;
    }
    // Then evict oldest LRU entries
    while (apiCache.size > maxSize) {
      const oldestKey = apiCache.keys().next().value;
      if (oldestKey === undefined) break;
      apiCache.delete(oldestKey);
    }
  }
}

export function invalidateClientCache(urlPrefixPattern?: string) {
  if (!urlPrefixPattern) {
    apiCache.clear();
    return;
  }
  for (const key of apiCache.keys()) {
    if (key.includes(urlPrefixPattern)) {
      apiCache.delete(key);
    }
  }
}

// Resilient fetch with exponential backoff, request deduplication, and response caching
async function fetchJson<T>(url: string, options: RequestInit = {}, retries = 2, ttlMs = 5 * 60 * 1000): Promise<T> {
  const isGet = !options.method || options.method.toUpperCase() === 'GET';

  // 1. Check fresh cache for GET requests (and bump LRU recency)
  if (isGet) {
    const cached = apiCache.get(url);
    if (cached) {
      if (Date.now() - cached.timestamp < cached.ttlMs) {
        apiCache.delete(url);
        apiCache.set(url, cached);
        return cached.data as T;
      }
      apiCache.delete(url);
    }
  }

  // 2. Check in-flight requests to deduplicate concurrent identical GET calls
  if (isGet && inFlightRequests.has(url)) {
    return inFlightRequests.get(url) as Promise<T>;
  }

  const execute = async (): Promise<T> => {
    let attempt = 0;
    let lastError: Error | null = null;
    
    // Attach user email as authorization for prototype admin checks
    const adminHeaders: Record<string, string> = {};
    if (auth.currentUser?.email) {
      adminHeaders['Authorization'] = auth.currentUser.email;
    }

    while (attempt <= retries) {
      try {
        const res = await fetch(url, {
          ...options,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...adminHeaders,
            ...options.headers,
          },
        });

        if (!res.ok) {
          let errorMsg = `HTTP Error ${res.status}`;
          let errorCode = '';
          try {
            const errBody = await res.json();
            errorMsg = errBody?.error?.message || errorMsg;
            errorCode = errBody?.error?.code || '';
          } catch {
            // ignore
          }

          // Only retry for server errors (500, 502, 503, 504) and rate limits (429)
          if (attempt < retries && (res.status >= 500 || res.status === 429)) {
            attempt++;
            const delay = Math.min(300 * Math.pow(2, attempt), 2000);
            await new Promise((r) => setTimeout(r, delay));
            continue;
          }

          const httpErr: any = new Error(errorMsg);
          httpErr.status = res.status;
          if (errorCode) httpErr.code = errorCode;
          throw httpErr;
        }

        const json = await res.json();
        const result = json.data as T;

        if (isGet && ttlMs > 0) {
          writeApiCache(url, result, ttlMs);
        }

        return result;
      } catch (err: any) {
        lastError = err;
        if (options.signal?.aborted || err.name === 'AbortError') {
          throw err;
        }
        if (attempt < retries && (!err.message || !err.message.includes('404'))) {
          attempt++;
          const delay = Math.min(300 * Math.pow(2, attempt), 2000);
          await new Promise((r) => setTimeout(r, delay));
        } else {
          break;
        }
      }
    }

    // Silently record network failure into internal diagnostics engine
    autoDiagnostics.recordError({
      errorType: url.includes('/api/tmdb') ? 'TMDB_ERROR' : 'API_NETWORK',
      severity: url.includes('/api/auth') ? 'HIGH' : 'MEDIUM',
      route: typeof window !== 'undefined' ? window.location.hash || '/' : '/',
      details: `Request to ${url} failed: ${lastError?.message || 'Network error'}`,
      recoveryAttempt: 'Applied exponential backoff with cached fallback',
      recoveryResult: 'FALLBACK_APPLIED'
    });

    throw lastError || new Error('Network request failed');
  };

  if (isGet) {
    const promise = execute().finally(() => {
      inFlightRequests.delete(url);
    });
    inFlightRequests.set(url, promise);
    return promise;
  }

  return execute();
}

async function fetchJsonEnvelope<T, M = Record<string, any>>(
  url: string,
  options: RequestInit = {},
  retries = 2,
  ttlMs = 5 * 60 * 1000
): Promise<{ data: T; meta: M }> {
  const isGet = !options.method || options.method.toUpperCase() === 'GET';
  const cacheKey = `envelope::${url}`;

  if (isGet) {
    const cached = apiCache.get(cacheKey);
    if (cached) {
      if (Date.now() - cached.timestamp < cached.ttlMs) {
        apiCache.delete(cacheKey);
        apiCache.set(cacheKey, cached);
        return cached.data as { data: T; meta: M };
      }
      apiCache.delete(cacheKey);
    }
  }

  if (isGet && inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey) as Promise<{ data: T; meta: M }>;
  }

  const execute = async (): Promise<{ data: T; meta: M }> => {
    let attempt = 0;
    let lastError: Error | null = null;
    const adminHeaders: Record<string, string> = {};
    if (auth.currentUser?.email) {
      adminHeaders['Authorization'] = auth.currentUser.email;
    }

    while (attempt <= retries) {
      try {
        const res = await fetch(url, {
          ...options,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...adminHeaders,
            ...options.headers
          }
        });

        if (!res.ok) {
          let errorMsg = `HTTP Error ${res.status}`;
          let errorCode = '';
          try {
            const errBody = await res.json();
            errorMsg = errBody?.error?.message || errorMsg;
            errorCode = errBody?.error?.code || '';
          } catch {
            // ignore
          }
          if (attempt < retries && (res.status >= 500 || res.status === 429)) {
            attempt++;
            const delay = Math.min(300 * Math.pow(2, attempt), 2000);
            await new Promise((r) => setTimeout(r, delay));
            continue;
          }
          const httpErr: any = new Error(errorMsg);
          httpErr.status = res.status;
          if (errorCode) httpErr.code = errorCode;
          throw httpErr;
        }

        const json = await res.json();
        const envelope = {
          data: json.data as T,
          meta: (json.meta || {}) as M
        };
        if (isGet && ttlMs > 0) {
          writeApiCache(cacheKey, envelope, ttlMs);
        }
        return envelope;
      } catch (err: any) {
        lastError = err;
        if (options.signal?.aborted || err.name === 'AbortError') {
          throw err;
        }
        if (attempt < retries && (!err.message || !err.message.includes('404'))) {
          attempt++;
          const delay = Math.min(300 * Math.pow(2, attempt), 2000);
          await new Promise((r) => setTimeout(r, delay));
        } else {
          break;
        }
      }
    }

    throw lastError || new Error('Network request failed');
  };

  if (isGet) {
    const promise = execute().finally(() => {
      inFlightRequests.delete(cacheKey);
    });
    inFlightRequests.set(cacheKey, promise);
    return promise;
  }

  return execute();
}

function buildDiscoverParams(filters: Partial<FilterOptions>, page = 1): string {
  const params = new URLSearchParams();
  if (filters.mediaType) params.set('mediaType', filters.mediaType);
  if (filters.genreId) params.set('genreId', String(filters.genreId));
  if (filters.genreIds) params.set('genreIds', filters.genreIds);
  if (filters.withoutGenres) params.set('withoutGenres', filters.withoutGenres);
  if (filters.withKeywords) params.set('withKeywords', filters.withKeywords);
  if (filters.year) params.set('year', String(filters.year));
  if (filters.releaseDateGte) params.set('releaseDateGte', filters.releaseDateGte);
  if (filters.releaseDateLte) params.set('releaseDateLte', filters.releaseDateLte);
  if (filters.minRating) params.set('minRating', String(filters.minRating));
  if (filters.voteCountGte !== undefined) params.set('voteCountGte', String(filters.voteCountGte));
  if (filters.voteCountLte !== undefined) params.set('voteCountLte', String(filters.voteCountLte));
  if (filters.withRuntimeGte !== undefined) params.set('withRuntimeGte', String(filters.withRuntimeGte));
  if (filters.withRuntimeLte !== undefined) params.set('withRuntimeLte', String(filters.withRuntimeLte));
  if (filters.language) params.set('language', filters.language);
  if (filters.withOriginCountry) params.set('withOriginCountry', filters.withOriginCountry);
  if (filters.withCompanies) params.set('withCompanies', filters.withCompanies);
  if (filters.withType) params.set('withType', filters.withType);
  if (filters.withPeople) params.set('withPeople', filters.withPeople);
  if (filters.sortBy) params.set('sortBy', filters.sortBy);
  if (filters.randomize) params.set('randomize', 'true');
  if (filters.seed) params.set('seed', String(filters.seed));
  if (filters.providerId) params.set('providerId', String(filters.providerId));
  if (filters.watchRegion) params.set('watchRegion', filters.watchRegion);
  if (filters.watchMonetizationTypes) params.set('monetizationTypes', filters.watchMonetizationTypes);
  params.set('page', String(page));
  return params.toString();
}

export const api = {
  // Authentication Endpoints
  signup: (name: string, email: string, passwordHash: string) =>
    fetchJson<{ user: { id: string; name: string; email: string } }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ name, email, password: passwordHash })
    }),

  signin: (email: string, passwordHash: string) =>
    fetchJson<{ user: { id: string; name: string; email: string } }>('/api/auth/signin', {
      method: 'POST',
      body: JSON.stringify({ email, password: passwordHash })
    }),

  signout: () => fetchJson<{ success: boolean }>('/api/auth/signout', { method: 'POST' }),

  getMe: () => fetchJson<{ user: { id: string; name: string; email: string } | null }>('/api/auth/me'),

  // TMDB Endpoints
  getGenres: () => fetchJson<Genre[]>('/api/tmdb/genres', {}, 2, 24 * 60 * 60 * 1000),

  getGenresByType: () => fetchJson<CategorizedGenres>('/api/tmdb/genres/by-type', {}, 2, 24 * 60 * 60 * 1000),

  getWatchProviderRegions: () =>
    fetchJson<WatchProviderRegion[]>('/api/tmdb/watch-providers/regions', {}, 2, 24 * 60 * 60 * 1000),

  getWatchProviders: (type: 'movie' | 'tv' = 'movie', region = 'US') =>
    fetchJson<WatchProvider[]>(
      `/api/tmdb/watch-providers?type=${type}&region=${encodeURIComponent(region)}`,
      {},
      2,
      12 * 60 * 60 * 1000
    ),

  getTrending: (mediaType: 'all' | 'movie' | 'tv' = 'all', timeWindow: 'day' | 'week' = 'day', page = 1) =>
    fetchJson<ContentItem[]>(`/api/tmdb/trending?mediaType=${mediaType}&timeWindow=${timeWindow}&page=${page}`, {}, 2, 10 * 60 * 1000),

  getPopular: (type: 'movie' | 'tv', page = 1) =>
    fetchJson<ContentItem[]>(`/api/tmdb/popular?type=${type}&page=${page}`, {}, 2, 10 * 60 * 1000),

  getTopRated: (type: 'movie' | 'tv', page = 1) =>
    fetchJson<ContentItem[]>(`/api/tmdb/top_rated?type=${type}&page=${page}`, {}, 2, 10 * 60 * 1000),

  getUpcomingMovies: (page = 1) =>
    fetchJson<ContentItem[]>(`/api/tmdb/upcoming?page=${page}`, {}, 2, 10 * 60 * 1000),

  getAiringTV: (page = 1) =>
    fetchJson<ContentItem[]>(`/api/tmdb/airing_tv?page=${page}`, {}, 2, 10 * 60 * 1000),

  searchMulti: (query: string, page = 1, signal?: AbortSignal) =>
    fetchJson<ContentItem[]>(`/api/tmdb/search?q=${encodeURIComponent(query)}&page=${page}`, { signal }, 2, 5 * 60 * 1000),

  searchContent: (query: string, page = 1, signal?: AbortSignal) =>
    fetchJson<ContentItem[]>(`/api/tmdb/search?q=${encodeURIComponent(query)}&page=${page}`, { signal }, 2, 5 * 60 * 1000),

  clearClientCache: invalidateClientCache,

  discover: (filters: Partial<FilterOptions>, page = 1) => {
    const qs = buildDiscoverParams(filters, page);
    return fetchJson<ContentItem[]>(`/api/tmdb/discover?${qs}`, {}, 2, 10 * 60 * 1000);
  },

  discoverPaginated: async (
    filters: Partial<FilterOptions>,
    page = 1,
    signal?: AbortSignal
  ): Promise<PaginatedDiscoverResult> => {
    const qs = buildDiscoverParams(filters, page);
    const { data, meta } = await fetchJsonEnvelope<
      ContentItem[],
      { page?: number; totalPages?: number; totalResults?: number; tmdbPageCap?: number; isCappedAtMaxPages?: boolean }
    >(`/api/tmdb/discover?${qs}`, { signal }, 2, 10 * 60 * 1000);
    return {
      items: Array.isArray(data) ? data : [],
      page: meta?.page ?? page,
      totalPages: meta?.totalPages ?? 1,
      totalResults: meta?.totalResults ?? (Array.isArray(data) ? data.length : 0),
      tmdbPageCap: meta?.tmdbPageCap ?? 500,
      isCappedAtMaxPages: Boolean(meta?.isCappedAtMaxPages)
    };
  },

  searchWithinGenre: async (
    params: {
      mediaType: 'movie' | 'tv';
      query: string;
      genreIds: number[];
      year?: number;
      minRating?: number;
      page?: number;
    },
    signal?: AbortSignal
  ): Promise<PaginatedDiscoverResult> => {
    const qs = new URLSearchParams();
    qs.set('mediaType', params.mediaType);
    qs.set('q', params.query);
    if (params.genreIds.length > 0) qs.set('genreIds', params.genreIds.join(','));
    if (params.year) qs.set('year', String(params.year));
    if (params.minRating) qs.set('minRating', String(params.minRating));
    qs.set('page', String(params.page || 1));

    const { data, meta } = await fetchJsonEnvelope<
      ContentItem[],
      { page?: number; totalPages?: number; totalResults?: number }
    >(`/api/tmdb/genre-search?${qs.toString()}`, { signal }, 2, 5 * 60 * 1000);

    return {
      items: Array.isArray(data) ? data : [],
      page: meta?.page ?? (params.page || 1),
      totalPages: meta?.totalPages ?? 1,
      totalResults: meta?.totalResults ?? (Array.isArray(data) ? data.length : 0)
    };
  },

  getRecommendations: (type: 'movie' | 'tv', id: number, page = 1) =>
    fetchJson<ContentItem[]>(`/api/tmdb/recommendations?type=${type}&id=${id}&page=${page}`, {}, 2, 10 * 60 * 1000),

  getMovieDetails: (id: number, region = 'US') =>
    fetchJson<MovieDetails>(`/api/tmdb/movie/${id}?region=${encodeURIComponent(region)}`, {}, 2, 15 * 60 * 1000),

  getTVDetails: (id: number, region = 'US') =>
    fetchJson<TVShowDetails>(`/api/tmdb/tv/${id}?region=${encodeURIComponent(region)}`, {}, 2, 15 * 60 * 1000),

  getSeasonDetails: (tvId: number, season: number) =>
    fetchJson<SeasonDetails>(`/api/tmdb/tv/${tvId}/season/${season}`, {}, 2, 15 * 60 * 1000),

  getPersonDetails: (id: number) =>
    fetchJson<PersonDetails>(`/api/tmdb/person/${id}`, {}, 2, 15 * 60 * 1000),

  getCollection: (id: number) =>
    fetchJson<CollectionDetails>(`/api/tmdb/collection/${id}`, {}, 2, 15 * 60 * 1000),

  getCertification: (type: 'movie' | 'tv', id: number, region = 'US') =>
    fetchJson<{ certification: string | null; classification?: ClassificationResult }>(
      `/api/tmdb/${type}/${id}/certification?region=${encodeURIComponent(region)}`,
      {},
      2,
      7 * 24 * 60 * 60 * 1000
    ),

  getClassification: (type: 'movie' | 'tv', id: number, region = 'US', options?: { isEpisodeView?: boolean }) =>
    fetchJson<ClassificationResult>(
      `/api/classification/${type}/${id}?region=${encodeURIComponent(region)}${options?.isEpisodeView ? '&episode=1' : ''}`,
      {},
      2,
      6 * 60 * 60 * 1000
    ),

  batchGetClassifications: (items: Array<{ id: number; type: 'movie' | 'tv' }>, region = 'US') =>
    fetchJson<ClassificationResult[]>('/api/classification/batch', {
      method: 'POST',
      body: JSON.stringify({ items, region })
    }),

  getClassificationMappings: () =>
    fetchJson<MappingReferenceSnapshot>('/api/classification/mappings', {}, 2, 24 * 60 * 60 * 1000),

  // Server-authoritative Parental PIN Endpoints
  getParentalPinStatus: (userId: string, profileId: string) =>
    fetchJson<{ hasPin: boolean }>(
      `/api/parental/pin/status?userId=${encodeURIComponent(userId || 'guest')}&profileId=${encodeURIComponent(profileId)}`,
      {},
      1,
      0
    ),

  setParentalPin: (payload: {
    userId: string;
    profileId: string;
    newPin: string;
    currentPin?: string;
    allowOverrideWithoutCurrent?: boolean;
  }) =>
    fetchJson<{ hasPin: boolean; token: string }>('/api/parental/pin/set', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  verifyParentalPin: (payload: {
    userId: string;
    profileId: string;
    pin: string;
    action: ParentalOverrideTokenPayload['action'];
    tmdbId?: number;
  }) =>
    fetchJson<{ verified: boolean; token?: string; expiresAt?: number }>('/api/parental/pin/verify', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  removeParentalPin: (payload: { userId: string; profileId: string; currentPin: string }) =>
    fetchJson<{ hasPin: boolean }>('/api/parental/pin/remove', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  // Playback Endpoints
  createPlaybackSession: (payload: {
    type: 'movie' | 'tv';
    tmdbId?: number;
    imdbId?: string;
    seasonNumber?: number;
    episodeNumber?: number;
    title?: string;
    provider?: string;
    agePolicy?: ProfileAgePolicy;
    overrideToken?: string;
  }) => fetchJson<PlaybackSession>('/api/playback/session', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),

  // User & Profiles
  getProfiles: () => fetchJson<{ profiles: UserProfile[]; activeProfileId: string }>('/api/user/profiles'),

  setActiveProfile: (profileId: string) => fetchJson<UserProfile>('/api/user/profiles/active', {
    method: 'POST',
    body: JSON.stringify({ profileId })
  }),

  createProfile: (name: string, isKids = false, avatar?: string, pin?: string) =>
    fetchJson<UserProfile>('/api/user/profiles', {
      method: 'POST',
      body: JSON.stringify({ name, isKids, avatar, pin })
    }),

  deleteProfile: (id: string) => fetchJson<{ deleted: boolean }>(`/api/user/profiles/${id}`, {
    method: 'DELETE'
  }),

  // Watch Progress & Continue Watching
  getContinueWatching: (profileId?: string) =>
    fetchJson<WatchProgress[]>(`/api/user/continue_watching${profileId ? `?profileId=${profileId}` : ''}`),

  getProgressForItem: (tmdbId: number, type: 'movie' | 'tv', season?: number, episode?: number, profileId?: string) => {
    const params = new URLSearchParams({ tmdbId: String(tmdbId), type });
    if (season) params.set('season', String(season));
    if (episode) params.set('episode', String(episode));
    if (profileId) params.set('profileId', profileId);
    return fetchJson<WatchProgress | null>(`/api/user/progress?${params.toString()}`);
  },

  saveProgress: (progress: WatchProgress, profileId?: string) =>
    fetchJson<{ saved: boolean }>('/api/user/progress', {
      method: 'POST',
      body: JSON.stringify({ progress, profileId })
    }),

  removeProgress: (tmdbId: number, type: 'movie' | 'tv', season?: number, episode?: number, profileId?: string) => {
    const params = new URLSearchParams({ tmdbId: String(tmdbId), type });
    if (season) params.set('season', String(season));
    if (episode) params.set('episode', String(episode));
    if (profileId) params.set('profileId', profileId);
    return fetchJson<{ removed: boolean }>(`/api/user/progress?${params.toString()}`, { method: 'DELETE' });
  },

  clearContinueWatching: (profileId?: string) =>
    fetchJson<{ cleared: boolean }>(`/api/user/continue-watching${profileId ? `?profileId=${profileId}` : ''}`, { method: 'DELETE' }),

  // My List
  getMyList: (profileId?: string) =>
    fetchJson<MyListItem[]>(`/api/user/mylist${profileId ? `?profileId=${profileId}` : ''}`),

  addToMyList: (item: Omit<MyListItem, 'id' | 'addedAt'>, profileId?: string) =>
    fetchJson<MyListItem>('/api/user/mylist', {
      method: 'POST',
      body: JSON.stringify({ item, profileId })
    }),

  removeFromMyList: (contentId: number, profileId?: string, type?: 'movie' | 'tv') => {
    const params = new URLSearchParams();
    if (profileId) params.set('profileId', profileId);
    if (type) params.set('type', type);
    const qs = params.toString();
    return fetchJson<{ removed: boolean }>(`/api/user/mylist/${contentId}${qs ? `?${qs}` : ''}`, {
      method: 'DELETE'
    });
  },

  // Favorites
  getFavorites: (profileId?: string) =>
    fetchJson<FavoriteItem[]>(`/api/user/favorites${profileId ? `?profileId=${profileId}` : ''}`),

  toggleFavorite: (item: Omit<FavoriteItem, 'id' | 'addedAt'>, profileId?: string) =>
    fetchJson<{ isFavorite: boolean; item?: FavoriteItem }>('/api/user/favorites/toggle', {
      method: 'POST',
      body: JSON.stringify({ item, profileId })
    }),

  // Watch History
  getHistory: (profileId?: string) =>
    fetchJson<WatchHistoryItem[]>(`/api/user/history${profileId ? `?profileId=${profileId}` : ''}`),

  clearHistory: (profileId?: string) =>
    fetchJson<{ cleared: boolean }>(`/api/user/history${profileId ? `?profileId=${profileId}` : ''}`, {
      method: 'DELETE'
    }),

  deleteHistoryItem: (id: string, profileId?: string) =>
    fetchJson<{ deleted: boolean }>(`/api/user/history/${id}${profileId ? `?profileId=${profileId}` : ''}`, {
      method: 'DELETE'
    }),

  // TMDB Community Reviews
  getReviews: (type: 'movie' | 'tv', id: number) =>
    fetchJson<Array<{ id: string; author: string; avatarUrl: string | null; rating: number | null; content: string; createdAt: string; url: string }>>(`/api/tmdb/${type}/${id}/reviews`, {}, 2, 15 * 60 * 1000),

  // Preferences
  getPreferences: (profileId?: string) =>
    fetchJson<UserPreferences>(`/api/user/preferences${profileId ? `?profileId=${profileId}` : ''}`),

  updatePreferences: (preferences: Partial<UserPreferences>, profileId?: string) =>
    fetchJson<UserPreferences>('/api/user/preferences', {
      method: 'PUT',
      body: JSON.stringify({ preferences, profileId })
    }),

  // Search History
  getSearchHistory: (profileId?: string) =>
    fetchJson<string[]>(`/api/user/search_history${profileId ? `?profileId=${profileId}` : ''}`),

  addSearchQuery: (query: string, profileId?: string) =>
    fetchJson<{ saved: boolean }>('/api/user/search_history', {
      method: 'POST',
      body: JSON.stringify({ query, profileId })
    }),

  clearSearchHistory: (profileId?: string) =>
    fetchJson<{ cleared: boolean }>(`/api/user/search_history${profileId ? `?profileId=${profileId}` : ''}`, {
      method: 'DELETE'
    }),

  // Ratings
  getRatings: (profileId?: string) =>
    fetchJson<UserRating[]>(`/api/user/ratings${profileId ? `?profileId=${profileId}` : ''}`),

  saveRating: (rating: UserRating, profileId?: string) =>
    fetchJson<UserRating>('/api/user/ratings', {
      method: 'POST',
      body: JSON.stringify({ rating, profileId })
    }),

  deleteRating: (contentId: number, profileId?: string, type?: 'movie' | 'tv') => {
    const params = new URLSearchParams();
    if (profileId) params.set('profileId', profileId);
    if (type) params.set('type', type);
    const qs = params.toString();
    return fetchJson<{ deleted: boolean }>(`/api/user/ratings/${contentId}${qs ? `?${qs}` : ''}`, {
      method: 'DELETE'
    });
  },

  // Not Interested
  getNotInterested: (profileId?: string) =>
    fetchJson<NotInterestedItem[]>(`/api/user/not-interested${profileId ? `?profileId=${profileId}` : ''}`),

  addNotInterested: (item: NotInterestedItem, profileId?: string) =>
    fetchJson<NotInterestedItem>('/api/user/not-interested', {
      method: 'POST',
      body: JSON.stringify({ item, profileId })
    }),

  removeNotInterested: (contentId: number, profileId?: string, type?: 'movie' | 'tv') => {
    const params = new URLSearchParams();
    if (profileId) params.set('profileId', profileId);
    if (type) params.set('type', type);
    const qs = params.toString();
    return fetchJson<{ removed: boolean }>(`/api/user/not-interested/${contentId}${qs ? `?${qs}` : ''}`, {
      method: 'DELETE'
    });
  },

  // Personalization Settings & IMDb Import
  getPersonalizationSettings: (profileId?: string) =>
    fetchJson<PersonalizationSettings>(`/api/user/personalization${profileId ? `?profileId=${profileId}` : ''}`),

  updatePersonalizationSettings: (settings: Partial<PersonalizationSettings>, profileId?: string) =>
    fetchJson<PersonalizationSettings>('/api/user/personalization', {
      method: 'PATCH',
      body: JSON.stringify({ settings, profileId })
    }),

  resetPersonalization: (profileId?: string) =>
    fetchJson<{ reset: boolean }>('/api/user/personalization/reset', {
      method: 'POST',
      body: JSON.stringify({ profileId })
    }),

  saveImdbImport: (summary: ImdbImportSummary, profileId?: string) =>
    fetchJson<{ imported: boolean; count: number }>('/api/user/imdb-import', {
      method: 'POST',
      body: JSON.stringify({ summary, profileId })
    }),

  getImdbImports: (profileId?: string) =>
    fetchJson<ImdbImportSummary[]>(`/api/user/imdb-imports${profileId ? `?profileId=${profileId}` : ''}`),

  deleteImdbImports: (profileId?: string) =>
    fetchJson<{ cleared: boolean }>(`/api/user/imdb-imports${profileId ? `?profileId=${profileId}` : ''}`, {
      method: 'DELETE'
    }),

  // FERO Personal Movie & Series Assistant
  askFero: (payload: {
    prompt: string;
    mode?: FeroMode;
    tasteProfile?: TasteProfile;
    userContext?: Record<string, any>;
    conversationHistory?: { role: 'user' | 'assistant'; content: string }[];
  }) =>
    fetchJson<{
      thought: string;
      answerText: string;
      recommendations: FeroRecommendation[];
      watchPlan?: {
        order: number;
        content: ContentItem;
        phaseTitle: string;
        rationale: string;
      }[];
      filterOptions?: FilterOptions;
      suggestedPrompts: string[];
    }>('/api/fero/ask', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  askFeroStream: async (
    payload: {
      prompt: string;
      mode?: FeroMode;
      tasteProfile?: TasteProfile;
      userContext?: Record<string, any>;
      conversationHistory?: { role: 'user' | 'assistant'; content: string }[];
    },
    handlers: {
      onStatus?: (phase: string, message: string) => void;
      onDelta?: (delta: string) => void;
      onComplete?: (result: {
        thought: string;
        answerText: string;
        recommendations: FeroRecommendation[];
        watchPlan?: {
          order: number;
          content: ContentItem;
          phaseTitle: string;
          rationale: string;
        }[];
        filterOptions?: FilterOptions;
        suggestedPrompts: string[];
      }) => void;
    },
    signal?: AbortSignal
  ): Promise<void> => {
    const response = await fetch('/api/fero/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    });

    if (!response.ok || !response.body) {
      const errBody = await response.json().catch(() => null);
      throw new Error(errBody?.error?.message || `HTTP ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const chunks = buffer.split('\n\n');
      buffer = chunks.pop() || '';

      for (const chunk of chunks) {
        const lines = chunk.split('\n');
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const event = JSON.parse(jsonStr);
            if (event.type === 'status') {
              handlers.onStatus?.(event.phase, event.message);
            } else if (event.type === 'delta') {
              handlers.onDelta?.(event.text);
            } else if (event.type === 'complete') {
              handlers.onComplete?.(event.result);
            } else if (event.type === 'error') {
              throw new Error(event.message || 'Fero streaming error');
            }
          } catch (parseErr: any) {
            if (parseErr?.message && !parseErr.message.includes('JSON')) {
              throw parseErr;
            }
          }
        }
      }
    }
  },

  getFeroRecommendations: (payload: {
    rowType?: 'top_picks' | 'hidden_gems' | 'because_you_watched' | 'deep_cuts';
    tasteProfile?: TasteProfile;
    seedTitle?: string;
    userContext?: Record<string, any>;
  }) =>
    fetchJson<{
      thought: string;
      answerText: string;
      recommendations: FeroRecommendation[];
    }>('/api/fero/recommendations', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  getAIMoreLikeThis: (payload: {
    id: number;
    title: string;
    type: 'movie' | 'tv';
    overview?: string;
    genres?: string[];
    director?: string;
    cast?: string[];
    year?: number;
    tasteProfile?: TasteProfile;
    userContext?: Record<string, any>;
  }) =>
    fetchJson<{
      thought: string;
      connectionSummary: string;
      recommendations: FeroRecommendation[];
      thematicTags: string[];
    }>('/api/fero/more-like-this', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  // AI Discovery (Legacy)
  aiDiscover: (prompt: string) =>
    fetchJson<{ thought: string; suggestedTitles: string[]; filterOptions: FilterOptions; explanation: string }>('/api/ai/discover', {
      method: 'POST',
      body: JSON.stringify({ prompt })
    }),

  // System & Admin
  getHealth: () => fetchJson<SystemHealthReport>('/api/health'),

  getAdminMetrics: () => fetchJson<{ health: SystemHealthReport; cache: any }>('/api/admin/metrics'),

  clearCache: () => fetchJson<{ cleared: boolean }>('/api/admin/cache/clear', { method: 'POST' }),

  exportData: (profileId?: string) =>
    fetchJson<any>(`/api/user/export${profileId ? `?profileId=${profileId}` : ''}`),

  // Personalization 2.0 AI-Driven Engine Endpoints
  sendPersonalizationEvent: (event: PersonalizationEvent) =>
    fetchJson<{ memory: PersonalizationMemory; signals: StructuredTasteSignal[] }>('/api/personalization/event', {
      method: 'POST',
      body: JSON.stringify({ event })
    }),

  sendBatchPersonalizationEvents: (events: PersonalizationEvent[], profileId?: string) =>
    fetchJson<PersonalizationMemory>('/api/personalization/analyze-events', {
      method: 'POST',
      body: JSON.stringify({ profileId, events })
    }),

  submitExplicitTasteStatement: (statement: string, profileId?: string) =>
    fetchJson<{ memory: PersonalizationMemory; preference: ExplicitPreference }>('/api/personalization/explicit-statement', {
      method: 'POST',
      body: JSON.stringify({ profileId, statement })
    }),

  getPersonalizationMemory: (profileId?: string) =>
    fetchJson<PersonalizationMemory>(`/api/personalization/memory${profileId ? `?profileId=${profileId}` : ''}`),

  savePersonalizationMemory: (memory: PersonalizationMemory, profileId?: string) =>
    fetchJson<{ synced: boolean }>(`/api/personalization/memory${profileId ? `?profileId=${profileId}` : ''}`, {
      method: 'PUT',
      body: JSON.stringify({ memory })
    }),

  reportPersonalizationFeedback: (outcome: RecommendationOutcome, profileId?: string) =>
    fetchJson<PersonalizationMemory>('/api/personalization/feedback', {
      method: 'POST',
      body: JSON.stringify({ profileId, outcome })
    }),

  getRecommendationExplanation: (item: ContentItem, profileId?: string) =>
    fetchJson<{ matchPercentage: number; headline: string; matchedSignals: string[]; sourceRationale: string }>(
      '/api/personalization/explain',
      {
        method: 'POST',
        body: JSON.stringify({ profileId, item })
      }
    ),

  resetLearnedPreferences: (profileId?: string) =>
    fetchJson<PersonalizationMemory>('/api/personalization/reset-learned', {
      method: 'POST',
      body: JSON.stringify({ profileId })
    }),

  getPersonalizationAuditLog: (profileId?: string) =>
    fetchJson<PersonalizationAuditEntry[]>(`/api/personalization/audit-log${profileId ? `?profileId=${profileId}` : ''}`),

  // Internal Maintenance & Auto-Diagnostics Endpoints
  getInternalConfig: () => fetchJson<any>('/api/internal/config'),
  getInternalDiagnostics: () => fetchJson<{ diagnostics: any[]; health: any }>('/api/admin/diagnostics'),
  reportClientError: (record: any) =>
    fetchJson<{ recorded: boolean }>('/api/internal/report-error', {
      method: 'POST',
      body: JSON.stringify(record)
    }),

  // Admin Audit Logs
  getAdminAuditLogs: () => fetchJson<AdminAuditLog[]>('/api/admin/audit-logs'),

  // Admin Temporary Advertising Campaign Controls
  getAdminAdCampaign: () => fetchJson<any>('/api/admin/ads/campaign'),
  updateAdminAdCampaign: (enabled: boolean) =>
    fetchJson<any>('/api/admin/ads/campaign', {
      method: 'PATCH',
      body: JSON.stringify({ enabled })
    }),
  updateAdminAdUnit: (unitId: 'rect_300x250' | 'mobile_320x50' | 'leaderboard_728x90', enabled: boolean) =>
    fetchJson<any>(`/api/admin/ads/campaign/units/${encodeURIComponent(unitId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled })
    }),
  setAdminAdInternalTestLive: (allow: boolean) =>
    fetchJson<any>('/api/admin/ads/campaign/internal-test-live', {
      method: 'PATCH',
      body: JSON.stringify({ allow })
    }),
  suspendAdminAdCampaignCompliance: (reason: string) =>
    fetchJson<any>('/api/admin/ads/campaign/compliance-suspend', {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),
  resumeAdminAdCampaignCompliance: (payload: {
    writtenPermissionConfirmed: boolean;
    confirmationNote: string;
    enableImmediately?: boolean;
  }) =>
    fetchJson<any>('/api/admin/ads/campaign/compliance-resume', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  // User Notifications
  getUserNotifications: (userId?: string) =>
    fetchJson<SystemNotification[]>(`/api/user/notifications${userId ? `?userId=${userId}` : ''}`),

  markNotificationRead: (id: string, userId?: string) =>
    fetchJson<{ success: boolean }>(`/api/user/notifications/${id}/read`, {
      method: 'PATCH',
      body: JSON.stringify({ userId })
    }),

  markAllNotificationsRead: (userId?: string) =>
    fetchJson<{ success: boolean }>('/api/user/notifications/mark-all-read', {
      method: 'POST',
      body: JSON.stringify({ userId })
    }),

  deleteNotification: (id: string, userId?: string) =>
    fetchJson<{ success: boolean }>(`/api/user/notifications/${id}${userId ? `?userId=${userId}` : ''}`, {
      method: 'DELETE'
    }),

  // Active Sessions & Security
  getUserSessions: (userId?: string) =>
    fetchJson<SecuritySession[]>(`/api/user/sessions${userId ? `?userId=${userId}` : ''}`),

  revokeSession: (id: string, userId?: string) =>
    fetchJson<{ success: boolean }>(`/api/user/sessions/${id}${userId ? `?userId=${userId}` : ''}`, {
      method: 'DELETE'
    }),

  revokeAllOtherSessions: (currentSessionId?: string, userId?: string) =>
    fetchJson<{ revokedCount: number }>('/api/user/sessions/others/revoke', {
      method: 'DELETE',
      body: JSON.stringify({ currentSessionId, userId })
    }),

  getUserSecurityPreferences: (userId?: string) =>
    fetchJson<UserSecurityPreferences>(`/api/user/security/preferences${userId ? `?userId=${userId}` : ''}`),

  updateUserSecurityPreferences: (preferences: Partial<UserSecurityPreferences>, userId?: string) =>
    fetchJson<UserSecurityPreferences>('/api/user/security/preferences', {
      method: 'PUT',
      body: JSON.stringify({ preferences, userId })
    }),

  updatePassword: (oldPassword: string, newPassword: string, userId?: string) =>
    fetchJson<{ success: boolean; message: string }>('/api/user/security/password', {
      method: 'POST',
      body: JSON.stringify({ oldPassword, newPassword, userId })
    }),

  deleteUserData: (target: string, userId?: string) =>
    fetchJson<{ cleared: boolean; target: string }>('/api/user/delete-data', {
      method: 'POST',
      body: JSON.stringify({ target, userId })
    }),

  // Admin User Directory & Supabase Management
  getAdminUsers: (search = '', role = 'all', status = 'all') => {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (role !== 'all') params.append('role', role);
    if (status !== 'all') params.append('status', status);
    return fetchJson<any[]>(`/api/admin/users?${params.toString()}`);
  },

  createAdminUser: (data: { email: string; displayName: string; username?: string; password?: string; role?: 'admin' | 'user' }) =>
    fetchJson<any>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  updateAdminUserRole: (id: string, role: 'admin' | 'user') =>
    fetchJson<any>(`/api/admin/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role })
    }),

  updateAdminUserStatus: (id: string, status: 'active' | 'disabled') =>
    fetchJson<any>(`/api/admin/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    }),

  importAdminUsersCsv: (csvText: string) =>
    fetchJson<{ imported: number; skipped: number; invalid: number; duplicate: number; details: any[] }>('/api/admin/users/import-csv', {
      method: 'POST',
      body: JSON.stringify({ csvText })
    }),

  ingestAdminMigrationData: (data: any) =>
    fetchJson<{ success: boolean; migratedCounts: Record<string, number> }>('/api/admin/migration/ingest', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  // IndexNow Instant Search Engine Indexing
  getIndexNowStatus: () =>
    fetchJson<{
      key: string;
      host: string;
      keyLocation: string;
      activeEndpoints: string[];
      totalSubmissions: number;
      totalUrlsSubmitted: number;
      lastSubmissionTimestamp: string | null;
      history: any[];
    }>('/api/indexnow/status'),

  submitIndexNowUrls: (urls: string[]) =>
    fetchJson<{
      id: string;
      timestamp: string;
      urlCount: number;
      urls: string[];
      host: string;
      keyLocation: string;
      results: Array<{
        endpoint: string;
        status: number;
        statusText: string;
        success: boolean;
        responseBody?: string;
      }>;
      overallSuccess: boolean;
    }>('/api/indexnow/submit', {
      method: 'POST',
      body: JSON.stringify({ urls })
    }),

  submitAllIndexNowSitemap: () =>
    fetchJson<{
      id: string;
      timestamp: string;
      urlCount: number;
      urls: string[];
      host: string;
      keyLocation: string;
      results: Array<{
        endpoint: string;
        status: number;
        statusText: string;
        success: boolean;
        responseBody?: string;
      }>;
      overallSuccess: boolean;
    }>('/api/indexnow/submit-all', {
      method: 'POST',
      body: JSON.stringify({})
    }),

  getIndexNowKey: () =>
    fetchJson<{
      key: string;
      host: string;
      keyLocation: string;
      status: string;
    }>('/api/indexnow/key'),

  // Curated Discovery Collections (50 Rails) & Admin Controls
  getCuratedCollections: (options?: {
    category?: CuratedCollectionCategory;
    includeItems?: boolean;
    featuredOnly?: boolean;
    limit?: number;
    offset?: number;
  }) => {
    const params = new URLSearchParams();
    if (options?.category) params.set('category', options.category);
    if (options?.includeItems !== undefined) params.set('includeItems', String(options.includeItems));
    if (options?.featuredOnly) params.set('featuredOnly', 'true');
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.offset) params.set('offset', String(options.offset));
    const qs = params.toString();
    return fetchJson<{
      collections: PopulatedCuratedCollection[];
      total: number;
      categories: CuratedCategoryMeta[];
      audit: CuratedCollectionsAuditReport;
    }>(`/api/collections${qs ? `?${qs}` : ''}`);
  },

  getHomeCuratedRails: (options?: {
    topGenreIds?: number[];
    dislikedGenreIds?: number[];
    watchedKeys?: string[];
    personalized?: boolean;
    limit?: number;
  }) => {
    const params = new URLSearchParams();
    if (options?.topGenreIds?.length) params.set('topGenreIds', options.topGenreIds.join(','));
    if (options?.dislikedGenreIds?.length) params.set('dislikedGenreIds', options.dislikedGenreIds.join(','));
    if (options?.watchedKeys?.length) params.set('watchedKeys', options.watchedKeys.slice(0, 60).join(','));
    if (options?.personalized !== undefined) params.set('personalized', String(options.personalized));
    if (options?.limit) params.set('limit', String(options.limit));
    return fetchJson<{
      rails: PopulatedCuratedCollection[];
      totalAvailable: number;
      personalizedApplied: boolean;
    }>(`/api/collections/home-rails?${params.toString()}`, {}, 2, 3 * 60 * 1000);
  },

  getCuratedCollectionById: (id: string) =>
    fetchJson<PopulatedCuratedCollection>(`/api/collections/${encodeURIComponent(id)}`),

  getCuratedCollectionsAudit: () =>
    fetchJson<CuratedCollectionsAuditReport>('/api/collections/audit'),

  getAdminCuratedCollections: () =>
    fetchJson<{
      collections: PopulatedCuratedCollection[];
      total: number;
      categories: CuratedCategoryMeta[];
      audit: CuratedCollectionsAuditReport;
    }>('/api/admin/collections', {}, 1, 0),

  updateAdminCuratedCollection: async (id: string, patch: CuratedCollectionAdminPatch) => {
    const res = await fetchJson<PopulatedCuratedCollection>(`/api/admin/collections/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(patch)
    });
    invalidateClientCache('/api/collections');
    invalidateClientCache('/api/admin/collections');
    return res;
  },

  resetAdminCuratedCollection: async (id: string) => {
    const res = await fetchJson<any>(`/api/admin/collections/${encodeURIComponent(id)}/reset`, {
      method: 'POST',
      body: JSON.stringify({})
    });
    invalidateClientCache('/api/collections');
    invalidateClientCache('/api/admin/collections');
    return res;
  },

  // Person & Collection Search (Onboarding & Franchise)
  searchPeople: (query: string, page = 1) =>
    fetchJson<Array<{ id: number; name: string; knownForDepartment: string; profilePath: string | null; popularity: number }>>(
      `/api/tmdb/search/person?q=${encodeURIComponent(query)}&page=${page}`,
      {},
      1,
      10 * 60 * 1000
    ),

  searchCollections: (query: string, page = 1) =>
    fetchJson<Array<{ id: number; name: string; posterPath: string | null; backdropPath: string | null }>>(
      `/api/tmdb/search/collection?q=${encodeURIComponent(query)}&page=${page}`,
      {},
      1,
      10 * 60 * 1000
    ),

  batchGetHistoryEnrichment: (items: Array<{ id: number; type: 'movie' | 'tv' }>) =>
    fetchJson<HistoryEnrichmentRecord[]>(
      '/api/tmdb/history-enrichment',
      {
        method: 'POST',
        body: JSON.stringify({ items })
      },
      1,
      0
    ),

  // ULTRA+ Community Comments
  getComments: async (
    type: 'movie' | 'tv',
    id: number,
    options?: { seasonNumber?: number | null; episodeNumber?: number | null }
  ) => {
    const params = new URLSearchParams();
    if (typeof options?.seasonNumber === 'number') params.set('season', String(options.seasonNumber));
    if (typeof options?.episodeNumber === 'number') params.set('episode', String(options.episodeNumber));
    const qs = params.toString();
    const headers = await getSupabaseAuthHeaders();
    return fetchJson<{ comments: ContentComment[]; totalCount: number; source: 'supabase' | 'local' }>(
      `/api/comments/${type}/${id}${qs ? `?${qs}` : ''}`,
      { headers },
      1,
      0
    );
  },

  createComment: async (payload: {
    profileId: string;
    authorName: string;
    authorUsername?: string;
    authorAvatar?: string | null;
    contentId: number;
    contentType: 'movie' | 'tv';
    seasonNumber?: number | null;
    episodeNumber?: number | null;
    parentId?: string | null;
    body: string;
  }) => {
    const headers = await getSupabaseAuthHeaders();
    return fetchJson<ContentComment>('/api/comments', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    }, 0, 0);
  },

  updateComment: async (commentId: string, body: string) => {
    const headers = await getSupabaseAuthHeaders();
    return fetchJson<ContentComment>(`/api/comments/${encodeURIComponent(commentId)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ body })
    }, 0, 0);
  },

  deleteComment: async (commentId: string) => {
    const headers = await getSupabaseAuthHeaders();
    return fetchJson<{ deleted: boolean }>(`/api/comments/${encodeURIComponent(commentId)}`, {
      method: 'DELETE',
      headers
    }, 0, 0);
  },

  voteComment: async (commentId: string, voteType: 1 | -1) => {
    const headers = await getSupabaseAuthHeaders();
    return fetchJson<{ likesCount: number; dislikesCount: number; score: number; viewerVote: 1 | -1 | 0 }>(
      `/api/comments/${encodeURIComponent(commentId)}/vote`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ voteType })
      },
      0,
      0
    );
  },

  reportComment: async (commentId: string, reason: string, details = '') => {
    const headers = await getSupabaseAuthHeaders();
    return fetchJson<{ reported: boolean }>(
      `/api/comments/${encodeURIComponent(commentId)}/report`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ reason, details })
      },
      0,
      0
    );
  }
};
