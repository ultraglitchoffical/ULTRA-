import { PlaybackRequest, PlaybackValidationResult } from './VidCoreProvider';
import { getVidsparkMovieUrl, getVidsparkTVUrl, vidsparkProvider } from './VidsparkProvider';

/**
 * StrigilProvider (Defunct / Migrated to Vidspark)
 * 
 * Strigil is no longer operational or available.
 * This adapter safely redirects any legacy references to the primary Vidspark provider
 * to avoid generating dead endpoints.
 */

export function getStrigilMovieUrl(tmdbId: number | string): string {
  console.warn('[Playback Migration] Strigil is retired. Redirecting request to Vidspark primary provider.');
  return getVidsparkMovieUrl(tmdbId);
}

export function getStrigilTVUrl(
  tmdbId: number | string,
  season: number | string,
  episode: number | string
): string {
  console.warn('[Playback Migration] Strigil is retired. Redirecting request to Vidspark primary provider.');
  return getVidsparkTVUrl(tmdbId, season, episode);
}

export const strigilProvider = {
  getProviderName: () => 'Vidspark (Migrated from Strigil)',
  getBaseUrl: () => 'https://vidspark.to',
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    return vidsparkProvider.validatePlaybackRequest(req);
  },
  getMovieUrl: (tmdbId: number | string): string => {
    return getVidsparkMovieUrl(tmdbId);
  },
  getEpisodeUrl: (tmdbId: number | string, season: number | string, episode: number | string): string => {
    return getVidsparkTVUrl(tmdbId, season, episode);
  },
  getPlaybackUrl: function(req: PlaybackRequest): string {
    return vidsparkProvider.getPlaybackUrl(req);
  }
};
