// ULTRA+ Client-Side API Service

import {
  ContentItem,
  MovieDetails,
  TVShowDetails,
  SeasonDetails,
  PersonDetails,
  CollectionDetails,
  Genre,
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
  ParentalOverrideTokenPayload
} from '../types/index';

import { autoDiagnostics } from './maintenance/autoDiagnostics';
import { auth } from '../lib/firebase';

// Client-side cache & in-flight request deduplication map
interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttlMs: number;
}
const apiCache = new Map<string, CacheEntry<any>>();
const inFlightRequests = new Map<string, Promise<any>>();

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

  // 1. Check fresh cache for GET requests
  if (isGet) {
    const cached = apiCache.get(url);
    if (cached && Date.now() - cached.timestamp < cached.ttlMs) {
      return cached.data as T;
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
          apiCache.set(url, { data: result, timestamp: Date.now(), ttlMs });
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
  getGenres: () => fetchJson<Genre[]>('/api/tmdb/genres'),

  getTrending: (mediaType: 'all' | 'movie' | 'tv' = 'all', timeWindow: 'day' | 'week' = 'day', page = 1) =>
    fetchJson<ContentItem[]>(`/api/tmdb/trending?mediaType=${mediaType}&timeWindow=${timeWindow}&page=${page}`),

  getPopular: (type: 'movie' | 'tv', page = 1) =>
    fetchJson<ContentItem[]>(`/api/tmdb/popular?type=${type}&page=${page}`),

  getTopRated: (type: 'movie' | 'tv', page = 1) =>
    fetchJson<ContentItem[]>(`/api/tmdb/top_rated?type=${type}&page=${page}`),

  getUpcomingMovies: (page = 1) =>
    fetchJson<ContentItem[]>(`/api/tmdb/upcoming?page=${page}`),

  getAiringTV: (page = 1) =>
    fetchJson<ContentItem[]>(`/api/tmdb/airing_tv?page=${page}`),

  searchMulti: (query: string, page = 1, signal?: AbortSignal) =>
    fetchJson<ContentItem[]>(`/api/tmdb/search?q=${encodeURIComponent(query)}&page=${page}`, { signal }),

  searchContent: (query: string, page = 1, signal?: AbortSignal) =>
    fetchJson<ContentItem[]>(`/api/tmdb/search?q=${encodeURIComponent(query)}&page=${page}`, { signal }),

  clearClientCache: invalidateClientCache,

  discover: (filters: Partial<FilterOptions>, page = 1) => {
    const params = new URLSearchParams();
    if (filters.mediaType) params.set('mediaType', filters.mediaType);
    if (filters.genreId) params.set('genreId', String(filters.genreId));
    if (filters.year) params.set('year', String(filters.year));
    if (filters.minRating) params.set('minRating', String(filters.minRating));
    if (filters.sortBy) params.set('sortBy', filters.sortBy);
    if (filters.randomize) params.set('randomize', 'true');
    if (filters.providerId) params.set('providerId', String(filters.providerId));
    params.set('page', String(page));
    return fetchJson<ContentItem[]>(`/api/tmdb/discover?${params.toString()}`);
  },

  getRecommendations: (type: 'movie' | 'tv', id: number, page = 1) =>
    fetchJson<ContentItem[]>(`/api/tmdb/recommendations?type=${type}&id=${id}&page=${page}`),

  getMovieDetails: (id: number, region = 'US') =>
    fetchJson<MovieDetails>(`/api/tmdb/movie/${id}?region=${encodeURIComponent(region)}`),

  getTVDetails: (id: number, region = 'US') =>
    fetchJson<TVShowDetails>(`/api/tmdb/tv/${id}?region=${encodeURIComponent(region)}`),

  getSeasonDetails: (tvId: number, season: number) =>
    fetchJson<SeasonDetails>(`/api/tmdb/tv/${tvId}/season/${season}`),

  getPersonDetails: (id: number) => fetchJson<PersonDetails>(`/api/tmdb/person/${id}`),

  getCollection: (id: number) => fetchJson<CollectionDetails>(`/api/tmdb/collection/${id}`),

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
    tmdbId: number;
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

  removeFromMyList: (contentId: number, profileId?: string) =>
    fetchJson<{ removed: boolean }>(`/api/user/mylist/${contentId}${profileId ? `?profileId=${profileId}` : ''}`, {
      method: 'DELETE'
    }),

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
    fetchJson<Array<{ id: string; author: string; avatarUrl: string | null; rating: number | null; content: string; createdAt: string; url: string }>>(`/api/tmdb/${type}/${id}/reviews`),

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

  deleteRating: (contentId: number, profileId?: string) =>
    fetchJson<{ deleted: boolean }>(`/api/user/ratings/${contentId}${profileId ? `?profileId=${profileId}` : ''}`, {
      method: 'DELETE'
    }),

  // Not Interested
  getNotInterested: (profileId?: string) =>
    fetchJson<NotInterestedItem[]>(`/api/user/not-interested${profileId ? `?profileId=${profileId}` : ''}`),

  addNotInterested: (item: NotInterestedItem, profileId?: string) =>
    fetchJson<NotInterestedItem>('/api/user/not-interested', {
      method: 'POST',
      body: JSON.stringify({ item, profileId })
    }),

  removeNotInterested: (contentId: number, profileId?: string) =>
    fetchJson<{ removed: boolean }>(`/api/user/not-interested/${contentId}${profileId ? `?profileId=${profileId}` : ''}`, {
      method: 'DELETE'
    }),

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
    }>('/api/indexnow/key')
};

