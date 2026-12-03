import { supabase } from '../lib/supabase';
import { auth } from '../lib/firebase';
import { qualityClassificationService } from './playback/qualityClassificationService';
import {
  AiRestorationSearchResponse,
  Community4kCatalogSections,
  Community4kCatalogStats,
  Community4kConfidenceCategory,
  Community4kFeed,
  Community4kFlag,
  Community4kGenre,
  Community4kModerationOverview,
  Community4kMovieDetailResponse,
  Community4kMovieItem,
  Community4kMovieSummary,
  Community4kProvider,
  Community4kReport,
  Community4kReportStatus,
  Community4kSuspension,
  WatchTestNextResponse,
  WatchTestPoolItem,
  WatchTestPoolResponse,
  WatchTestSeenEntry,
  WatchTestSeenReason
} from '../types/community4k';

const GUEST_SEEN_STORAGE_KEY = 'ultra_watch_test_seen_v1';

export function getLocalWatchTestSeenIds(): number[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(GUEST_SEEN_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((n) => Number.isInteger(n) && n > 0)
      : [];
  } catch {
    return [];
  }
}

export function addLocalWatchTestSeenId(tmdbId: number): number[] {
  if (typeof window === 'undefined' || !Number.isInteger(tmdbId) || tmdbId <= 0) {
    return [];
  }
  const current = getLocalWatchTestSeenIds();
  if (!current.includes(tmdbId)) {
    const updated = [tmdbId, ...current].slice(0, 10000);
    try {
      localStorage.setItem(GUEST_SEEN_STORAGE_KEY, JSON.stringify(updated));
    } catch {}
    return updated;
  }
  return current;
}

async function getBearerToken(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.access_token) {
      return data.session.access_token;
    }
  } catch {
    // Fallback to Firebase if active
  }

  try {
    if (auth.currentUser) {
      return await auth.currentUser.getIdToken();
    }
  } catch {
    // No active Firebase user
  }

  return null;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  requireAuth = false
): Promise<T> {
  const token = await getBearerToken();
  if (requireAuth && !token) {
    throw new Error('Please sign in to submit or manage community 4K reports.');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(options.headers as Record<string, string> | undefined)
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`/api/community-4k${path}`, {
    ...options,
    headers
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    const message = payload?.error?.message || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return payload.data as T;
}

export const community4kService = {
  async getGenres(): Promise<{ genres: Community4kGenre[]; tmdbConfigured: boolean }> {
    return requestJson('/genres');
  },

  async discoverMovies(params: {
    feed: Community4kFeed;
    query?: string;
    genreId?: number;
    year?: number;
    provider?: 'all' | Community4kProvider;
    status?: 'all' | Community4kConfidenceCategory;
    page?: number;
  }): Promise<{
    items: Community4kMovieItem[];
    page: number;
    totalPages: number;
    filteredPre2016Count?: number;
    tmdbConfigured: boolean;
  }> {
    const qs = new URLSearchParams();
    qs.set('feed', params.feed);
    if (params.query?.trim()) qs.set('query', params.query.trim());
    if (params.genreId) qs.set('genreId', String(params.genreId));
    if (params.year) qs.set('year', String(params.year));
    if (params.provider && params.provider !== 'all') qs.set('provider', params.provider);
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    if (params.page) qs.set('page', String(params.page));
    return requestJson(`/movies?${qs.toString()}`);
  },

  async getProviderPriority(tmdbId: number): Promise<{
    tmdbId: number;
    primaryProvider: Community4kProvider;
    cinesrcSupports4k: boolean;
    cinezoSupports4k: boolean;
    summary: Community4kMovieSummary;
  }> {
    return requestJson(`/provider-priority/${tmdbId}`);
  },

  async searchAi4kRestorations(query?: string): Promise<AiRestorationSearchResponse> {
    return requestJson('/ai-restoration-search', {
      method: 'POST',
      body: JSON.stringify({ query: query?.trim() || '' })
    });
  },

  async getCatalogSections(params?: {
    genreId?: number;
    year?: number;
    provider?: 'all' | Community4kProvider;
    status?: 'all' | Community4kConfidenceCategory;
    search?: string;
  }): Promise<{
    sections: Community4kCatalogSections;
    allSummaries: Community4kMovieSummary[];
    stats: Community4kCatalogStats;
  }> {
    const qs = new URLSearchParams();
    if (params?.genreId) qs.set('genreId', String(params.genreId));
    if (params?.year) qs.set('year', String(params.year));
    if (params?.provider && params.provider !== 'all') qs.set('provider', params.provider);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    const queryStr = qs.toString();
    return requestJson(`/catalog${queryStr ? `?${queryStr}` : ''}`);
  },

  async getMovieDetail(tmdbId: number): Promise<Community4kMovieDetailResponse> {
    return requestJson(`/movies/${tmdbId}`);
  },

  async submitReport(payload: {
    tmdbId: number;
    provider: Community4kProvider;
    title: string;
    releaseYear?: number | null;
    posterPath?: string | null;
    backdropPath?: string | null;
    tmdbRating?: number;
    genres?: Community4kGenre[];
    serverName?: string;
    observedResolution?: string;
    status: Community4kReportStatus;
    playbackVerified: boolean;
    notes?: string;
  }): Promise<{ report: Community4kReport; created: boolean; summary: Community4kMovieSummary }> {
    const result = await requestJson<{ report: Community4kReport; created: boolean; summary: Community4kMovieSummary }>(
      `/reports/${payload.provider}/${payload.tmdbId}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload)
      },
      true
    );
    if (result?.summary) {
      qualityClassificationService.applyCommunityReportChange(
        payload.tmdbId,
        Boolean(result.summary.cinesrcSupports4k),
        result.summary.cinezoPositive4kCount > 0,
        result.summary.title
      );
    }
    return result;
  },

  async deleteReport(
    provider: Community4kProvider,
    tmdbId: number
  ): Promise<{ deleted: boolean; summary: Community4kMovieSummary }> {
    const result = await requestJson<{ deleted: boolean; summary: Community4kMovieSummary }>(
      `/reports/${provider}/${tmdbId}`,
      { method: 'DELETE' },
      true
    );
    if (result?.summary) {
      qualityClassificationService.applyCommunityReportChange(
        tmdbId,
        Boolean(result.summary.cinesrcSupports4k),
        result.summary.cinezoPositive4kCount > 0,
        result.summary.title
      );
    }
    return result;
  },

  async flagReport(
    reportId: string,
    reason: string,
    details?: string
  ): Promise<{ flag: Community4kFlag; alreadyFlagged: boolean }> {
    return requestJson(
      `/reports/${encodeURIComponent(reportId)}/flag`,
      {
        method: 'POST',
        body: JSON.stringify({ reason, details })
      },
      true
    );
  },

  // Admin Moderation Endpoints
  async getModerationOverview(): Promise<Community4kModerationOverview> {
    return requestJson('/moderation/overview', {}, true);
  },

  async moderateReport(
    reportId: string,
    patch: {
      action: 'remove' | 'restore' | 'override';
      status?: Community4kReportStatus;
      observedResolution?: string;
      serverName?: string;
      notes?: string;
      playbackVerified?: boolean;
    }
  ): Promise<{ report: Community4kReport; summary: Community4kMovieSummary }> {
    return requestJson(
      `/moderation/reports/${encodeURIComponent(reportId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch)
      },
      true
    );
  },

  async resolveFlag(
    flagId: string,
    decision: 'resolved' | 'dismissed',
    removeTargetReport = false
  ): Promise<{ flag: Community4kFlag }> {
    return requestJson(
      `/moderation/flags/${encodeURIComponent(flagId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ decision, removeTargetReport })
      },
      true
    );
  },

  async suspendUser(
    userId: string,
    userEmail: string,
    reason: string
  ): Promise<{ suspension: Community4kSuspension }> {
    return requestJson(
      '/moderation/suspensions',
      {
        method: 'POST',
        body: JSON.stringify({ userId, userEmail, reason })
      },
      true
    );
  },

  async unsuspendUser(userId: string): Promise<{ unsuspended: boolean }> {
    return requestJson(
      `/moderation/suspensions/${encodeURIComponent(userId)}`,
      { method: 'DELETE' },
      true
    );
  },

  // Watch Test Queue (10,000-movie pool, seen exclusion, AI random picker)
  async getWatchTestMovie(tmdbId: number): Promise<{ movie: WatchTestPoolItem }> {
    return requestJson(`/watch-test/movie/${tmdbId}`);
  },

  async getWatchTestPool(params: {
    page?: number;
    query?: string;
    genreId?: number;
    year?: number;
    sortBy?: string;
    hideReported?: boolean;
    hideSeen?: boolean;
  }): Promise<WatchTestPoolResponse> {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.query?.trim()) qs.set('query', params.query.trim());
    if (params.genreId) qs.set('genreId', String(params.genreId));
    if (params.year) qs.set('year', String(params.year));
    if (params.sortBy) qs.set('sortBy', params.sortBy);
    if (params.hideReported) qs.set('hideReported', 'true');
    if (params.hideSeen) qs.set('hideSeen', 'true');
    return requestJson(`/watch-test/pool?${qs.toString()}`);
  },

  async getWatchTestSeen(): Promise<{
    entries: WatchTestSeenEntry[];
    seenCount: number;
    reportedCount: number;
  }> {
    return requestJson('/watch-test/seen');
  },

  async markWatchTestSeen(payload: {
    tmdbId: number;
    title: string;
    releaseYear?: number | null;
    posterPath?: string | null;
    reason?: WatchTestSeenReason;
  }): Promise<{ savedOnServer: boolean; seenCount?: number }> {
    addLocalWatchTestSeenId(payload.tmdbId);
    const token = await getBearerToken();
    if (!token) {
      return { savedOnServer: false };
    }
    const res = await requestJson<{ entry: WatchTestSeenEntry; seenCount: number }>(
      '/watch-test/seen',
      {
        method: 'POST',
        body: JSON.stringify(payload)
      },
      true
    );
    return { savedOnServer: true, seenCount: res.seenCount };
  },

  async pickNextWatchTestMovie(payload: {
    currentTmdbId?: number;
    clientExcludedIds?: number[];
    genreId?: number;
    year?: number;
    preferAi?: boolean;
  }): Promise<WatchTestNextResponse> {
    const mergedClientExcluded = Array.from(
      new Set([...(payload.clientExcludedIds || []), ...getLocalWatchTestSeenIds()])
    );
    return requestJson('/watch-test/next', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        clientExcludedIds: mergedClientExcluded
      })
    });
  }
};
