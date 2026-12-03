import { auth } from '../../lib/firebase';
import { supabase } from '../../lib/supabase';
import {
  LabAdminUser,
  LabAnalyticsSummary,
  LabAuditLogEntry,
  LabMovieItem,
  LabProviderId,
  VerificationRecord,
  VerificationStatus
} from '../types';

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
  };
}

export class LabApiError extends Error {
  public code: string;
  public status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function getAuthToken(forceRefresh = false): Promise<string> {
  // 1. Prefer active Supabase session (used by ULTRA+ Google OAuth)
  try {
    if (forceRefresh) {
      const { data: refreshed } = await supabase.auth.refreshSession();
      if (refreshed.session?.access_token) {
        return refreshed.session.access_token;
      }
    }
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) {
      return data.session.access_token;
    }
  } catch {
    // Fall through to Firebase check
  }

  // 2. Fallback to Firebase Auth ID token if signed in via Firebase
  const user = auth.currentUser;
  if (user) {
    return user.getIdToken(forceRefresh);
  }

  throw new LabApiError(401, 'UNAUTHENTICATED', 'Please sign in with an authorized admin account.');
}

async function labFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAuthToken(false);
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response = await fetch(`/api/lab${path}`, { ...init, headers });

  // Retry once with refreshed token if expired
  if (response.status === 401) {
    try {
      const freshToken = await getAuthToken(true);
      headers.set('Authorization', `Bearer ${freshToken}`);
      response = await fetch(`/api/lab${path}`, { ...init, headers });
    } catch {
      // Keep original 401 response
    }
  }

  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    const code = json?.error?.code || 'REQUEST_FAILED';
    const message = json?.error?.message || `Request failed with status ${response.status}`;
    throw new LabApiError(response.status, code, message);
  }

  return json.data as T;
}

export async function verifyAdminSession(): Promise<{ authorized: boolean; admin: LabAdminUser }> {
  return labFetch('/auth/session');
}

export async function recordAdminLoginAudit(): Promise<void> {
  await labFetch('/auth/login-audit', { method: 'POST' });
}

export async function logoutAdminSession(): Promise<void> {
  await labFetch('/auth/logout', { method: 'POST' });
}

export async function fetchLabMovieGenres(): Promise<{
  genres: { id: number; name: string }[];
  tmdbConfigured: boolean;
}> {
  return labFetch('/tmdb/genres');
}

export async function discoverLabMovies(params: {
  feed: 'trending' | 'popular' | 'top_rated' | 'now_playing' | 'upcoming';
  genreId?: number;
  query?: string;
  page?: number;
}): Promise<{
  items: LabMovieItem[];
  page: number;
  totalPages: number;
  tmdbConfigured: boolean;
}> {
  const sp = new URLSearchParams();
  sp.set('feed', params.feed);
  if (params.genreId) sp.set('genreId', String(params.genreId));
  if (params.query?.trim()) sp.set('query', params.query.trim());
  sp.set('page', String(params.page || 1));
  return labFetch(`/tmdb/movies?${sp.toString()}`);
}

export async function fetchLabVerifications(params: {
  search?: string;
  status?: VerificationStatus | 'all';
  provider?: LabProviderId | 'all';
  resolution?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
} = {}): Promise<{
  items: VerificationRecord[];
  allRecords: VerificationRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  analytics: LabAnalyticsSummary;
}> {
  const sp = new URLSearchParams();
  if (params.search?.trim()) sp.set('search', params.search.trim());
  if (params.status && params.status !== 'all') sp.set('status', params.status);
  if (params.provider && params.provider !== 'all') sp.set('provider', params.provider);
  if (params.resolution && params.resolution !== 'all') sp.set('resolution', params.resolution);
  if (params.sortBy) sp.set('sortBy', params.sortBy);
  if (params.sortDir) sp.set('sortDir', params.sortDir);
  if (params.page) sp.set('page', String(params.page));
  if (params.pageSize) sp.set('pageSize', String(params.pageSize));

  const qs = sp.toString();
  return labFetch(`/verifications${qs ? `?${qs}` : ''}`);
}

export async function upsertLabVerification(input: {
  tmdbId: number;
  title: string;
  releaseYear?: number | null;
  posterPath?: string | null;
  rating?: number;
  genres?: string[];
  provider: LabProviderId;
  serverUsed: string;
  observedResolution: string;
  status: VerificationStatus;
  notes: string;
  testedAt?: string;
}): Promise<{
  record: VerificationRecord;
  created: boolean;
  analytics: LabAnalyticsSummary;
}> {
  return labFetch(`/verifications/${input.provider}/${Math.trunc(input.tmdbId)}`, {
    method: 'PUT',
    body: JSON.stringify(input)
  });
}

export async function syncLabVerificationsFromFirestore(records: VerificationRecord[]): Promise<{
  mergedCount: number;
  allRecords: VerificationRecord[];
  analytics: LabAnalyticsSummary;
}> {
  return labFetch('/verifications/sync', {
    method: 'POST',
    body: JSON.stringify({ records })
  });
}

export async function deleteLabVerification(provider: LabProviderId, tmdbId: number): Promise<{
  deletedId: string;
  analytics: LabAnalyticsSummary;
}> {
  return labFetch(`/verifications/${provider}/${Math.trunc(tmdbId)}`, {
    method: 'DELETE'
  });
}

export async function fetchLabAuditLogs(limit = 100): Promise<{ logs: LabAuditLogEntry[] }> {
  return labFetch(`/audit-logs?limit=${limit}`);
}

export async function downloadLabExport(
  format: 'json' | 'csv',
  filters: {
    search?: string;
    status?: VerificationStatus | 'all';
    provider?: LabProviderId | 'all';
    resolution?: string;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
  } = {}
): Promise<void> {
  const token = await getAuthToken(false);
  const sp = new URLSearchParams();
  sp.set('format', format);
  if (filters.search?.trim()) sp.set('search', filters.search.trim());
  if (filters.status && filters.status !== 'all') sp.set('status', filters.status);
  if (filters.provider && filters.provider !== 'all') sp.set('provider', filters.provider);
  if (filters.resolution && filters.resolution !== 'all') sp.set('resolution', filters.resolution);
  if (filters.sortBy) sp.set('sortBy', filters.sortBy);
  if (filters.sortDir) sp.set('sortDir', filters.sortDir);

  const response = await fetch(`/api/lab/export?${sp.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    throw new LabApiError(response.status, 'EXPORT_FAILED', 'Failed to export verification records.');
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const filenameMatch = disposition.match(/filename="([^"]+)"/i);
  const filename = filenameMatch?.[1] || `ultra-4k-discovery-lab.${format}`;

  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(blobUrl);
}
