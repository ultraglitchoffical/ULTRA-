// ULTRASTREAM VidCore Playback Provider
// Centralized, provider-compliant VidCore embed URL generator and validator

import type { ProfileAgePolicy } from '../../types/classification';

export interface PlaybackRequest {
  type: 'movie' | 'tv';
  tmdbId: number;
  imdbId?: string;
  provider?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  title?: string;
  autoplay?: boolean;
  agePolicy?: ProfileAgePolicy;
  overrideToken?: string;
}

export interface PlaybackValidationResult {
  valid: boolean;
  error?: string;
}

export interface PlaybackResult {
  provider: string;
  providerName: string;
  embedUrl: string;
  tmdbId: number;
  imdbId?: string;
  type: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  title: string;
  sessionId: string;
}

export interface IPlaybackProvider {
  getProviderName(): string;
  getBaseUrl(): string;
  getMovieUrl(tmdbId: number): string;
  getEpisodeUrl(tmdbId: number, season: number, episode: number): string;
  getPlaybackUrl(content: PlaybackRequest): string;
  validatePlaybackRequest(content: PlaybackRequest): PlaybackValidationResult;
}

export class VidCoreProvider implements IPlaybackProvider {
  private baseUrl: string;

  constructor(customBaseUrl?: string) {
    const rawUrl =
      customBaseUrl ||
      (typeof process !== 'undefined' && process.env?.VIDCORE_BASE_URL) ||
      (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_VIDCORE_BASE_URL) ||
      'https://vidcore.org';

    // Normalize and sanitize base URL: enforce HTTPS, trim trailing slash
    let sanitized = rawUrl.trim().replace(/\/+$/, '');
    if (!sanitized.startsWith('http://') && !sanitized.startsWith('https://')) {
      sanitized = `https://${sanitized}`;
    }
    // For security, enforce HTTPS in production
    if (sanitized.startsWith('http://') && !sanitized.includes('localhost')) {
      sanitized = sanitized.replace('http://', 'https://');
    }

    this.baseUrl = sanitized;
  }

  getProviderName(): string {
    return 'VidCore';
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  /**
   * Generates a VidCore Movie Embed URL:
   * https://vidcore.org/embed/movie/{id}
   */
  getMovieUrl(tmdbId: number): string {
    const parsedId = Number(tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      throw new Error(`Invalid TMDB ID for movie playback: ${tmdbId}. Expected a positive integer.`);
    }
    return `${this.baseUrl}/embed/movie/${parsedId}`;
  }

  /**
   * Generates a VidCore TV Episode Embed URL:
   * https://vidcore.org/embed/tv/{id}/{season}/{episode}
   */
  getEpisodeUrl(tmdbId: number, season: number, episode: number): string {
    const parsedId = Number(tmdbId);
    const parsedSeason = Number(season);
    const parsedEpisode = Number(episode);

    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      throw new Error(`Invalid TMDB ID for TV playback: ${tmdbId}. Expected a positive integer.`);
    }
    if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
      throw new Error(`Invalid season number: ${season}. Expected a positive integer.`);
    }
    if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
      throw new Error(`Invalid episode number: ${episode}. Expected a positive integer.`);
    }

    return `${this.baseUrl}/embed/tv/${parsedId}/${parsedSeason}/${parsedEpisode}`;
  }

  /**
   * Validates a playback request object
   */
  validatePlaybackRequest(content: PlaybackRequest): PlaybackValidationResult {
    if (!content || typeof content !== 'object') {
      return { valid: false, error: 'Playback request must be a valid object.' };
    }

    if (content.type !== 'movie' && content.type !== 'tv') {
      return { valid: false, error: `Invalid media type: "${content.type}". Expected "movie" or "tv".` };
    }

    const parsedId = Number(content.tmdbId);
    if (!Number.isInteger(parsedId) || parsedId <= 0 || isNaN(parsedId)) {
      return { valid: false, error: `Invalid or missing TMDB ID: ${content.tmdbId}. Must be a positive integer.` };
    }

    if (content.type === 'tv') {
      const parsedSeason = Number(content.seasonNumber);
      const parsedEpisode = Number(content.episodeNumber);

      if (!Number.isInteger(parsedSeason) || parsedSeason <= 0 || isNaN(parsedSeason)) {
        return { valid: false, error: `Invalid or missing season number for TV series: ${content.seasonNumber}.` };
      }
      if (!Number.isInteger(parsedEpisode) || parsedEpisode <= 0 || isNaN(parsedEpisode)) {
        return { valid: false, error: `Invalid or missing episode number for TV series: ${content.episodeNumber}.` };
      }
    }

    return { valid: true };
  }

  /**
   * Validates and returns the appropriate VidCore playback URL for the given content
   */
  getPlaybackUrl(content: PlaybackRequest): string {
    const validation = this.validatePlaybackRequest(content);
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid playback request.');
    }

    if (content.type === 'movie') {
      return this.getMovieUrl(content.tmdbId);
    } else {
      return this.getEpisodeUrl(content.tmdbId, content.seasonNumber!, content.episodeNumber!);
    }
  }
}

// Export singleton instance initialized with trusted application configuration
export const vidCoreProvider = new VidCoreProvider();
