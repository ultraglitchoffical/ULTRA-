// ULTRASTREAM Centralized Playback Service
// Clean architecture pipeline: UI -> Playback Service -> Provider Registry -> Player

import { cinezoProvider, CinezoParams } from './CinezoProvider';
import { PlaybackRequest, PlaybackResult, PlaybackValidationResult } from './VidCoreProvider';
import {
  getProviderById,
  getDefaultProvider,
  getDefaultProviderForContent,
  isApprovedProviderOrigin,
  ProviderDefinition,
  PLAYBACK_PROVIDERS
} from './providerRegistry';
import { api } from '../api';

/**
 * Authoritative Per-Provider Iframe Sandbox Policies
 * - VidFast, CinemaOS, VidRock, and ULTRAPLAYER run without iframe sandbox.
 * - Cinezo, Cinesrc, VidZen, APIPlayer, Yapgrid, MoviesAPI.to, NXSHA, and VidCore are sandboxed.
 */
export interface ProviderPolicy {
  sandboxEnabled: boolean;
  sandboxTokens?: string;
}

export function getProviderSandboxPolicy(providerId: string): ProviderPolicy {
  const provider = getProviderById(providerId);
  return {
    sandboxEnabled: provider.sandboxEnabled,
    sandboxTokens: provider.sandboxTokens
  };
}

/**
 * Centralized Provider URL Options
 */
export interface PlaybackUrlOptions {
  provider?: string;
  contentType: 'movie' | 'tv';
  tmdbId: number | string;
  season?: number | string;
  episode?: number | string;
  imdbId?: string | number;
  preferImdb?: boolean;
  useHyphenRoute?: boolean;
  customParams?: Partial<CinezoParams>;
  autoPlay?: boolean;
  autoNext?: boolean;
  resumeSeconds?: number;
  disableContinuePrompt?: boolean;
}

/**
 * Canonical centralized URL Builder
 */
export function buildPlaybackUrl(options: PlaybackUrlOptions): string {
  const {
    provider,
    contentType,
    tmdbId,
    season,
    episode,
    imdbId,
    preferImdb,
    useHyphenRoute,
    customParams,
    autoPlay,
    autoNext,
    resumeSeconds,
    disableContinuePrompt
  } = options;
  const numTmdbId = Number(tmdbId);

  // If provider requires IMDb and has no TMDB, allow if valid IMDb is provided
  const resolvedProvider = provider || getDefaultProviderForContent(contentType).id;
  const providerDef = getProviderById(resolvedProvider);
  if (providerDef.idType === 'imdb') {
    if (!imdbId) {
      throw new Error(`${providerDef.name} requires a verified IMDb ID.`);
    }
  } else {
    if (!Number.isInteger(numTmdbId) || numTmdbId <= 0 || isNaN(numTmdbId)) {
      throw new Error(`Invalid TMDB ID: "${tmdbId}". Expected a positive integer.`);
    }
  }

  if (contentType === 'movie') {
    return buildMovieUrl(resolvedProvider, numTmdbId, imdbId, {
      customParams,
      preferImdb,
      autoPlay,
      resumeSeconds,
      disableContinuePrompt
    });
  } else if (contentType === 'tv') {
    const numSeason = Number(season ?? 1);
    const numEpisode = Number(episode ?? 1);
    if (!Number.isInteger(numSeason) || numSeason < 0 || isNaN(numSeason)) {
      throw new Error(`Invalid season number: "${season}". Expected a non-negative integer.`);
    }
    if (!Number.isInteger(numEpisode) || numEpisode <= 0 || isNaN(numEpisode)) {
      throw new Error(`Invalid episode number: "${episode}". Expected a positive integer.`);
    }
    return buildEpisodeUrl(resolvedProvider, numTmdbId, numSeason, numEpisode, imdbId, {
      customParams,
      preferImdb,
      useHyphenRoute,
      autoPlay,
      autoNext,
      resumeSeconds,
      disableContinuePrompt
    });
  } else {
    throw new Error(`Invalid content type: "${contentType}". Expected "movie" or "tv".`);
  }
}

/**
 * Centralized Provider URL Builder for Movie Embeds
 */
export function buildMovieUrl(
  provider = 'cinezo',
  tmdbId: number | string,
  imdbId?: string | number,
  options?: {
    customParams?: Partial<CinezoParams>;
    preferImdb?: boolean;
    autoPlay?: boolean;
    resumeSeconds?: number;
    disableContinuePrompt?: boolean;
  }
): string {
  const providerDef = getProviderById(provider);
  const url = providerDef.getMovieUrl(tmdbId, {
    imdbId,
    preferImdb: options?.preferImdb,
    customParams: options?.customParams,
    autoPlay: options?.autoPlay ?? true,
    resumeSeconds: options?.resumeSeconds,
    disableContinuePrompt: options?.disableContinuePrompt ?? true
  });

  if (!isApprovedProviderOrigin(url)) {
    console.error(`[Security Warning] Blocked unapproved provider URL origin: ${url}`);
    throw new Error(`Generated URL origin is not in the approved provider registry.`);
  }

  return url;
}

/**
 * Centralized Provider URL Builder for TV/Series Embeds
 */
export function buildEpisodeUrl(
  provider = 'cinesrc',
  tmdbId: number | string,
  season: number | string,
  episode: number | string,
  imdbId?: string | number,
  options?: {
    customParams?: Partial<CinezoParams>;
    preferImdb?: boolean;
    useHyphenRoute?: boolean;
    autoPlay?: boolean;
    autoNext?: boolean;
    resumeSeconds?: number;
    disableContinuePrompt?: boolean;
  }
): string {
  const providerDef = getProviderById(provider);
  const url = providerDef.getEpisodeUrl(tmdbId, season, episode, {
    imdbId,
    preferImdb: options?.preferImdb,
    useHyphenRoute: options?.useHyphenRoute,
    customParams: options?.customParams,
    autoPlay: options?.autoPlay ?? true,
    autoNext: options?.autoNext ?? true,
    resumeSeconds: options?.resumeSeconds,
    disableContinuePrompt: options?.disableContinuePrompt ?? true
  });

  if (!isApprovedProviderOrigin(url)) {
    console.error(`[Security Warning] Blocked unapproved provider TV URL origin: ${url}`);
    throw new Error(`Generated TV URL origin is not in the approved provider registry.`);
  }

  return url;
}

export class ClientPlaybackService {
  private defaultProvider = cinezoProvider;

  getProviderName(): string {
    return this.defaultProvider.getProviderName();
  }

  getBaseUrl(): string {
    return this.defaultProvider.getBaseUrl();
  }

  validateRequest(request: PlaybackRequest): PlaybackValidationResult {
    const providerDef = getProviderById(request.provider || getDefaultProviderForContent(request.type).id);
    return providerDef.validateRequest(request);
  }

  getMovieUrl(tmdbId: number, imdbId?: string, provider = 'cinezo'): string {
    return buildMovieUrl(provider, tmdbId, imdbId);
  }

  getEpisodeUrl(tmdbId: number, season: number, episode: number, imdbId?: string, provider = 'cinesrc'): string {
    return buildEpisodeUrl(provider, tmdbId, season, episode, imdbId);
  }

  getPlaybackUrl(request: PlaybackRequest): string {
    const provider = request.provider || getDefaultProviderForContent(request.type).id;
    if (request.type === 'movie') {
      return this.getMovieUrl(request.tmdbId, request.imdbId as any, provider);
    } else {
      return this.getEpisodeUrl(
        request.tmdbId,
        request.seasonNumber || 1,
        request.episodeNumber || 1,
        request.imdbId as any,
        provider
      );
    }
  }

  getEmbedUrl(
    tmdbId: number,
    type: 'movie' | 'tv',
    seasonNumber = 1,
    episodeNumber = 1,
    imdbId?: string,
    provider?: string
  ): string {
    const resolvedProvider = provider || getDefaultProviderForContent(type).id;
    if (type === 'movie') {
      return this.getMovieUrl(tmdbId, imdbId, resolvedProvider);
    } else {
      return this.getEpisodeUrl(tmdbId, seasonNumber, episodeNumber, imdbId, resolvedProvider);
    }
  }

  /**
   * Initializes a playback session
   */
  async createSession(request: PlaybackRequest): Promise<PlaybackResult> {
    const validation = this.validateRequest(request);
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid playback request');
    }

    const providerId = request.provider || getDefaultProviderForContent(request.type).id;
    const providerDef = getProviderById(providerId);
    const embedUrl = this.getPlaybackUrl(request);
    const sessionId = `pb_${providerDef.id}_${request.type}_${request.tmdbId}_${request.seasonNumber || 1}_${request.episodeNumber || 1}_${Date.now()}`;

    // Enforce server-side parental/age gate and register session with backend
    try {
      await api.createPlaybackSession({
        type: request.type,
        tmdbId: request.tmdbId,
        provider: providerDef.id,
        title: request.title || `${providerDef.name} Stream Session`,
        imdbId: request.imdbId,
        seasonNumber: request.seasonNumber,
        episodeNumber: request.episodeNumber,
        agePolicy: request.agePolicy,
        overrideToken: request.overrideToken
      });
    } catch (err: any) {
      if (err?.status === 403 || err?.code === 'AGE_RESTRICTED') {
        throw err;
      }
      // Other network/telemetry issues remain non-blocking
    }

    return {
      provider: providerDef.id,
      providerName: providerDef.name,
      embedUrl,
      sessionId,
      tmdbId: request.tmdbId,
      imdbId: request.imdbId,
      type: request.type,
      seasonNumber: request.seasonNumber,
      episodeNumber: request.episodeNumber,
      title: request.title || `${providerDef.name} Session`
    };
  }
}

export const playbackService = new ClientPlaybackService();
export { isApprovedProviderOrigin, getProviderById, getDefaultProvider, PLAYBACK_PROVIDERS };
