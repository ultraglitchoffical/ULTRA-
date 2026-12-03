import { PlaybackRequest, PlaybackValidationResult } from './VidCoreProvider';

export const nxshaProvider = {
  getProviderName: () => 'NXSHA',
  getBaseUrl: () => 'https://nxsha.space',
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    const parsedId = Number(req.tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      return { valid: false, error: 'Valid TMDB ID required for NXSHA.' };
    }
    return { valid: true };
  },
  getMovieUrl: (tmdbId: number): string => {
    const parsedId = Number(tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      throw new Error(`Invalid TMDB ID for NXSHA movie: ${tmdbId}`);
    }
    return `https://nxsha.space/embed/movie/${parsedId}`;
  },
  getEpisodeUrl: (tmdbId: number, season: number, episode: number): string => {
    const parsedId = Number(tmdbId);
    const parsedSeason = Number(season);
    const parsedEpisode = Number(episode);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      throw new Error(`Invalid TMDB ID for NXSHA TV: ${tmdbId}`);
    }
    return `https://nxsha.space/embed/tv/${parsedId}/${parsedSeason}/${parsedEpisode}`;
  },
  getPlaybackUrl: function(req: PlaybackRequest): string {
    if (req.type === 'movie') {
      return this.getMovieUrl(req.tmdbId);
    } else {
      return this.getEpisodeUrl(req.tmdbId, req.seasonNumber!, req.episodeNumber!);
    }
  }
};

