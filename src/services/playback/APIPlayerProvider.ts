import { PlaybackRequest, PlaybackValidationResult } from './VidCoreProvider';

/**
 * APIPlayer Alternative Playback Provider
 * 
 * Official Endpoint Patterns:
 * - Movies (TMDB ID default): https://apiplayer.ru/embed/movie/{TMDB_ID}
 * - TV series (TMDB ID default): https://apiplayer.ru/embed/tv/{TMDB_ID}/{SEASON}/{EPISODE}
 * - Movies (Validated IMDb ID): https://apiplayer.ru/embed/movie/{IMDB_ID}
 * - TV series (Validated IMDb ID): https://apiplayer.ru/embed/tv/{IMDB_ID}/{SEASON}/{EPISODE}
 * 
 * Security: Sandboxed iframe with popup/top-navigation restrictions.
 */
function isValidImdbId(id?: string | number): boolean {
  if (!id) return false;
  const str = String(id).trim();
  return /^tt\d{7,10}$/i.test(str);
}

export function getAPIPlayerMovieUrl(
  tmdbId: number | string,
  imdbId?: string | number,
  preferImdb = false
): string {
  if (preferImdb && isValidImdbId(imdbId)) {
    const cleanImdb = String(imdbId).trim();
    return `https://apiplayer.ru/embed/movie/${encodeURIComponent(cleanImdb)}`;
  }
  const parsedId = Number(tmdbId);
  if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
    throw new Error(`Invalid TMDB ID for APIPlayer movie playback: "${tmdbId}". Expected a positive integer.`);
  }
  return `https://apiplayer.ru/embed/movie/${parsedId}`;
}

export function getAPIPlayerTVUrl(
  tmdbId: number | string,
  season: number | string,
  episode: number | string,
  imdbId?: string | number,
  preferImdb = false
): string {
  const parsedSeason = Number(season);
  const parsedEpisode = Number(episode);

  if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
    throw new Error(`Invalid season number for APIPlayer TV playback: "${season}". Expected a positive integer.`);
  }
  if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
    throw new Error(`Invalid episode number for APIPlayer TV playback: "${episode}". Expected a positive integer.`);
  }

  if (preferImdb && isValidImdbId(imdbId)) {
    const cleanImdb = String(imdbId).trim();
    return `https://apiplayer.ru/embed/tv/${encodeURIComponent(cleanImdb)}/${parsedSeason}/${parsedEpisode}`;
  }

  const parsedId = Number(tmdbId);
  if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
    throw new Error(`Invalid TMDB ID for APIPlayer TV playback: "${tmdbId}". Expected a positive integer.`);
  }

  return `https://apiplayer.ru/embed/tv/${parsedId}/${parsedSeason}/${parsedEpisode}`;
}

export const apiPlayerProvider = {
  id: 'apiplayer',
  name: 'APIPlayer',
  baseUrl: 'https://apiplayer.ru',
  priority: 4,
  enabled: true,
  isPrimary: false,
  sandboxEnabled: true,
  getProviderName: () => 'APIPlayer',
  getBaseUrl: () => 'https://apiplayer.ru',
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    const parsedId = Number(req.tmdbId);
    const hasValidTmdb = Number.isInteger(parsedId) && parsedId > 0;
    const hasValidImdb = isValidImdbId(req.imdbId);
    if (!hasValidTmdb && !hasValidImdb) {
      return { valid: false, error: 'Valid TMDB ID (or validated IMDb ID) required for APIPlayer.' };
    }
    if (req.type === 'tv') {
      const parsedSeason = Number(req.seasonNumber);
      const parsedEpisode = Number(req.episodeNumber);
      if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
        return { valid: false, error: 'Valid season number required for APIPlayer TV playback.' };
      }
      if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
        return { valid: false, error: 'Valid episode number required for APIPlayer TV playback.' };
      }
    }
    return { valid: true };
  },
  getMovieUrl: (tmdbId: number | string, imdbId?: string | number, preferImdb = false): string => {
    return getAPIPlayerMovieUrl(tmdbId, imdbId, preferImdb);
  },
  getEpisodeUrl: (
    tmdbId: number | string,
    season: number | string,
    episode: number | string,
    imdbId?: string | number,
    preferImdb = false
  ): string => {
    return getAPIPlayerTVUrl(tmdbId, season, episode, imdbId, preferImdb);
  },
  getPlaybackUrl: function(req: PlaybackRequest): string {
    if (req.type === 'movie') {
      return this.getMovieUrl(req.tmdbId, req.imdbId);
    } else {
      return this.getEpisodeUrl(req.tmdbId, req.seasonNumber!, req.episodeNumber!, req.imdbId);
    }
  }
};
