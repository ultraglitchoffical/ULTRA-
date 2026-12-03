import { PlaybackRequest, PlaybackValidationResult } from './VidCoreProvider';

/**
 * MoviesAPI.to Alternative Playback Provider
 * 
 * Official Endpoint Patterns:
 * - Movies (Default TMDB ID / Optional Validated IMDb ID):
 *     https://moviesapi.to/movie/{ID}
 * - TV series (Default TMDB ID / Optional Validated IMDb ID):
 *     https://moviesapi.to/tv/{ID}/{SEASON}/{EPISODE}
 * - Documented Alternative TV Route Variant:
 *     https://moviesapi.to/tv/{ID}-{SEASON}-{EPISODE}
 * 
 * Security: Sandboxed iframe with popup/top-navigation restrictions.
 */
function isValidImdbId(id?: string | number): boolean {
  if (!id) return false;
  const str = String(id).trim();
  return /^tt\d{7,10}$/i.test(str);
}

export function getMoviesAPIMovieUrl(
  tmdbId: number | string,
  imdbId?: string | number,
  preferImdb = false
): string {
  if (preferImdb && isValidImdbId(imdbId)) {
    return `https://moviesapi.to/movie/${encodeURIComponent(String(imdbId).trim())}`;
  }
  const parsedId = Number(tmdbId);
  if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
    throw new Error(`Invalid TMDB ID for MoviesAPI.to movie playback: "${tmdbId}". Expected a positive integer.`);
  }
  return `https://moviesapi.to/movie/${parsedId}`;
}

export function getMoviesAPITVUrl(
  tmdbId: number | string,
  season: number | string,
  episode: number | string,
  imdbId?: string | number,
  preferImdb = false,
  useHyphenRoute = false
): string {
  const parsedSeason = Number(season);
  const parsedEpisode = Number(episode);

  if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
    throw new Error(`Invalid season number for MoviesAPI.to TV playback: "${season}". Expected a positive integer.`);
  }
  if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
    throw new Error(`Invalid episode number for MoviesAPI.to TV playback: "${episode}". Expected a positive integer.`);
  }

  let idToUse: string | number = '';
  if (preferImdb && isValidImdbId(imdbId)) {
    idToUse = String(imdbId).trim();
  } else {
    const parsedId = Number(tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      throw new Error(`Invalid TMDB ID for MoviesAPI.to TV playback: "${tmdbId}". Expected a positive integer.`);
    }
    idToUse = parsedId;
  }

  if (useHyphenRoute) {
    return `https://moviesapi.to/tv/${idToUse}-${parsedSeason}-${parsedEpisode}`;
  }
  return `https://moviesapi.to/tv/${idToUse}/${parsedSeason}/${parsedEpisode}`;
}

export const moviesAPIProvider = {
  id: 'moviesapi',
  name: 'MoviesAPI.to',
  baseUrl: 'https://moviesapi.to',
  priority: 6,
  enabled: true,
  isPrimary: false,
  sandboxEnabled: true,
  getProviderName: () => 'MoviesAPI.to',
  getBaseUrl: () => 'https://moviesapi.to',
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    const parsedId = Number(req.tmdbId);
    const hasValidTmdb = Number.isInteger(parsedId) && parsedId > 0;
    const hasValidImdb = isValidImdbId(req.imdbId);
    if (!hasValidTmdb && !hasValidImdb) {
      return { valid: false, error: 'Valid TMDB ID (or validated IMDb ID) required for MoviesAPI.to.' };
    }
    if (req.type === 'tv') {
      const parsedSeason = Number(req.seasonNumber);
      const parsedEpisode = Number(req.episodeNumber);
      if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
        return { valid: false, error: 'Valid season number required for MoviesAPI.to TV playback.' };
      }
      if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
        return { valid: false, error: 'Valid episode number required for MoviesAPI.to TV playback.' };
      }
    }
    return { valid: true };
  },
  getMovieUrl: (tmdbId: number | string, imdbId?: string | number, preferImdb = false): string => {
    return getMoviesAPIMovieUrl(tmdbId, imdbId, preferImdb);
  },
  getEpisodeUrl: (
    tmdbId: number | string,
    season: number | string,
    episode: number | string,
    imdbId?: string | number,
    preferImdb = false,
    useHyphenRoute = false
  ): string => {
    return getMoviesAPITVUrl(tmdbId, season, episode, imdbId, preferImdb, useHyphenRoute);
  },
  getPlaybackUrl: function(req: PlaybackRequest): string {
    if (req.type === 'movie') {
      return this.getMovieUrl(req.tmdbId, req.imdbId);
    } else {
      return this.getEpisodeUrl(req.tmdbId, req.seasonNumber!, req.episodeNumber!, req.imdbId);
    }
  }
};
