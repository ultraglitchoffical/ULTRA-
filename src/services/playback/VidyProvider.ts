// ULTRA+ Vidy.st Streaming Provider
// Documented embed routes & parameters ONLY.
// Base origin: https://vidy.st (redirects 307/308 to https://www.vidy.st).
// Iframe MUST be UNSANDBOXED with allow="encrypted-media; autoplay *; fullscreen *".

import { PlaybackRequest, PlaybackValidationResult } from './playbackTypes';

export const VIDY_BASE_URL = 'https://vidy.st';
export const VIDY_DEFAULT_ACCENT_COLOR = 'FFFFFF';
export const VIDY_PERMISSIONS_POLICY = 'encrypted-media; autoplay *; fullscreen *';
export const VIDY_ALLOWED_HOSTS = ['vidy.st', 'www.vidy.st'] as const;

export interface VidyCommonOptions {
  /** 6-digit hex accent color WITHOUT '#' (e.g., 'FFFFFF') */
  color?: string;
  /** Resume position in integer seconds (>= 5) */
  progress?: number;
  /** Documented autoplay query parameter ('true' / 'false') */
  autoplay?: boolean;
}

export interface VidyEpisodeOptions extends VidyCommonOptions {
  /** Show Next Episode button on TV/Anime routes */
  nextEpisode?: boolean;
  /** Show Episode Selector drawer on TV/Anime routes */
  episodeSelector?: boolean;
  /** Autoplay next episode when current finishes on TV/Anime routes */
  autoplayNextEpisode?: boolean;
  /** Omit TV-only query params for single-feature anime films */
  isMovie?: boolean;
}

export function normalizeVidyColor(rawColor?: string): string {
  if (!rawColor || typeof rawColor !== 'string') {
    return VIDY_DEFAULT_ACCENT_COLOR;
  }
  const clean = rawColor.trim().replace(/^#/, '').toUpperCase();
  return /^[0-9A-F]{6}$/.test(clean) ? clean : VIDY_DEFAULT_ACCENT_COLOR;
}

function appendCommonVidyParams(params: URLSearchParams, options?: VidyCommonOptions): void {
  const color = normalizeVidyColor(options?.color);
  params.set('color', color);

  if (
    typeof options?.progress === 'number' &&
    Number.isFinite(options.progress) &&
    Math.floor(options.progress) >= 5
  ) {
    params.set('progress', String(Math.floor(options.progress)));
  }

  if (typeof options?.autoplay === 'boolean') {
    params.set('autoplay', options.autoplay ? 'true' : 'false');
  }
}

function appendSeriesVidyParams(params: URLSearchParams, options?: VidyEpisodeOptions): void {
  appendCommonVidyParams(params, options);

  params.set('nextEpisode', options?.nextEpisode === false ? 'false' : 'true');
  params.set('episodeSelector', options?.episodeSelector === false ? 'false' : 'true');

  if (typeof options?.autoplayNextEpisode === 'boolean') {
    params.set('autoplayNextEpisode', options.autoplayNextEpisode ? 'true' : 'false');
  }
}

/**
 * Generates official Vidy Movie URL using TMDB ID:
 * https://vidy.st/movie/{tmdbId}
 * Only movie-supported params (color, progress, autoplay) are included.
 */
export function getVidyMovieUrl(tmdbId: number | string, options?: VidyCommonOptions): string {
  const numericId = Number(tmdbId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error(`Invalid TMDB ID for Vidy movie: "${tmdbId}"`);
  }

  const params = new URLSearchParams();
  appendCommonVidyParams(params, options);
  const qs = params.toString();
  return `${VIDY_BASE_URL}/movie/${encodeURIComponent(String(numericId))}${qs ? `?${qs}` : ''}`;
}

/**
 * Generates official Vidy TV Series URL using TMDB ID, season, and episode:
 * https://vidy.st/tv/{tmdbId}/{season}/{episode}
 */
export function getVidyTVUrl(
  tmdbId: number | string,
  season: number | string,
  episode: number | string,
  options?: VidyEpisodeOptions
): string {
  const numericId = Number(tmdbId);
  const numericSeason = Number(season);
  const numericEpisode = Number(episode);

  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error(`Invalid TMDB ID for Vidy TV: "${tmdbId}"`);
  }
  if (!Number.isInteger(numericSeason) || numericSeason < 0) {
    throw new Error(`Invalid season number for Vidy TV: "${season}"`);
  }
  if (!Number.isInteger(numericEpisode) || numericEpisode <= 0) {
    throw new Error(`Invalid episode number for Vidy TV: "${episode}"`);
  }

  const params = new URLSearchParams();
  appendSeriesVidyParams(params, options);
  const qs = params.toString();
  return `${VIDY_BASE_URL}/tv/${encodeURIComponent(String(numericId))}/${encodeURIComponent(
    String(numericSeason)
  )}/${encodeURIComponent(String(numericEpisode))}${qs ? `?${qs}` : ''}`;
}

/**
 * Generates official Vidy Anime URL strictly using verified AniList ID & episode:
 * https://vidy.st/anime/{anilistId}/{episode}
 * NEVER passes TMDB IDs.
 */
export function getVidyAnimeUrl(
  anilistId: number | string,
  episode: number | string = 1,
  options?: VidyEpisodeOptions
): string {
  const numericAnilistId = Number(anilistId);
  const numericEpisode = Number(episode);

  if (!Number.isInteger(numericAnilistId) || numericAnilistId <= 0) {
    throw new Error(`Valid verified AniList ID required for Vidy anime route (received "${anilistId}").`);
  }
  if (!Number.isInteger(numericEpisode) || numericEpisode <= 0) {
    throw new Error(`Invalid episode number for Vidy anime route: "${episode}"`);
  }

  const params = new URLSearchParams();
  if (options?.isMovie) {
    appendCommonVidyParams(params, options);
  } else {
    appendSeriesVidyParams(params, options);
  }
  const qs = params.toString();
  return `${VIDY_BASE_URL}/anime/${encodeURIComponent(String(numericAnilistId))}/${encodeURIComponent(
    String(numericEpisode)
  )}${qs ? `?${qs}` : ''}`;
}

export const vidyProvider = {
  getProviderName: () => 'Vidy',
  getBaseUrl: () => VIDY_BASE_URL,
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    const parsedId = Number(req.tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      return { valid: false, error: 'Valid TMDB ID required for Vidy.' };
    }
    if (req.type === 'tv') {
      if (req.seasonNumber == null || req.episodeNumber == null) {
        return { valid: false, error: 'Season and episode numbers are required for Vidy TV playback.' };
      }
    }
    return { valid: true };
  },
  getMovieUrl: getVidyMovieUrl,
  getEpisodeUrl: getVidyTVUrl,
  getAnimeUrl: getVidyAnimeUrl
};
