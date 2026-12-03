import { PlaybackRequest, PlaybackValidationResult } from './VidCoreProvider';

export type VidFastProtectionMode = 'standard' | 'protected' | 'compatibility';

export interface VidFastConfig {
  protectionMode: VidFastProtectionMode;
  allowSandboxFallback: boolean;
}

export const VIDFAST_SANDBOX_POLICY =
  'allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-presentation allow-orientation-lock allow-storage-access-by-user-activation';

export const vidFastConfig: VidFastConfig = {
  protectionMode: 'standard',
  allowSandboxFallback: true
};

/**
 * VidFast Movie URL Generator
 */
export function getVidFastMovieUrl(tmdbId: number | string): string {
  if (!tmdbId) {
    throw new Error('Missing TMDB ID');
  }
  const cleanId = String(tmdbId).trim();
  return `https://vidfast.vc/movie/${encodeURIComponent(cleanId)}`;
}

/**
 * VidFast TV URL Generator
 */
export function getVidFastTVUrl(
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
  return `https://vidfast.vc/tv/${encodeURIComponent(cleanId)}/${encodeURIComponent(cleanSeason)}/${encodeURIComponent(cleanEpisode)}`;
}

export const vidFastProvider = {
  getProviderName: () => 'VidFast',
  getBaseUrl: () => 'https://vidfast.vc',
  getConfig: (): VidFastConfig => vidFastConfig,
  setProtectionMode: (mode: VidFastProtectionMode) => {
    vidFastConfig.protectionMode = mode;
  },
  validatePlaybackRequest: (req: PlaybackRequest): PlaybackValidationResult => {
    const parsedId = Number(req.tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      return { valid: false, error: 'Valid TMDB ID required for VidFast.' };
    }
    if (req.type === 'tv') {
      if (req.seasonNumber == null || req.episodeNumber == null) {
        return { valid: false, error: 'Season and episode number are required for TV playback on VidFast.' };
      }
    }
    return { valid: true };
  },
  getMovieUrl: (tmdbId: number | string): string => {
    return getVidFastMovieUrl(tmdbId);
  },
  getEpisodeUrl: (tmdbId: number | string, season: number | string, episode: number | string): string => {
    return getVidFastTVUrl(tmdbId, season, episode);
  },
  getPlaybackUrl: function(req: PlaybackRequest): string {
    if (req.type === 'movie') {
      return this.getMovieUrl(req.tmdbId);
    } else {
      return this.getEpisodeUrl(req.tmdbId, req.seasonNumber!, req.episodeNumber!);
    }
  }
};


