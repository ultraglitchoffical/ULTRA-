// Shared Media URL & Route Path Resolvers
// Eliminates double-prefixed TMDB image URLs and broken /watch?id= or /title/ routes.

export function resolveTmdbImageUrl(
  path?: string | null,
  size: 'w92' | 'w185' | 'w342' | 'w500' | 'w780' | 'w1280' | 'original' = 'w780'
): string {
  if (!path || typeof path !== 'string') return '';
  const trimmed = path.trim();
  if (!trimmed) return '';

  // Fix accidentally double-prefixed TMDB URLs if any persisted data contains them
  const doublePrefixMatch = trimmed.match(/https:\/\/image\.tmdb\.org\/t\/p\/[^/]+(https:\/\/image\.tmdb\.org\/t\/p\/.+)/);
  if (doublePrefixMatch?.[1]) {
    return doublePrefixMatch[1];
  }

  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `https://image.tmdb.org/t/p/${size}${normalizedPath}`;
}

export function getContentDetailPath(item: { id: number; tmdbId?: number; malId?: number; type?: 'movie' | 'tv' | string }): string {
  if (item.malId) {
    return `/anime/${item.malId}`;
  }
  const targetId = item.tmdbId || item.id;
  const mediaType = item.type === 'tv' ? 'tv' : 'movie';
  return `/${mediaType}/${targetId}`;
}

export function getWatchPath(item: {
  id: number;
  tmdbId?: number;
  type?: 'movie' | 'tv' | string;
  seasonNumber?: number;
  episodeNumber?: number;
}): string {
  const targetId = item.tmdbId || item.id;
  const mediaType = item.type === 'tv' ? 'tv' : 'movie';
  if (mediaType === 'tv') {
    const season = item.seasonNumber && item.seasonNumber > 0 ? item.seasonNumber : 1;
    const episode = item.episodeNumber && item.episodeNumber > 0 ? item.episodeNumber : 1;
    return `/watch/tv/${targetId}/${season}/${episode}`;
  }
  return `/watch/movie/${targetId}`;
}
