import { PlaybackRequest, PlaybackValidationResult } from './playbackTypes';
import { vidZenProvider, getVidZenMovieUrl, getVidZenTVUrl } from './VidZenProvider';
import { cinezoProvider, getCinezoMovieUrl, getCinezoTVUrl, CinezoParams } from './CinezoProvider';
import { cinesrcProvider, getCinesrcMovieUrl, getCinesrcTVUrl } from './CinesrcProvider';
import {
  vidyProvider,
  getVidyMovieUrl,
  getVidyTVUrl,
  getVidyAnimeUrl,
  VIDY_PERMISSIONS_POLICY,
  VIDY_ALLOWED_HOSTS
} from './VidyProvider';
import { apiPlayerProvider, getAPIPlayerMovieUrl, getAPIPlayerTVUrl } from './APIPlayerProvider';
import { yapgridProvider, getYapgridMovieUrl, getYapgridTVUrl } from './YapgridProvider';
import { nxshaProvider } from './NxshaProvider';
import { vidFastProvider, getVidFastMovieUrl, getVidFastTVUrl } from './VidFastProvider';
import { cinemaOSProvider, getCinemaOSMovieUrl, getCinemaOSTVUrl } from './CinemaOSProvider';
import { vidRockProvider, getVidRockMovieUrl, getVidRockTVUrl } from './VidRockProvider';
import { ultraPlayerProvider } from './UltraPlayerProvider';

export type ProviderTier = 'primary' | 'alternative';

export interface ProviderDefinition {
  id: string;
  name: string;
  priority: number;
  tier: ProviderTier;
  badge: string;
  quality: string;
  desc: string;
  baseUrl: string;
  allowedHosts: string[];
  sandboxEnabled: boolean;
  sandboxTokens: string;
  permissionsPolicy: string;
  autoplayBehavior: 'param' | 'native' | 'optional';
  supportedContentTypes: ('movie' | 'tv')[];
  idType: 'tmdb' | 'imdb' | 'tmdb-or-imdb';
  getMovieUrl: (tmdbId: number | string, options?: any) => string;
  getEpisodeUrl: (tmdbId: number | string, season: number | string, episode: number | string, options?: any) => string;
  validateRequest: (req: PlaybackRequest) => PlaybackValidationResult;
}

export const SECURE_SANDBOX_TOKENS = 'allow-scripts allow-same-origin allow-forms allow-presentation';
export const STANDARD_PERMISSIONS_POLICY = 'autoplay; fullscreen; picture-in-picture; encrypted-media; accelerometer; gyroscope';

/**
 * Authoritative ULTRA+ Provider Registry (Strict Priority Order):
 * 1. Cinezo (Primary 4K-capable movie default, Sandboxed)
 * 2. Cinesrc (Secondary / Alternative movie provider, Default TV provider)
 * 3. Vidy (Alternative, Unsandboxed — Movies, TV & AniList-backed Anime)
 * 4. VidZen (Alternative)
 * 5. APIPlayer (Alternative)
 * 6. Yapgrid (Alternative)
 * 7. NXSHA (Alternative, Sandboxed)
 * 8. VidFast (Alternative, Unsandboxed — TMDB & IMDb on player.vidfast.vc)
 * 9. CinemaOS (Alternative, Unsandboxed)
 * 10. VidRock (Alternative, Unsandboxed)
 * 11. ULTRAPLAYER (Alternative, Unsandboxed)
 */
export const PLAYBACK_PROVIDERS: ProviderDefinition[] = ([
  {
    id: 'cinezo',
    name: 'Cinezo',
    priority: 1,
    tier: ('primary' as ProviderTier),
    badge: 'Primary',
    quality: '4K UHD',
    desc: 'Primary 4K-capable movie stream with verified sandboxed playback',
    baseUrl: 'https://player.cinezo.live',
    allowedHosts: ['player.cinezo.live', 'cinezo.live', 'www.cinezo.live'],
    sandboxEnabled: true,
    sandboxTokens: SECURE_SANDBOX_TOKENS,
    permissionsPolicy: STANDARD_PERMISSIONS_POLICY,
    autoplayBehavior: 'optional',
    supportedContentTypes: ['movie', 'tv'],
    idType: 'tmdb',
    getMovieUrl: (tmdbId, options) => getCinezoMovieUrl(tmdbId, options?.customParams),
    getEpisodeUrl: (tmdbId, season, episode, options) => getCinezoTVUrl(tmdbId, season, episode, options?.customParams),
    validateRequest: (req) => cinezoProvider.validatePlaybackRequest(req)
  },
  {
    id: 'cinesrc',
    name: 'Cinesrc',
    priority: 2,
    tier: ('alternative' as ProviderTier),
    badge: 'Alternative',
    quality: '1080p',
    desc: 'Secondary alternative movie stream & default TV stream',
    baseUrl: 'https://cinesrc.st',
    allowedHosts: ['cinesrc.st', 'www.cinesrc.st'],
    sandboxEnabled: true,
    sandboxTokens: SECURE_SANDBOX_TOKENS,
    permissionsPolicy: STANDARD_PERMISSIONS_POLICY,
    autoplayBehavior: 'param',
    supportedContentTypes: ['movie', 'tv'],
    idType: 'tmdb',
    getMovieUrl: (tmdbId, options) => getCinesrcMovieUrl(tmdbId, options ? { autoplay: options.autoPlay ?? true, resumeSeconds: options.resumeSeconds, disableContinuePrompt: options.disableContinuePrompt ?? true, prioritizeServer: options.prioritizeServer } : undefined),
    getEpisodeUrl: (tmdbId, season, episode, options) => getCinesrcTVUrl(tmdbId, season, episode, options ? { autoplay: options.autoPlay ?? true, autonext: options.autoNext ?? true, resumeSeconds: options.resumeSeconds, disableContinuePrompt: options.disableContinuePrompt ?? true, prioritizeServer: options.prioritizeServer } : undefined),
    validateRequest: (req) => cinesrcProvider.validatePlaybackRequest(req)
  },
  {
    id: 'vidy',
    name: 'Vidy',
    priority: 3,
    tier: ('alternative' as ProviderTier),
    badge: 'Alternative',
    quality: '1080p',
    desc: 'Unsandboxed stream for movies, TV series, and AniList-verified anime',
    baseUrl: 'https://vidy.st',
    allowedHosts: [...VIDY_ALLOWED_HOSTS],
    sandboxEnabled: false,
    sandboxTokens: '',
    permissionsPolicy: VIDY_PERMISSIONS_POLICY,
    autoplayBehavior: 'param',
    supportedContentTypes: ['movie', 'tv'],
    idType: 'tmdb',
    getMovieUrl: (tmdbId, options) => {
      if (options?.isAnime) {
        if (!options?.anilistId) {
          throw new Error('Verified AniList ID required for Vidy anime playback.');
        }
        return getVidyAnimeUrl(options.anilistId, 1, {
          color: options.vidyColor,
          progress: options.resumeSeconds,
          autoplay: options.autoPlay ?? true,
          isMovie: true
        });
      }
      return getVidyMovieUrl(tmdbId, {
        color: options?.vidyColor,
        progress: options?.resumeSeconds,
        autoplay: options?.autoPlay ?? true
      });
    },
    getEpisodeUrl: (tmdbId, season, episode, options) => {
      if (options?.isAnime) {
        if (!options?.anilistId) {
          throw new Error('Verified AniList ID required for Vidy anime playback.');
        }
        return getVidyAnimeUrl(options.anilistId, episode, {
          color: options.vidyColor,
          progress: options.resumeSeconds,
          autoplay: options.autoPlay ?? true,
          nextEpisode: true,
          episodeSelector: true,
          autoplayNextEpisode: options.autoNext ?? true
        });
      }
      return getVidyTVUrl(tmdbId, season, episode, {
        color: options?.vidyColor,
        progress: options?.resumeSeconds,
        autoplay: options?.autoPlay ?? true,
        nextEpisode: true,
        episodeSelector: true,
        autoplayNextEpisode: options?.autoNext ?? true
      });
    },
    validateRequest: (req) => vidyProvider.validatePlaybackRequest(req)
  },
  {
    id: 'vidzen',
    name: 'VidZen',
    priority: 4,
    tier: ('alternative' as ProviderTier),
    badge: 'Alternative',
    quality: '1080p',
    desc: 'Alternative stream with verified sandboxed playback',
    baseUrl: 'https://vidzen.fun',
    allowedHosts: ['vidzen.fun', 'www.vidzen.fun'],
    sandboxEnabled: true,
    sandboxTokens: SECURE_SANDBOX_TOKENS,
    permissionsPolicy: STANDARD_PERMISSIONS_POLICY,
    autoplayBehavior: 'param',
    supportedContentTypes: ['movie', 'tv'],
    idType: 'tmdb',
    getMovieUrl: (tmdbId, options) => getVidZenMovieUrl(tmdbId, options?.autoPlay ?? true),
    getEpisodeUrl: (tmdbId, season, episode, options) => getVidZenTVUrl(tmdbId, season, episode, options?.autoPlay ?? true),
    validateRequest: (req) => vidZenProvider.validatePlaybackRequest(req)
  },
  {
    id: 'apiplayer',
    name: 'APIPlayer',
    priority: 5,
    tier: ('alternative' as ProviderTier),
    badge: 'Alternative',
    quality: '1080p',
    desc: 'Alternative multi-source player (TMDB/IMDb)',
    baseUrl: 'https://apiplayer.ru',
    allowedHosts: ['apiplayer.ru', 'www.apiplayer.ru'],
    sandboxEnabled: true,
    sandboxTokens: SECURE_SANDBOX_TOKENS,
    permissionsPolicy: STANDARD_PERMISSIONS_POLICY,
    autoplayBehavior: 'param',
    supportedContentTypes: ['movie', 'tv'],
    idType: 'tmdb',
    getMovieUrl: (tmdbId, options) => getAPIPlayerMovieUrl(tmdbId, options?.imdbId, options?.preferImdb),
    getEpisodeUrl: (tmdbId, season, episode, options) => getAPIPlayerTVUrl(tmdbId, season, episode, options?.imdbId, options?.preferImdb),
    validateRequest: (req) => apiPlayerProvider.validatePlaybackRequest(req)
  },
  {
    id: 'yapgrid',
    name: 'Yapgrid',
    priority: 6,
    tier: ('alternative' as ProviderTier),
    badge: 'Alternative',
    quality: '1080p',
    desc: 'Alternative stream with autoplay support',
    baseUrl: 'https://yapgrid.com',
    allowedHosts: ['yapgrid.com', 'www.yapgrid.com'],
    sandboxEnabled: true,
    sandboxTokens: SECURE_SANDBOX_TOKENS,
    permissionsPolicy: STANDARD_PERMISSIONS_POLICY,
    autoplayBehavior: 'param',
    supportedContentTypes: ['movie', 'tv'],
    idType: 'tmdb',
    getMovieUrl: (tmdbId, options) => getYapgridMovieUrl(tmdbId, options?.autoplay ?? true),
    getEpisodeUrl: (tmdbId, season, episode, options) => getYapgridTVUrl(tmdbId, season, episode, options?.autoplay ?? true),
    validateRequest: (req) => yapgridProvider.validatePlaybackRequest(req)
  },
  {
    id: 'nxsha',
    name: 'NXSHA',
    priority: 7,
    tier: ('alternative' as ProviderTier),
    badge: 'Alternative',
    quality: '720p/1080p',
    desc: 'Shielded fallback mirror',
    baseUrl: 'https://nxsha.space',
    allowedHosts: ['nxsha.space', 'www.nxsha.space'],
    sandboxEnabled: true,
    sandboxTokens: SECURE_SANDBOX_TOKENS,
    permissionsPolicy: STANDARD_PERMISSIONS_POLICY,
    autoplayBehavior: 'param',
    supportedContentTypes: ['movie', 'tv'],
    idType: 'tmdb',
    getMovieUrl: (tmdbId) => nxshaProvider.getMovieUrl(Number(tmdbId)),
    getEpisodeUrl: (tmdbId, season, episode) => nxshaProvider.getEpisodeUrl(Number(tmdbId), Number(season), Number(episode)),
    validateRequest: (req) => nxshaProvider.validatePlaybackRequest(req)
  },
  {
    id: 'vidfast',
    name: 'VidFast',
    priority: 8,
    tier: ('alternative' as ProviderTier),
    badge: 'Alternative',
    quality: '1080p',
    desc: 'Fast alternative stream (Unsandboxed, TMDB/IMDb)',
    baseUrl: 'https://player.vidfast.vc',
    allowedHosts: ['player.vidfast.vc', 'vidfast.vc', 'www.vidfast.vc'],
    sandboxEnabled: false,
    sandboxTokens: '',
    permissionsPolicy: STANDARD_PERMISSIONS_POLICY,
    autoplayBehavior: 'param',
    supportedContentTypes: ['movie', 'tv'],
    idType: 'tmdb-or-imdb',
    getMovieUrl: (tmdbId, options) => getVidFastMovieUrl(tmdbId, options?.imdbId, options?.preferImdb),
    getEpisodeUrl: (tmdbId, season, episode, options) =>
      getVidFastTVUrl(tmdbId, season, episode, options?.imdbId, options?.preferImdb),
    validateRequest: (req) => vidFastProvider.validatePlaybackRequest(req)
  },
  {
    id: 'cinemaos',
    name: 'CinemaOS',
    priority: 9,
    tier: ('alternative' as ProviderTier),
    badge: 'Alternative',
    quality: '1080p',
    desc: 'Alternative stream provider (Unsandboxed)',
    baseUrl: 'https://cinemaos.tech',
    allowedHosts: ['cinemaos.tech', 'www.cinemaos.tech'],
    sandboxEnabled: false,
    sandboxTokens: '',
    permissionsPolicy: STANDARD_PERMISSIONS_POLICY,
    autoplayBehavior: 'param',
    supportedContentTypes: ['movie', 'tv'],
    idType: 'tmdb',
    getMovieUrl: (tmdbId) => getCinemaOSMovieUrl(tmdbId),
    getEpisodeUrl: (tmdbId, season, episode) => getCinemaOSTVUrl(tmdbId, season, episode),
    validateRequest: (req) => cinemaOSProvider.validatePlaybackRequest(req)
  },
  {
    id: 'vidrock',
    name: 'VidRock',
    priority: 10,
    tier: ('alternative' as ProviderTier),
    badge: 'Alternative',
    quality: '1080p',
    desc: 'High stability stream (Unsandboxed)',
    baseUrl: 'https://vidrock.net',
    allowedHosts: ['vidrock.net', 'www.vidrock.net'],
    sandboxEnabled: false,
    sandboxTokens: '',
    permissionsPolicy: STANDARD_PERMISSIONS_POLICY,
    autoplayBehavior: 'param',
    supportedContentTypes: ['movie', 'tv'],
    idType: 'tmdb',
    getMovieUrl: (tmdbId) => getVidRockMovieUrl(tmdbId),
    getEpisodeUrl: (tmdbId, season, episode) => getVidRockTVUrl(tmdbId, season, episode),
    validateRequest: (req) => vidRockProvider.validatePlaybackRequest(req)
  },
  {
    id: 'ultraplayer',
    name: 'ULTRAPLAYER',
    priority: 11,
    tier: ('alternative' as ProviderTier),
    badge: 'IMDb',
    quality: '1080p',
    desc: 'IMDb verified source (Unsandboxed)',
    baseUrl: 'https://vidcore.io',
    allowedHosts: ['vidcore.io', 'www.vidcore.io'],
    sandboxEnabled: false,
    sandboxTokens: '',
    permissionsPolicy: STANDARD_PERMISSIONS_POLICY,
    autoplayBehavior: 'param',
    supportedContentTypes: ['movie', 'tv'],
    idType: 'tmdb',
    getMovieUrl: (_tmdbId, options) => {
      if (!options?.imdbId) throw new Error('ULTRAPLAYER requires a verified IMDb ID.');
      return ultraPlayerProvider.getMovieUrl(options.imdbId);
    },
    getEpisodeUrl: (_tmdbId, season, episode, options) => {
      if (!options?.imdbId) throw new Error('ULTRAPLAYER requires a verified IMDb ID.');
      return ultraPlayerProvider.getEpisodeUrl(options.imdbId, Number(season), Number(episode));
    },
    validateRequest: (req) => ultraPlayerProvider.validatePlaybackRequest(req)
  }

] as ProviderDefinition[]).sort((a, b) => a.priority - b.priority);

export const ALL_ALLOWED_ORIGIN_HOSTS: string[] = [
  ...Array.from(new Set(PLAYBACK_PROVIDERS.flatMap((p) => p.allowedHosts))),
  'localhost'
];

/**
 * Validates an embed URL against approved provider origins
 */
export function isApprovedProviderOrigin(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const hostname = parsed.hostname.toLowerCase();
    return ALL_ALLOWED_ORIGIN_HOSTS.some(
      (host) => hostname === host || hostname.endsWith(`.${host}`)
    );
  } catch {
    return false;
  }
}

/**
 * Returns provider definition by ID or aliases
 */
export function getProviderById(providerId?: string): ProviderDefinition {
  const normalized = (providerId || 'cinezo').toLowerCase();
  const direct = PLAYBACK_PROVIDERS.find((p) => p.id === normalized);
  if (direct) return direct;

  // Retired fallbacks
  if (
    normalized.includes('vidspark') ||
    normalized.includes('strigil') ||
    normalized.includes('moviesapi') ||
    normalized.includes('vidcore')
  ) {
    return PLAYBACK_PROVIDERS[0]; // fallback to Cinezo primary
  }

  // Handle aliases
  const findById = (id: string) => PLAYBACK_PROVIDERS.find((p) => p.id === id) || PLAYBACK_PROVIDERS[0];
  if (normalized.includes('cinezo')) return findById('cinezo');
  if (normalized.includes('cinesrc')) return findById('cinesrc');
  if (normalized.includes('vidy')) return findById('vidy');
  if (normalized.includes('vidzen')) return findById('vidzen');
  if (normalized.includes('apiplayer')) return findById('apiplayer');
  if (normalized.includes('yapgrid')) return findById('yapgrid');
  if (normalized.includes('nxsha')) return findById('nxsha');
  if (normalized.includes('vidfast')) return findById('vidfast');
  if (normalized.includes('cinemaos')) return findById('cinemaos');
  if (normalized.includes('vidrock')) return findById('vidrock');
  if (normalized.includes('ultraplayer')) return findById('ultraplayer');

  // Default to Cinezo Primary
  return PLAYBACK_PROVIDERS[0];
}

/**
 * Default Primary Provider (Cinezo for movies)
 */
export function getDefaultProvider(): ProviderDefinition {
  return PLAYBACK_PROVIDERS[0]; // Cinezo
}

/**
 * Content-type aware default provider:
 * - Movies default to Cinezo (primary 4K-capable movie provider)
 * - TV shows preserve existing TV configuration (Cinesrc)
 */
export function getDefaultProviderForContent(type: 'movie' | 'tv'): ProviderDefinition {
  if (type === 'tv') {
    return getProviderById('cinesrc');
  }
  return getProviderById('cinezo');
}

/**
 * Formatted provider list for UI components
 */
export function getProvidersListForUI() {
  return PLAYBACK_PROVIDERS.map((p) => ({
    id: p.id,
    name: p.name,
    badge: p.badge,
    quality: p.quality,
    desc: p.desc,
    tier: p.tier,
    priority: p.priority,
    sandboxEnabled: p.sandboxEnabled
  }));
}

/**
 * Calculates next fallback provider in prioritized sequence
 */
export function getNextFallbackProvider(currentProviderId: string): string {
  const current = getProviderById(currentProviderId);
  const currentIndex = PLAYBACK_PROVIDERS.findIndex((p) => p.id === current.id);
  if (currentIndex >= 0 && currentIndex < PLAYBACK_PROVIDERS.length - 1) {
    return PLAYBACK_PROVIDERS[currentIndex + 1].id;
  }
  return PLAYBACK_PROVIDERS[0].id; // Loop back to primary (Cinezo)
}
