import { PlaybackRequest, PlaybackValidationResult } from './VidCoreProvider';

/**
 * Yapgrid Alternative Playback Provider
 * 
 * Official Endpoint Patterns:
 * - Movies: https://yapgrid.com/embed/movie/{TMDB_ID}?autoplay=1
 * - TV series: https://yapgrid.com/embed/tv/{TMDB_ID}/{SEASON}/{EPISODE}?autoplay=1
 * 
 * Security: Sandboxed iframe with popup/top-navigation restrictions.
 */
export function getYapgridMovieUrl(tmdbId: number | string, autoplay = true): string {
  const parsedId = Number(tmdbId);
  if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
    throw new Error(`Invalid TMDB ID for Yapgrid movie playback: "${tmdbId}". Expected a positive integer.`);
  }
  return `https://yapgrid.com/embed/movie/${parsedId}${autoplay ? '?autoplay=1' : ''}`;
}

export function getYapgridTVUrl(
  tmdbId: number | string,
  season: number | string,
  episode: number | string,
  autoplay = true
): string {
  const parsedId = Number(tmdbId);
  const parsedSeason = Number(season);
  const parsedEpisode = Number(episode);

  if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
    throw new Error(`Invalid TMDB ID for Yapgrid TV playback: "${tmdbId}". Expected a positive integer.`);
  }
  if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
    throw new Error(`Invalid season number for Yapgrid TV playback: "${season}". Expected a positive integer.`);
  }
  if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
    throw new Error(`Invalid episode number for Yapgrid TV playback: "${episode}". Expected a positive integer.`);
  }

  return `https://yapgrid.com/embed/tv/${parsedId}/${parsedSeason}/${parsedEpisode}${autoplay ? '?autoplay=1' : ''}`;
}

export const yapgridProvider = {
  id: 'yapgrid',
  name: 'Yapgrid',
  baseUrl: 'https://yapgrid.com',
  priority: 5,
  enabled: true,
  isPrimary: false,
  sandboxEnabled: true,
  getProviderName: () => 'Yapgrid',
  getBaseUrl: () => 'https://yapgrid.com',
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    const parsedId = Number(req.tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      return { valid: false, error: 'Valid TMDB ID required for Yapgrid.' };
    }
    if (req.type === 'tv') {
      const parsedSeason = Number(req.seasonNumber);
      const parsedEpisode = Number(req.episodeNumber);
      if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
        return { valid: false, error: 'Valid season number required for Yapgrid TV playback.' };
      }
      if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
        return { valid: false, error: 'Valid episode number required for Yapgrid TV playback.' };
      }
    }
    return { valid: true };
  },
  getMovieUrl: (tmdbId: number | string, autoplay = true): string => {
    return getYapgridMovieUrl(tmdbId, autoplay);
  },
  getEpisodeUrl: (
    tmdbId: number | string,
    season: number | string,
    episode: number | string,
    autoplay = true
  ): string => {
    return getYapgridTVUrl(tmdbId, season, episode, autoplay);
  },
  getPlaybackUrl: function(req: PlaybackRequest): string {
    const autoplay = req.autoplay !== false;
    if (req.type === 'movie') {
      return this.getMovieUrl(req.tmdbId, autoplay);
    } else {
      return this.getEpisodeUrl(req.tmdbId, req.seasonNumber!, req.episodeNumber!, autoplay);
    }
  }
};
