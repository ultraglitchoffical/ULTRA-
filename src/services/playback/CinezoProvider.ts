import { PlaybackRequest, PlaybackValidationResult } from './VidCoreProvider';

/**
 * Cinezo (player.cinezo.live) Primary Playback Provider
 * 
 * Official Endpoint Patterns:
 * - Movies: https://player.cinezo.live/embed/movie/{TMDB_ID}
 * - TV series: https://player.cinezo.live/embed/tv/{TMDB_ID}/{SEASON}/{EPISODE}
 * 
 * Configurable Player Options (Query Parameters):
 * - autoplay (default: false)
 * - poster (default: true)
 * - chromecast (default: true)
 * - servericon (default: true)
 * - setting (default: true)
 * - pip (default: true)
 * - download (default: true)
 * - font (default: 'Roboto')
 * - fontcolor (default: '6f63ff')
 * - fontsize (default: 20)
 * - opacity (default: 0.5)
 * - primarycolor (default: 'fffdfa')
 * - secondarycolor (default: '0a0a12')
 * - iconcolor (default: 'ffffff')
 */

export interface CinezoParams {
  autoplay?: boolean;
  poster?: boolean;
  chromecast?: boolean;
  servericon?: boolean;
  setting?: boolean;
  pip?: boolean;
  download?: boolean;
  font?: string;
  fontcolor?: string;
  fontsize?: number;
  opacity?: number;
  primarycolor?: string;
  secondarycolor?: string;
  iconcolor?: string;
}

export const DEFAULT_CINEZO_PARAMS: CinezoParams = {
  setting: true,
  servericon: true
};

export function buildCinezoParams(customParams?: Partial<CinezoParams>): string {
  const merged = { ...DEFAULT_CINEZO_PARAMS, ...customParams };
  const query = new URLSearchParams();
  Object.entries(merged).forEach(([key, val]) => {
    if (val !== undefined && val !== null) {
      query.set(key, String(val));
    }
  });
  return query.toString();
}

export function getCinezoMovieUrl(tmdbId: number | string, customParams?: Partial<CinezoParams>): string {
  const parsedId = Number(tmdbId);
  if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
    throw new Error(`Invalid TMDB ID for Cinezo movie playback: "${tmdbId}". Expected a positive integer.`);
  }
  const params = buildCinezoParams(customParams);
  return `https://player.cinezo.live/embed/movie/${parsedId}${params ? `?${params}` : ''}`;
}

export function getCinezoTVUrl(
  tmdbId: number | string,
  season: number | string,
  episode: number | string,
  customParams?: Partial<CinezoParams>
): string {
  const parsedId = Number(tmdbId);
  const parsedSeason = Number(season);
  const parsedEpisode = Number(episode);

  if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
    throw new Error(`Invalid TMDB ID for Cinezo TV playback: "${tmdbId}". Expected a positive integer.`);
  }
  if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
    throw new Error(`Invalid season number for Cinezo TV playback: "${season}". Expected a positive integer.`);
  }
  if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
    throw new Error(`Invalid episode number for Cinezo TV playback: "${episode}". Expected a positive integer.`);
  }

  const params = buildCinezoParams(customParams);
  return `https://player.cinezo.live/embed/tv/${parsedId}/${parsedSeason}/${parsedEpisode}${params ? `?${params}` : ''}`;
}

export const cinezoProvider = {
  id: 'cinezo',
  name: 'Cinezo',
  baseUrl: 'https://player.cinezo.live',
  priority: 1,
  enabled: true,
  isPrimary: true,
  sandboxEnabled: true,
  getProviderName: () => 'Cinezo',
  getBaseUrl: () => 'https://player.cinezo.live',
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    const parsedId = Number(req.tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      return { valid: false, error: 'Valid TMDB ID required for Cinezo.' };
    }
    if (req.type === 'tv') {
      const parsedSeason = Number(req.seasonNumber);
      const parsedEpisode = Number(req.episodeNumber);
      if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
        return { valid: false, error: 'Valid season number required for Cinezo TV playback.' };
      }
      if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
        return { valid: false, error: 'Valid episode number required for Cinezo TV playback.' };
      }
    }
    return { valid: true };
  },
  getMovieUrl: (tmdbId: number | string, customParams?: Partial<CinezoParams>): string => {
    return getCinezoMovieUrl(tmdbId, customParams);
  },
  getEpisodeUrl: (
    tmdbId: number | string,
    season: number | string,
    episode: number | string,
    customParams?: Partial<CinezoParams>
  ): string => {
    return getCinezoTVUrl(tmdbId, season, episode, customParams);
  },
  getPlaybackUrl: function(req: PlaybackRequest, customParams?: Partial<CinezoParams>): string {
    if (req.type === 'movie') {
      return this.getMovieUrl(req.tmdbId, customParams);
    } else {
      return this.getEpisodeUrl(req.tmdbId, req.seasonNumber!, req.episodeNumber!, customParams);
    }
  }
};
