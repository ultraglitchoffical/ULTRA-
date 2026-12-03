import { PlaybackRequest, PlaybackValidationResult } from './VidCoreProvider';

/**
 * VidZen Primary Playback Provider
 * 
 * Official Endpoint Patterns:
 * - Movies: https://vidzen.fun/movie/{TMDB_ID}?autoPlay=true
 * - TV series: https://vidzen.fun/tv/{TMDB_ID}/{SEASON}/{EPISODE}?autoPlay=true
 * 
 * Security: Sandboxed iframe with popup/top-navigation restrictions.
 */
export function getVidZenMovieUrl(tmdbId: number | string, autoPlay = true): string {
  const parsedId = Number(tmdbId);
  if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
    throw new Error(`Invalid TMDB ID for VidZen movie playback: "${tmdbId}". Expected a positive integer.`);
  }
  return `https://vidzen.fun/movie/${parsedId}${autoPlay ? '?autoPlay=true' : ''}`;
}

export function getVidZenTVUrl(
  tmdbId: number | string,
  season: number | string,
  episode: number | string,
  autoPlay = true
): string {
  const parsedId = Number(tmdbId);
  const parsedSeason = Number(season);
  const parsedEpisode = Number(episode);

  if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
    throw new Error(`Invalid TMDB ID for VidZen TV playback: "${tmdbId}". Expected a positive integer.`);
  }
  if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
    throw new Error(`Invalid season number for VidZen TV playback: "${season}". Expected a positive integer.`);
  }
  if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
    throw new Error(`Invalid episode number for VidZen TV playback: "${episode}". Expected a positive integer.`);
  }

  return `https://vidzen.fun/tv/${parsedId}/${parsedSeason}/${parsedEpisode}${autoPlay ? '?autoPlay=true' : ''}`;
}

export const vidZenProvider = {
  id: 'vidzen',
  name: 'VidZen',
  baseUrl: 'https://vidzen.fun',
  priority: 1,
  enabled: true,
  isPrimary: true,
  sandboxEnabled: true,
  getProviderName: () => 'VidZen',
  getBaseUrl: () => 'https://vidzen.fun',
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    const parsedId = Number(req.tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      return { valid: false, error: 'Valid TMDB ID required for VidZen.' };
    }
    if (req.type === 'tv') {
      const parsedSeason = Number(req.seasonNumber);
      const parsedEpisode = Number(req.episodeNumber);
      if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
        return { valid: false, error: 'Valid season number required for VidZen TV playback.' };
      }
      if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
        return { valid: false, error: 'Valid episode number required for VidZen TV playback.' };
      }
    }
    return { valid: true };
  },
  getMovieUrl: (tmdbId: number | string, autoPlay = true): string => {
    return getVidZenMovieUrl(tmdbId, autoPlay);
  },
  getEpisodeUrl: (
    tmdbId: number | string,
    season: number | string,
    episode: number | string,
    autoPlay = true
  ): string => {
    return getVidZenTVUrl(tmdbId, season, episode, autoPlay);
  },
  getPlaybackUrl: function(req: PlaybackRequest): string {
    const autoPlay = req.autoplay !== false;
    if (req.type === 'movie') {
      return this.getMovieUrl(req.tmdbId, autoPlay);
    } else {
      return this.getEpisodeUrl(req.tmdbId, req.seasonNumber!, req.episodeNumber!, autoPlay);
    }
  }
};
