import { PlaybackRequest, PlaybackValidationResult } from './VidCoreProvider';

/**
 * VidRock Movie URL Generator
 * https://vidrock.net/movie/{tmdb_id}
 */
export function getVidRockMovieUrl(tmdbId: number | string): string {
  if (!tmdbId) {
    throw new Error('Missing TMDB ID');
  }
  const cleanId = String(tmdbId).trim();
  return `https://vidrock.net/movie/${encodeURIComponent(cleanId)}`;
}

/**
 * VidRock TV URL Generator
 * https://vidrock.net/tv/{tmdb_id}/{season_number}/{episode_number}
 */
export function getVidRockTVUrl(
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
  return `https://vidrock.net/tv/${encodeURIComponent(cleanId)}/${encodeURIComponent(cleanSeason)}/${encodeURIComponent(cleanEpisode)}`;
}

export const vidRockProvider = {
  getProviderName: () => 'VidRock',
  getBaseUrl: () => 'https://vidrock.net',
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    const parsedId = Number(req.tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      return { valid: false, error: 'Valid TMDB ID required for VidRock.' };
    }
    if (req.type === 'tv') {
      if (req.seasonNumber == null || req.episodeNumber == null) {
        return { valid: false, error: 'Season and episode number are required for TV playback on VidRock.' };
      }
    }
    return { valid: true };
  },
  getMovieUrl: (tmdbId: number | string): string => {
    return getVidRockMovieUrl(tmdbId);
  },
  getEpisodeUrl: (tmdbId: number | string, season: number | string, episode: number | string): string => {
    return getVidRockTVUrl(tmdbId, season, episode);
  },
  getPlaybackUrl: function(req: PlaybackRequest): string {
    if (req.type === 'movie') {
      return this.getMovieUrl(req.tmdbId);
    } else {
      return this.getEpisodeUrl(req.tmdbId, req.seasonNumber!, req.episodeNumber!);
    }
  }
};
