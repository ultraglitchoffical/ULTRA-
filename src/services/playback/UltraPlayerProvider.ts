import { PlaybackRequest, PlaybackValidationResult } from './VidCoreProvider';

export const ultraPlayerProvider = {
  getProviderName: () => 'ULTRAPLAYER',
  getBaseUrl: () => 'https://vidcore.io',
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    if (!req.imdbId || typeof req.imdbId !== 'string' || !req.imdbId.trim()) {
      return { valid: false, error: 'A verified IMDb ID is required for ULTRAPLAYER.' };
    }
    return { valid: true };
  },
  getMovieUrl: (imdbId: string | number): string => {
    const cleanId = String(imdbId).trim();
    if (!cleanId) {
      throw new Error('ULTRAPLAYER requires a verified IMDb ID for movie playback.');
    }
    return `https://vidcore.io/movie/${cleanId}`;
  },
  getEpisodeUrl: (imdbId: string | number, season: number, episode: number): string => {
    const cleanId = String(imdbId).trim();
    if (!cleanId) {
      throw new Error('ULTRAPLAYER requires a verified IMDb ID for TV playback.');
    }
    return `https://vidcore.io/tv/${cleanId}/${season}/${episode}`;
  },
  getPlaybackUrl: function(req: PlaybackRequest): string {
    if (!req.imdbId || typeof req.imdbId !== 'string' || !req.imdbId.trim()) {
      throw new Error('ULTRAPLAYER requires a verified IMDb ID.');
    }
    if (req.type === 'movie') {
      return this.getMovieUrl(req.imdbId);
    } else {
      return this.getEpisodeUrl(req.imdbId, req.seasonNumber!, req.episodeNumber!);
    }
  }
};

