import { PlaybackRequest, PlaybackValidationResult } from './playbackTypes';
export type { PlaybackRequest, PlaybackValidationResult };

export type VidFastProtectionMode = 'standard' | 'protected' | 'compatibility';

export interface VidFastConfig {
  protectionMode: VidFastProtectionMode;
  allowSandboxFallback: boolean;
}

export const VIDFAST_SANDBOX_POLICY =
  'allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-presentation allow-orientation-lock allow-storage-access-by-user-activation';

export const vidFastConfig: VidFastConfig = {
  protectionMode: 'standard',
  allowSandboxFallback: true
};

export function isValidVidFastImdbId(id?: string | number | null): boolean {
  if (id === undefined || id === null) return false;
  return /^tt\d+$/i.test(String(id).trim());
}

function isValidPositiveInt(id?: string | number | null): boolean {
  if (id === undefined || id === null || id === '') return false;
  const parsed = Number(id);
  return Number.isInteger(parsed) && parsed > 0;
}

function resolveVidFastIdentifier(
  tmdbId: number | string,
  imdbId?: string | number,
  preferImdb = false
): string {
  const rawPrimary = tmdbId !== undefined && tmdbId !== null ? String(tmdbId).trim() : '';

  if (preferImdb && isValidVidFastImdbId(imdbId)) {
    return String(imdbId).trim().toLowerCase();
  }
  if (isValidVidFastImdbId(rawPrimary)) {
    return rawPrimary.toLowerCase();
  }
  if (isValidPositiveInt(rawPrimary)) {
    return String(Number(rawPrimary));
  }
  if (isValidVidFastImdbId(imdbId)) {
    return String(imdbId).trim().toLowerCase();
  }
  throw new Error('Valid TMDB ID or IMDb ID (tt...) is required for VidFast.');
}

/**
 * VidFast Movie URL Generator
 * - TMDB: https://player.vidfast.vc/movie/{tmdbId}
 * - IMDb: https://player.vidfast.vc/movie/tt{digits}
 */
export function getVidFastMovieUrl(
  tmdbId: number | string,
  imdbId?: string | number,
  preferImdb = false
): string {
  const resolvedId = resolveVidFastIdentifier(tmdbId, imdbId, preferImdb);
  return `https://player.vidfast.vc/movie/${encodeURIComponent(resolvedId)}`;
}

/**
 * VidFast TV URL Generator
 * - TMDB: https://player.vidfast.vc/tv/{tmdbId}/{season}/{episode}
 * - IMDb: https://player.vidfast.vc/tv/tt{digits}/{season}/{episode}
 */
export function getVidFastTVUrl(
  tmdbId: number | string,
  season: number | string,
  episode: number | string,
  imdbId?: string | number,
  preferImdb = false
): string {
  if (season == null || episode == null) {
    throw new Error('Missing TV playback information');
  }
  const parsedSeason = Number(season);
  const parsedEpisode = Number(episode);
  if (!Number.isInteger(parsedSeason) || parsedSeason < 0) {
    throw new Error('Valid season number is required for VidFast TV playback.');
  }
  if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0) {
    throw new Error('Valid episode number is required for VidFast TV playback.');
  }
  const resolvedId = resolveVidFastIdentifier(tmdbId, imdbId, preferImdb);
  return `https://player.vidfast.vc/tv/${encodeURIComponent(resolvedId)}/${parsedSeason}/${parsedEpisode}`;
}

export const vidFastProvider = {
  getProviderName: () => 'VidFast',
  getBaseUrl: () => 'https://player.vidfast.vc',
  getConfig: (): VidFastConfig => vidFastConfig,
  setProtectionMode: (mode: VidFastProtectionMode) => {
    vidFastConfig.protectionMode = mode;
  },
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    const hasValidTmdb = isValidPositiveInt(req.tmdbId);
    const hasValidPrimaryImdb = isValidVidFastImdbId(req.tmdbId);
    const hasValidImdb = isValidVidFastImdbId(req.imdbId);
    if (!hasValidTmdb && !hasValidPrimaryImdb && !hasValidImdb) {
      return { valid: false, error: 'Valid TMDB ID or IMDb ID (tt...) required for VidFast.' };
    }
    if (req.type === 'tv') {
      const parsedSeason = Number(req.seasonNumber);
      const parsedEpisode = Number(req.episodeNumber);
      if (!Number.isInteger(parsedSeason) || parsedSeason < 0 || !Number.isInteger(parsedEpisode) || parsedEpisode <= 0) {
        return { valid: false, error: 'Valid season and episode number are required for TV playback on VidFast.' };
      }
    }
    return { valid: true };
  },
  getMovieUrl: (tmdbId: number | string, imdbId?: string | number, preferImdb = false): string => {
    return getVidFastMovieUrl(tmdbId, imdbId, preferImdb);
  },
  getEpisodeUrl: (
    tmdbId: number | string,
    season: number | string,
    episode: number | string,
    imdbId?: string | number,
    preferImdb = false
  ): string => {
    return getVidFastTVUrl(tmdbId, season, episode, imdbId, preferImdb);
  },
  getPlaybackUrl: function(req: PlaybackRequest): string {
    if (req.type === 'movie') {
      return this.getMovieUrl(req.tmdbId, req.imdbId);
    } else {
      return this.getEpisodeUrl(req.tmdbId, req.seasonNumber!, req.episodeNumber!, req.imdbId);
    }
  }
};
