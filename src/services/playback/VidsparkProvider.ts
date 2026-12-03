import { PlaybackRequest, PlaybackValidationResult } from './VidCoreProvider';

/**
 * Vidspark (vidspark.to) Primary Playback Provider
 * 
 * Official Endpoint Patterns:
 * - Movies: https://vidspark.to/movie/{TMDB_ID}
 * - TV series: https://vidspark.to/tv/{TMDB_ID}/{SEASON}/{EPISODE}
 * 
 * Strict URL formatting requirements:
 * - Valid TMDB ID (positive integer)
 * - Season and episode as separate URL path segments (no literal words 'season' or 'episode')
 * - No unrelated query parameters
 */

export function getVidsparkMovieUrl(tmdbId: number | string): string {
  const parsedId = Number(tmdbId);
  if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
    throw new Error(`Invalid TMDB ID for Vidspark movie playback: "${tmdbId}". Expected a positive integer.`);
  }
  return `https://vidspark.to/movie/${parsedId}`;
}

export function getVidsparkTVUrl(
  tmdbId: number | string,
  season: number | string,
  episode: number | string
): string {
  const parsedId = Number(tmdbId);
  const parsedSeason = Number(season);
  const parsedEpisode = Number(episode);

  if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
    throw new Error(`Invalid TMDB ID for Vidspark TV playback: "${tmdbId}". Expected a positive integer.`);
  }
  if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
    throw new Error(`Invalid season number for Vidspark TV playback: "${season}". Expected a positive integer.`);
  }
  if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
    throw new Error(`Invalid episode number for Vidspark TV playback: "${episode}". Expected a positive integer.`);
  }

  return `https://vidspark.to/tv/${parsedId}/${parsedSeason}/${parsedEpisode}`;
}

export const vidsparkProvider = {
  id: 'vidspark',
  name: 'Vidspark',
  baseUrl: 'https://vidspark.to',
  priority: 1,
  enabled: true,
  isPrimary: true,
  getProviderName: () => 'Vidspark',
  getBaseUrl: () => 'https://vidspark.to',
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    const parsedId = Number(req.tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      return { valid: false, error: 'Valid TMDB ID required for Vidspark.' };
    }
    if (req.type === 'tv') {
      const parsedSeason = Number(req.seasonNumber);
      const parsedEpisode = Number(req.episodeNumber);
      if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
        return { valid: false, error: 'Valid season number required for Vidspark TV playback.' };
      }
      if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
        return { valid: false, error: 'Valid episode number required for Vidspark TV playback.' };
      }
    }
    return { valid: true };
  },
  getMovieUrl: (tmdbId: number | string): string => {
    return getVidsparkMovieUrl(tmdbId);
  },
  getEpisodeUrl: (tmdbId: number | string, season: number | string, episode: number | string): string => {
    return getVidsparkTVUrl(tmdbId, season, episode);
  },
  getPlaybackUrl: function(req: PlaybackRequest): string {
    if (req.type === 'movie') {
      return this.getMovieUrl(req.tmdbId);
    } else {
      return this.getEpisodeUrl(req.tmdbId, req.seasonNumber!, req.episodeNumber!);
    }
  }
};
