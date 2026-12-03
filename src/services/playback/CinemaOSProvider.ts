import { PlaybackRequest, PlaybackValidationResult } from './VidCoreProvider';

/**
 * CinemaOS Movie URL Generator
 * https://cinemaos.tech/player/{tmdb_id}
 */
export function getCinemaOSMovieUrl(tmdbId: number | string): string {
  if (!tmdbId) {
    throw new Error('Missing TMDB ID');
  }
  const cleanId = String(tmdbId).trim();
  return `https://cinemaos.tech/player/${encodeURIComponent(cleanId)}`;
}

/**
 * CinemaOS TV URL Generator
 * https://cinemaos.tech/player/{tmdb_id}/{season}/{episode}
 */
export function getCinemaOSTVUrl(
  tmdbId: number | string,
  season: number | string,
  episode: number | string
): string {
  if (!tmdbId || season == null || episode == null) {
    throw new Error('Missing TV playback information');
  }
  const cleanId = String(tmdbId).trim();
  const cleanSeason = String(season).trim();
  const cleanEpisode = String(episode).trim();
  return `https://cinemaos.tech/player/${encodeURIComponent(cleanId)}/${encodeURIComponent(cleanSeason)}/${encodeURIComponent(cleanEpisode)}`;
}

export const cinemaOSProvider = {
  getProviderName: () => 'CinemaOS',
  getBaseUrl: () => 'https://cinemaos.tech',
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    const parsedId = Number(req.tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      return { valid: false, error: 'Valid TMDB ID required for CinemaOS.' };
    }
    if (req.type === 'tv') {
      if (req.seasonNumber == null || req.episodeNumber == null) {
        return { valid: false, error: 'Season and episode number are required for TV playback on CinemaOS.' };
      }
    }
    return { valid: true };
  },
  getMovieUrl: (tmdbId: number | string): string => {
    return getCinemaOSMovieUrl(tmdbId);
  },
  getEpisodeUrl: (tmdbId: number | string, season: number | string, episode: number | string): string => {
    return getCinemaOSTVUrl(tmdbId, season, episode);
  },
  getPlaybackUrl: function(req: PlaybackRequest): string {
    if (req.type === 'movie') {
      return this.getMovieUrl(req.tmdbId);
    } else {
      return this.getEpisodeUrl(req.tmdbId, req.seasonNumber!, req.episodeNumber!);
    }
  }
};
