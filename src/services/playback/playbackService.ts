// ULTRASTREAM Centralized Playback Service
// Clean architecture pipeline: UI -> Playback Service -> Provider Registry -> Player

import { cinezoProvider, CinezoParams } from './CinezoProvider';
import { PlaybackRequest, PlaybackResult, PlaybackValidationResult } from './playbackTypes';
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
 * - Cinezo, Cinesrc, VidZen, APIPlayer, Yapgrid, and NXSHA are sandboxed.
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
  prioritizeServer?: string;
  isAnime?: boolean;
  anilistId?: number;
  vidyColor?: string;
}

export const AVENGERS_DOOMSDAY_TMDB_IDS = new Set<number>([1003596]);
export const AVENGERS_DOOMSDAY_IMDB_IDS = new Set<string>(['tt21357150']);
export const AVENGERS_DOOMSDAY_LOCK_MESSAGE =
  'Avengers: Doomsday is locked and gatekept until cinema viewing. Playback is disabled.';

export function isAvengersDoomsday(
  tmdbId?: number | string | null,
  title?: string | null,
  imdbId?: string | number | null,
  contentType?: 'movie' | 'tv'
): boolean {
  return false;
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
    disableContinuePrompt,
    prioritizeServer,
    isAnime,
    anilistId,
    vidyColor
  } = options;

  if (isAvengersDoomsday(tmdbId, undefined, imdbId, contentType)) {
    throw new Error(`AVENGERS_DOOMSDAY_LOCKED: ${AVENGERS_DOOMSDAY_LOCK_MESSAGE}`);
  }

  const numTmdbId = Number(tmdbId);
  const rawTmdbStr = tmdbId !== undefined && tmdbId !== null ? String(tmdbId).trim() : '';
  const hasValidTmdb = Number.isInteger(numTmdbId) && numTmdbId > 0 && !isNaN(numTmdbId);
  const hasValidImdb =
    /^tt\d+$/i.test(rawTmdbStr) || (imdbId !== undefined && imdbId !== null && /^tt\d+$/i.test(String(imdbId).trim()));

  // Resolve provider and validate required identifier type
  const resolvedProvider = provider || getDefaultProviderForContent(contentType).id;
  const providerDef = getProviderById(resolvedProvider);
  if (providerDef.idType === 'imdb') {
    if (!imdbId) {
      throw new Error(`${providerDef.name} requires a verified IMDb ID.`);
    }
  } else if (providerDef.idType === 'tmdb-or-imdb') {
    if (!hasValidTmdb && !hasValidImdb) {
      throw new Error(`Valid TMDB ID or IMDb ID (tt...) is required for ${providerDef.name}.`);
    }
  } else {
    if (!hasValidTmdb) {
      throw new Error(`Invalid TMDB ID: "${tmdbId}". Expected a positive integer.`);
    }
  }

  const primaryId: number | string = hasValidTmdb ? numTmdbId : rawTmdbStr || String(imdbId ?? '');

  if (contentType === 'movie') {
    return buildMovieUrl(resolvedProvider, primaryId, imdbId, {
      customParams,
      preferImdb,
      autoPlay,
      resumeSeconds,
      disableContinuePrompt,
      prioritizeServer,
      isAnime,
      anilistId,
      vidyColor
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
    return buildEpisodeUrl(resolvedProvider, primaryId, numSeason, numEpisode, imdbId, {
      customParams,
      preferImdb,
      useHyphenRoute,
      autoPlay,
      autoNext,
      resumeSeconds,
      disableContinuePrompt,
      prioritizeServer,
      isAnime,
      anilistId,
      vidyColor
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
    prioritizeServer?: string;
    isAnime?: boolean;
    anilistId?: number;
    vidyColor?: string;
  }
): string {
  if (isAvengersDoomsday(tmdbId, undefined, imdbId, 'movie')) {
    throw new Error(`AVENGERS_DOOMSDAY_LOCKED: ${AVENGERS_DOOMSDAY_LOCK_MESSAGE}`);
  }
  const providerDef = getProviderById(provider);
  const url = providerDef.getMovieUrl(tmdbId, {
    imdbId,
    preferImdb: options?.preferImdb,
    customParams: options?.customParams,
    autoPlay: options?.autoPlay ?? true,
    resumeSeconds: options?.resumeSeconds,
    disableContinuePrompt: options?.disableContinuePrompt ?? true,
    prioritizeServer: options?.prioritizeServer,
    isAnime: options?.isAnime,
    anilistId: options?.anilistId,
    vidyColor: options?.vidyColor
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
    prioritizeServer?: string;
    isAnime?: boolean;
    anilistId?: number;
    vidyColor?: string;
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
    disableContinuePrompt: options?.disableContinuePrompt ?? true,
    prioritizeServer: options?.prioritizeServer,
    isAnime: options?.isAnime,
    anilistId: options?.anilistId,
    vidyColor: options?.vidyColor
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
    const rawId = request.tmdbId !== undefined && request.tmdbId !== null ? String(request.tmdbId).trim() : '';
    const parsedId = Number(rawId);
    const resolvedId: number | string = Number.isInteger(parsedId) && parsedId > 0 ? parsedId : rawId;
    if (request.type === 'movie') {
      return buildMovieUrl(provider, resolvedId, request.imdbId);
    } else {
      return buildEpisodeUrl(
        provider,
        resolvedId,
        request.seasonNumber || 1,
        request.episodeNumber || 1,
        request.imdbId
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
    if (isAvengersDoomsday(request.tmdbId, request.title, request.imdbId, request.type)) {
      throw new Error(`AVENGERS_DOOMSDAY_LOCKED: ${AVENGERS_DOOMSDAY_LOCK_MESSAGE}`);
    }

    const validation = this.validateRequest(request);
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid playback request');
    }

    const providerId = request.provider || getDefaultProviderForContent(request.type).id;
    const providerDef = getProviderById(providerId);
    const embedUrl = this.getPlaybackUrl(request);
    const sessionId = `pb_${providerDef.id}_${request.type}_${request.tmdbId}_${request.seasonNumber || 1}_${request.episodeNumber || 1}_${Date.now()}`;

    const numericTmdb = Number(request.tmdbId);
    const hasNumericTmdb = Number.isInteger(numericTmdb) && numericTmdb > 0;
    const imdbStr =
      request.imdbId != null
        ? String(request.imdbId).trim()
        : /^tt\d+$/i.test(String(request.tmdbId || '').trim())
        ? String(request.tmdbId).trim().toLowerCase()
        : undefined;

    // Enforce server-side parental/age/title lock gate and register session with backend
    try {
      await api.createPlaybackSession({
        type: request.type,
        tmdbId: hasNumericTmdb ? numericTmdb : undefined,
        provider: providerDef.id,
        title: request.title != null ? String(request.title) : `${providerDef.name} Stream Session`,
        imdbId: imdbStr,
        seasonNumber: request.seasonNumber,
        episodeNumber: request.episodeNumber,
        agePolicy: request.agePolicy,
        overrideToken: request.overrideToken
      });
    } catch (err: any) {
      if (err?.status === 403 || err?.code === 'AGE_RESTRICTED' || err?.code === 'TITLE_LOCKED') {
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
      title: request.title != null ? String(request.title) : `${providerDef.name} Session`
    };
  }
}

export const playbackService = new ClientPlaybackService();
export { isApprovedProviderOrigin, getProviderById, getDefaultProvider, PLAYBACK_PROVIDERS };
