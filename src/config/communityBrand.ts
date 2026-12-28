// Configurable Community branding & endpoint adapter.
// Defaults preserve full backward compatibility when embedded inside ULTRA+ (/social, /api/social).
// Override via VITE_COMMUNITY_* environment variables when deployed standalone.

export interface CommunityBrandConfig {
  name: string;
  shortName: string;
  tagline: string;
  routeBase: string;
  apiBaseUrl: string;
  streamingAppUrl: string;
  supportLabel: string;
}

function readEnv(key: string): string {
  try {
    const meta = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
    const val = meta?.[key];
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

function normalizeBasePath(raw: string, fallback: string): string {
  const value = (raw || fallback).trim();
  if (!value) return fallback;
  if (/^https?:\/\//i.test(value)) {
    return value.replace(/\/+$/, '');
  }
  const withSlash = value.startsWith('/') ? value : `/${value}`;
  const stripped = withSlash.replace(/\/+$/, '');
  return stripped || '/';
}

function readRuntimeField(key: 'apiBaseUrl' | 'routeBase'): string {
  try {
    const win = typeof window !== 'undefined' ? (window as unknown as { __COMMUNITY_CONFIG__?: Record<string, unknown> }) : null;
    const val = win?.__COMMUNITY_CONFIG__?.[key];
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

export function resolveCommunityBrand(overrides?: Partial<Record<string, string>>): CommunityBrandConfig {
  const get = (k: string) => (overrides && typeof overrides[k] === 'string' ? overrides[k]!.trim() : readEnv(k));
  const useRuntime = !overrides;
  const streamingRaw = get('VITE_STREAMING_APP_URL');
  const streamingAppUrl = /^https?:\/\//i.test(streamingRaw) ? streamingRaw.replace(/\/+$/, '') : '';
  const routeRaw = get('VITE_COMMUNITY_ROUTE_BASE') || (useRuntime ? readRuntimeField('routeBase') : '');
  const apiRaw = get('VITE_COMMUNITY_API_URL') || (useRuntime ? readRuntimeField('apiBaseUrl') : '');

  return {
    name: get('VITE_COMMUNITY_NAME') || (routeRaw === '/community' ? 'Community' : 'ULTRA+ Social'),
    shortName: get('VITE_COMMUNITY_SHORT_NAME') || 'Community',
    tagline: get('VITE_COMMUNITY_TAGLINE') || 'Connect around movies, TV, and anime',
    routeBase: normalizeBasePath(routeRaw, '/social'),
    apiBaseUrl: normalizeBasePath(apiRaw, '/api/social'),
    streamingAppUrl,
    supportLabel: get('VITE_COMMUNITY_SUPPORT_LABEL') || 'the community team'
  };
}

export const COMMUNITY_BRAND: CommunityBrandConfig = resolveCommunityBrand();

/**
 * Resolves a shareable URL for a post without hardcoding hash routing.
 */
export function getCommunityPostShareUrl(postId: string, origin = typeof window !== 'undefined' ? window.location.origin : '', brand = COMMUNITY_BRAND): string {
  const safeId = encodeURIComponent(postId);
  const base = brand.routeBase === '/' ? '' : brand.routeBase;
  return `${origin.replace(/\/+$/, '')}/#${base}/post/${safeId}`;
}

/**
 * Resolves a movie/TV/anime reference destination.
 * Returns null if standalone mode is active with no configured streaming origin.
 */
export function getContentRefDestination(
  mediaType: 'movie' | 'tv' | 'anime',
  tmdbId: number,
  brand = COMMUNITY_BRAND
): { href: string; external: boolean } | null {
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return null;
  const path = mediaType === 'tv' ? `/tv/${tmdbId}` : `/movie/${tmdbId}`;
  if (brand.streamingAppUrl) {
    return { href: `${brand.streamingAppUrl}${path}`, external: true };
  }
  if (brand.routeBase === '/social') {
    return { href: path, external: false };
  }
  return null;
}

/**
 * Deduplicates feed items by ID when merging paginated cursor responses.
 */
export function mergeUniqueById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const seen = new Set(existing.map((item) => item.id));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}
