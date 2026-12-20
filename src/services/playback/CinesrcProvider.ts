import { PlaybackRequest, PlaybackValidationResult } from './playbackTypes';

/**
 * Cinesrc Alternative Playback Provider
 * 
 * Official Endpoint Patterns:
 * - Movies: https://cinesrc.st/embed/movie/{TMDB_ID}
 * - TV series: https://cinesrc.st/embed/tv/{TMDB_ID}?s={SEASON}&e={EPISODE}
 * 
 * Security: Sandboxed iframe with popup/top-navigation restrictions.
 */
import { buildCineSRCPlayerUrl } from './CineSRCProgressAdapter';

export interface CinesrcUrlOptions {
  autoplay?: boolean;
  autonext?: boolean;
  resumeSeconds?: number;
  disableContinuePrompt?: boolean;
  prioritizeServer?: string;
}

export function getCinesrcMovieUrl(
  tmdbId: number | string,
  options?: CinesrcUrlOptions
): string {
  const parsedId = Number(tmdbId);
  if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
    throw new Error(`Invalid TMDB ID for Cinesrc movie playback: "${tmdbId}". Expected a positive integer.`);
  }
  if (!options) {
    return `https://cinesrc.st/embed/movie/${parsedId}`;
  }
  return buildCineSRCPlayerUrl({
    tmdbId: parsedId,
    type: 'movie',
    autoplay: options.autoplay ?? true,
    resumeSeconds: options.resumeSeconds,
    disableContinuePrompt: options.disableContinuePrompt ?? true,
    prioritizeServer: options.prioritizeServer
  });
}

export function getCinesrcTVUrl(
  tmdbId: number | string,
  season: number | string,
  episode: number | string,
  options?: CinesrcUrlOptions
): string {
  const parsedId = Number(tmdbId);
  const parsedSeason = Number(season);
  const parsedEpisode = Number(episode);

  if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
    throw new Error(`Invalid TMDB ID for Cinesrc TV playback: "${tmdbId}". Expected a positive integer.`);
  }
  if (!Number.isInteger(parsedSeason) || parsedSeason < 0 || isNaN(parsedSeason)) {
    throw new Error(`Invalid season number for Cinesrc TV playback: "${season}". Expected a non-negative integer.`);
  }
  if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
    throw new Error(`Invalid episode number for Cinesrc TV playback: "${episode}". Expected a positive integer.`);
  }

  if (!options) {
    return `https://cinesrc.st/embed/tv/${parsedId}?s=${parsedSeason}&e=${parsedEpisode}`;
  }

  return buildCineSRCPlayerUrl({
    tmdbId: parsedId,
    type: 'tv',
    seasonNumber: parsedSeason,
    episodeNumber: parsedEpisode,
    autoplay: options.autoplay ?? true,
    autonext: options.autonext ?? true,
    resumeSeconds: options.resumeSeconds,
    disableContinuePrompt: options.disableContinuePrompt ?? true,
    prioritizeServer: options.prioritizeServer
  });
}

export const cinesrcProvider = {
  id: 'cinesrc',
  name: 'Cinesrc',
  baseUrl: 'https://cinesrc.st',
  priority: 2,
  enabled: true,
  isPrimary: false,
  sandboxEnabled: true,
  getProviderName: () => 'Cinesrc',
  getBaseUrl: () => 'https://cinesrc.st',
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    const parsedId = Number(req.tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      return { valid: false, error: 'Valid TMDB ID required for Cinesrc.' };
    }
    if (req.type === 'tv') {
      const parsedSeason = Number(req.seasonNumber);
      const parsedEpisode = Number(req.episodeNumber);
      if (!Number.isInteger(parsedSeason) || parsedSeason < 0 || isNaN(parsedSeason)) {
        return { valid: false, error: 'Valid season number required for Cinesrc TV playback.' };
      }
      if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
        return { valid: false, error: 'Valid episode number required for Cinesrc TV playback.' };
      }
    }
    return { valid: true };
  },
  getMovieUrl: (tmdbId: number | string): string => {
    return getCinesrcMovieUrl(tmdbId);
  },
  getEpisodeUrl: (tmdbId: number | string, season: number | string, episode: number | string): string => {
    return getCinesrcTVUrl(tmdbId, season, episode);
  },
  getPlaybackUrl: function(req: PlaybackRequest): string {
    if (req.type === 'movie') {
      return this.getMovieUrl(req.tmdbId);
    } else {
      return this.getEpisodeUrl(req.tmdbId, req.seasonNumber!, req.episodeNumber!);
    }
  }
};
