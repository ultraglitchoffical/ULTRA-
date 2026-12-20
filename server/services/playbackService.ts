// ULTRASTREAM Server-Side Playback Provider Architecture
// Dedicated Server-Side Playback Service aligned with src/services/playback/providerRegistry.ts

import { PlaybackProviderInfo } from '../../src/types/index';

export interface PlaybackRequest {
  type: 'movie' | 'tv';
  tmdbId?: number | string;
  imdbId?: string;
  preferImdb?: boolean;
  seasonNumber?: number;
  episodeNumber?: number;
  title?: string;
  provider?: string;
  autoplay?: boolean;
}

export interface PlaybackResult {
  provider: string;
  providerName: string;
  embedUrl: string;
  tmdbId?: number;
  imdbId?: string;
  type: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  title: string;
  sessionId: string;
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

export function isValidImdbId(id?: string | number | null): boolean {
  if (id === undefined || id === null) return false;
  return /^tt\d+$/i.test(String(id).trim());
}

function isValidPositiveInt(id?: string | number | null): boolean {
  if (id === undefined || id === null || id === '') return false;
  const parsed = Number(id);
  return Number.isInteger(parsed) && parsed > 0;
}

function requireTmdbId(req: PlaybackRequest, providerName: string): number {
  const parsed = Number(req.tmdbId);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Valid TMDB ID required for ${providerName}.`);
  }
  return parsed;
}

function requireSeasonEpisode(req: PlaybackRequest, providerName: string): { season: number; episode: number } {
  const season = Number(req.seasonNumber ?? 1);
  const episode = Number(req.episodeNumber ?? 1);
  if (!Number.isInteger(season) || season < 0) {
    throw new Error(`Valid season number required for ${providerName}.`);
  }
  if (!Number.isInteger(episode) || episode <= 0) {
    throw new Error(`Valid episode number required for ${providerName}.`);
  }
  return { season, episode };
}

function resolveTmdbOrImdb(req: PlaybackRequest, providerName: string): string {
  const rawPrimary = req.tmdbId !== undefined && req.tmdbId !== null ? String(req.tmdbId).trim() : '';
  if (req.preferImdb && isValidImdbId(req.imdbId)) {
    return String(req.imdbId).trim().toLowerCase();
  }
  if (isValidImdbId(rawPrimary)) {
    return rawPrimary.toLowerCase();
  }
  if (isValidPositiveInt(rawPrimary)) {
    return String(Number(rawPrimary));
  }
  if (isValidImdbId(req.imdbId)) {
    return String(req.imdbId).trim().toLowerCase();
  }
  throw new Error(`Valid TMDB ID or IMDb ID (tt...) required for ${providerName}.`);
}

function defaultCapabilities() {
  return {
    supportsIframeEmbed: true,
    supportsDirectStream: false,
    supportsEpisodeNavigation: true,
    supportsSubtitles: true,
    supportsCustomHeaders: false
  };
}

export interface IPlaybackProvider {
  getInfo(): PlaybackProviderInfo;
  getProviderName(): string;
  getMovieUrl(req: PlaybackRequest): string;
  getEpisodeUrl(req: PlaybackRequest): string;
  getPlaybackUrl(content: PlaybackRequest): string;
  validatePlaybackRequest(content: PlaybackRequest): { valid: boolean; error?: string };
  checkHealth(): Promise<{ status: 'operational' | 'degraded' | 'unavailable' | 'not_configured'; latencyMs: number; message: string }>;
}

abstract class BaseTmdbProvider implements IPlaybackProvider {
  abstract readonly id: string;
  abstract readonly name: string;
  abstract readonly baseUrl: string;
  protected readonly latencyMs: number = 12;
  protected readonly healthMessage: string = 'Provider responsive.';

  getProviderName(): string {
    return this.name;
  }

  getInfo(): PlaybackProviderInfo {
    return {
      id: this.id,
      name: this.name,
      version: '1.0.0',
      isConfigured: true,
      isOperational: true,
      baseUrl: this.baseUrl,
      capabilities: defaultCapabilities()
    };
  }

  abstract buildMovieUrl(tmdbId: number, req: PlaybackRequest): string;
  abstract buildEpisodeUrl(tmdbId: number, season: number, episode: number, req: PlaybackRequest): string;

  getMovieUrl(req: PlaybackRequest): string {
    return this.buildMovieUrl(requireTmdbId(req, this.name), req);
  }

  getEpisodeUrl(req: PlaybackRequest): string {
    const tmdbId = requireTmdbId(req, this.name);
    const { season, episode } = requireSeasonEpisode(req, this.name);
    return this.buildEpisodeUrl(tmdbId, season, episode, req);
  }

  validatePlaybackRequest(content: PlaybackRequest): { valid: boolean; error?: string } {
    if (!isValidPositiveInt(content.tmdbId)) {
      return { valid: false, error: `Valid TMDB ID required for ${this.name}.` };
    }
    if (content.type === 'tv') {
      const season = Number(content.seasonNumber ?? 1);
      const episode = Number(content.episodeNumber ?? 1);
      if (!Number.isInteger(season) || season < 0 || !Number.isInteger(episode) || episode <= 0) {
        return { valid: false, error: `Valid season and episode number required for ${this.name}.` };
      }
    }
    return { valid: true };
  }

  getPlaybackUrl(content: PlaybackRequest): string {
    return content.type === 'movie' ? this.getMovieUrl(content) : this.getEpisodeUrl(content);
  }

  async checkHealth() {
    return { status: 'operational' as const, latencyMs: this.latencyMs, message: this.healthMessage };
  }
}

export class CinezoServerProvider extends BaseTmdbProvider {
  readonly id = 'cinezo';
  readonly name = 'Cinezo';
  readonly baseUrl = 'https://player.cinezo.live';
  protected readonly latencyMs = 10;
  protected readonly healthMessage = 'Cinezo primary provider operational.';

  buildMovieUrl(tmdbId: number): string {
    return `${this.baseUrl}/embed/movie/${tmdbId}`;
  }

  buildEpisodeUrl(tmdbId: number, season: number, episode: number): string {
    return `${this.baseUrl}/embed/tv/${tmdbId}/${season}/${episode}`;
  }
}

export class CinesrcServerProvider extends BaseTmdbProvider {
  readonly id = 'cinesrc';
  readonly name = 'Cinesrc';
  readonly baseUrl = 'https://cinesrc.st';
  protected readonly latencyMs = 12;
  protected readonly healthMessage = 'Cinesrc alternative provider configured.';

  buildMovieUrl(tmdbId: number): string {
    return `${this.baseUrl}/embed/movie/${tmdbId}`;
  }

  buildEpisodeUrl(tmdbId: number, season: number, episode: number): string {
    return `${this.baseUrl}/embed/tv/${tmdbId}?s=${season}&e=${episode}`;
  }
}

export class VidyServerProvider extends BaseTmdbProvider {
  readonly id = 'vidy';
  readonly name = 'Vidy';
  readonly baseUrl = 'https://vidy.st';
  protected readonly latencyMs = 12;
  protected readonly healthMessage = 'Vidy responsive.';

  buildMovieUrl(tmdbId: number): string {
    return `${this.baseUrl}/movie/${tmdbId}`;
  }

  buildEpisodeUrl(tmdbId: number, season: number, episode: number): string {
    return `${this.baseUrl}/tv/${tmdbId}/${season}/${episode}`;
  }
}

export class VidZenServerProvider extends BaseTmdbProvider {
  readonly id = 'vidzen';
  readonly name = 'VidZen';
  readonly baseUrl = 'https://vidzen.fun';
  protected readonly latencyMs = 12;
  protected readonly healthMessage = 'VidZen responsive.';

  buildMovieUrl(tmdbId: number, req: PlaybackRequest): string {
    return `${this.baseUrl}/movie/${tmdbId}?autoPlay=${req.autoplay ?? true}`;
  }

  buildEpisodeUrl(tmdbId: number, season: number, episode: number, req: PlaybackRequest): string {
    return `${this.baseUrl}/tv/${tmdbId}/${season}/${episode}?autoPlay=${req.autoplay ?? true}`;
  }
}

export class APIPlayerServerProvider implements IPlaybackProvider {
  private readonly baseUrl = 'https://apiplayer.ru';

  getProviderName(): string {
    return 'APIPlayer';
  }

  getInfo(): PlaybackProviderInfo {
    return {
      id: 'apiplayer',
      name: 'APIPlayer',
      version: '1.0.0',
      isConfigured: true,
      isOperational: true,
      baseUrl: this.baseUrl,
      capabilities: defaultCapabilities()
    };
  }

  getMovieUrl(req: PlaybackRequest): string {
    const id = resolveTmdbOrImdb(req, 'APIPlayer');
    return `${this.baseUrl}/embed/movie/${encodeURIComponent(id)}`;
  }

  getEpisodeUrl(req: PlaybackRequest): string {
    const id = resolveTmdbOrImdb(req, 'APIPlayer');
    const { season, episode } = requireSeasonEpisode(req, 'APIPlayer');
    return `${this.baseUrl}/embed/tv/${encodeURIComponent(id)}/${season}/${episode}`;
  }

  validatePlaybackRequest(content: PlaybackRequest): { valid: boolean; error?: string } {
    if (!isValidPositiveInt(content.tmdbId) && !isValidImdbId(content.tmdbId) && !isValidImdbId(content.imdbId)) {
      return { valid: false, error: 'Valid TMDB ID or IMDb ID (tt...) required for APIPlayer.' };
    }
    return { valid: true };
  }

  getPlaybackUrl(content: PlaybackRequest): string {
    return content.type === 'movie' ? this.getMovieUrl(content) : this.getEpisodeUrl(content);
  }

  async checkHealth() {
    return { status: 'operational' as const, latencyMs: 13, message: 'APIPlayer responsive.' };
  }
}

export class YapgridServerProvider extends BaseTmdbProvider {
  readonly id = 'yapgrid';
  readonly name = 'Yapgrid';
  readonly baseUrl = 'https://yapgrid.com';
  protected readonly latencyMs = 13;
  protected readonly healthMessage = 'Yapgrid responsive.';

  buildMovieUrl(tmdbId: number, req: PlaybackRequest): string {
    return `${this.baseUrl}/embed/movie/${tmdbId}?autoplay=${req.autoplay === false ? 0 : 1}`;
  }

  buildEpisodeUrl(tmdbId: number, season: number, episode: number, req: PlaybackRequest): string {
    return `${this.baseUrl}/embed/tv/${tmdbId}/${season}/${episode}?autoplay=${req.autoplay === false ? 0 : 1}`;
  }
}

export class NxshaProvider extends BaseTmdbProvider {
  readonly id = 'nxsha';
  readonly name = 'NXSHA';
  readonly baseUrl: string;
  protected readonly latencyMs = 14;
  protected readonly healthMessage = 'NXSHA responsive.';

  constructor() {
    super();
    const raw = process.env.NXSHA_BASE_URL || 'https://nxsha.space';
    let sanitized = raw.trim().replace(/\/+$/, '');
    if (!sanitized.startsWith('http://') && !sanitized.startsWith('https://')) {
      sanitized = `https://${sanitized}`;
    }
    this.baseUrl = sanitized;
  }

  buildMovieUrl(tmdbId: number): string {
    return `${this.baseUrl}/embed/movie/${tmdbId}`;
  }

  buildEpisodeUrl(tmdbId: number, season: number, episode: number): string {
    return `${this.baseUrl}/embed/tv/${tmdbId}/${season}/${episode}`;
  }
}

export class VidFastProvider implements IPlaybackProvider {
  private readonly baseUrl = 'https://player.vidfast.vc';

  getProviderName(): string {
    return 'VidFast';
  }

  getInfo(): PlaybackProviderInfo {
    return {
      id: 'vidfast',
      name: 'VidFast',
      version: '1.0.0',
      isConfigured: true,
      isOperational: true,
      baseUrl: this.baseUrl,
      capabilities: defaultCapabilities()
    };
  }

  getMovieUrl(req: PlaybackRequest): string {
    const id = resolveTmdbOrImdb(req, 'VidFast');
    return `${this.baseUrl}/movie/${encodeURIComponent(id)}`;
  }

  getEpisodeUrl(req: PlaybackRequest): string {
    const id = resolveTmdbOrImdb(req, 'VidFast');
    const { season, episode } = requireSeasonEpisode(req, 'VidFast');
    return `${this.baseUrl}/tv/${encodeURIComponent(id)}/${season}/${episode}`;
  }

  validatePlaybackRequest(content: PlaybackRequest): { valid: boolean; error?: string } {
    if (!isValidPositiveInt(content.tmdbId) && !isValidImdbId(content.tmdbId) && !isValidImdbId(content.imdbId)) {
      return { valid: false, error: 'Valid TMDB ID or IMDb ID (tt...) required for VidFast.' };
    }
    if (content.type === 'tv') {
      const season = Number(content.seasonNumber ?? 1);
      const episode = Number(content.episodeNumber ?? 1);
      if (!Number.isInteger(season) || season < 0 || !Number.isInteger(episode) || episode <= 0) {
        return { valid: false, error: 'Valid season and episode number required for VidFast.' };
      }
    }
    return { valid: true };
  }

  getPlaybackUrl(content: PlaybackRequest): string {
    return content.type === 'movie' ? this.getMovieUrl(content) : this.getEpisodeUrl(content);
  }

  async checkHealth() {
    return { status: 'operational' as const, latencyMs: 12, message: 'VidFast responsive.' };
  }
}

export class CinemaOSProvider extends BaseTmdbProvider {
  readonly id = 'cinemaos';
  readonly name = 'CinemaOS';
  readonly baseUrl = 'https://cinemaos.tech';
  protected readonly latencyMs = 14;
  protected readonly healthMessage = 'CinemaOS responsive.';

  buildMovieUrl(tmdbId: number): string {
    return `${this.baseUrl}/player/${tmdbId}`;
  }

  buildEpisodeUrl(tmdbId: number, season: number, episode: number): string {
    return `${this.baseUrl}/player/${tmdbId}/${season}/${episode}`;
  }
}

export class VidRockProvider extends BaseTmdbProvider {
  readonly id = 'vidrock';
  readonly name = 'VidRock';
  readonly baseUrl = 'https://vidrock.net';
  protected readonly latencyMs = 13;
  protected readonly healthMessage = 'VidRock responsive.';

  buildMovieUrl(tmdbId: number): string {
    return `${this.baseUrl}/movie/${tmdbId}`;
  }

  buildEpisodeUrl(tmdbId: number, season: number, episode: number): string {
    return `${this.baseUrl}/tv/${tmdbId}/${season}/${episode}`;
  }
}

export class UltraPlayerProvider implements IPlaybackProvider {
  private readonly baseUrl = 'https://vidcore.io';

  getProviderName(): string {
    return 'ULTRAPLAYER';
  }

  getInfo(): PlaybackProviderInfo {
    return {
      id: 'ultraplayer',
      name: 'ULTRAPLAYER',
      version: '1.0.0',
      isConfigured: true,
      isOperational: true,
      baseUrl: this.baseUrl,
      capabilities: defaultCapabilities()
    };
  }

  private requireImdb(req: PlaybackRequest): string {
    if (isValidImdbId(req.imdbId)) return String(req.imdbId).trim().toLowerCase();
    if (isValidImdbId(req.tmdbId)) return String(req.tmdbId).trim().toLowerCase();
    throw new Error('A verified IMDb ID is required for ULTRAPLAYER.');
  }

  getMovieUrl(req: PlaybackRequest): string {
    return `${this.baseUrl}/movie/${encodeURIComponent(this.requireImdb(req))}`;
  }

  getEpisodeUrl(req: PlaybackRequest): string {
    const imdbId = this.requireImdb(req);
    const { season, episode } = requireSeasonEpisode(req, 'ULTRAPLAYER');
    return `${this.baseUrl}/tv/${encodeURIComponent(imdbId)}/${season}/${episode}`;
  }

  validatePlaybackRequest(content: PlaybackRequest): { valid: boolean; error?: string } {
    if (!isValidImdbId(content.imdbId) && !isValidImdbId(content.tmdbId)) {
      return { valid: false, error: 'A verified IMDb ID is required for ULTRAPLAYER.' };
    }
    return { valid: true };
  }

  getPlaybackUrl(content: PlaybackRequest): string {
    return content.type === 'movie' ? this.getMovieUrl(content) : this.getEpisodeUrl(content);
  }

  async checkHealth() {
    return { status: 'operational' as const, latencyMs: 15, message: 'ULTRAPLAYER responsive.' };
  }
}

const RETIRED_PROVIDER_IDS = new Set(['vidcore', 'moviesapi', 'vidspark', 'strigil']);

class PlaybackService {
  private providers: Map<string, IPlaybackProvider> = new Map();
  private defaultProvider: string = 'cinezo';

  constructor() {
    this.providers.set('cinezo', new CinezoServerProvider());
    this.providers.set('cinesrc', new CinesrcServerProvider());
    this.providers.set('vidy', new VidyServerProvider());
    this.providers.set('vidzen', new VidZenServerProvider());
    this.providers.set('apiplayer', new APIPlayerServerProvider());
    this.providers.set('yapgrid', new YapgridServerProvider());
    this.providers.set('nxsha', new NxshaProvider());
    this.providers.set('vidfast', new VidFastProvider());
    this.providers.set('cinemaos', new CinemaOSProvider());
    this.providers.set('vidrock', new VidRockProvider());
    this.providers.set('ultraplayer', new UltraPlayerProvider());
  }

  resolveProviderId(providerId: string | undefined, contentType: 'movie' | 'tv' = 'movie'): string {
    const fallback = contentType === 'tv' ? 'cinesrc' : this.defaultProvider;
    if (!providerId || typeof providerId !== 'string') return fallback;
    const normalized = providerId.trim().toLowerCase();
    if (!normalized || RETIRED_PROVIDER_IDS.has(normalized)) return fallback;
    if (
      normalized.includes('vidcore') ||
      normalized.includes('moviesapi') ||
      normalized.includes('vidspark') ||
      normalized.includes('strigil')
    ) {
      return fallback;
    }
    if (this.providers.has(normalized)) return normalized;
    return normalized;
  }

  getProviderName(providerId?: string): string {
    const resolved = this.resolveProviderId(providerId, 'movie');
    const provider = this.providers.get(resolved);
    return provider ? provider.getProviderName() : 'Unknown';
  }

  getProviders(): PlaybackProviderInfo[] {
    return Array.from(this.providers.values()).map(p => p.getInfo());
  }

  async getPlayback(req: PlaybackRequest): Promise<PlaybackResult> {
    if (isAvengersDoomsday(req.tmdbId, req.title, req.imdbId, req.type)) {
      throw new Error(`AVENGERS_DOOMSDAY_LOCKED: ${AVENGERS_DOOMSDAY_LOCK_MESSAGE}`);
    }

    const providerId = this.resolveProviderId(req.provider, req.type);
    const provider = this.providers.get(providerId);

    if (!provider) {
      throw new Error(`Provider "${providerId}" not found.`);
    }

    const validation = provider.validatePlaybackRequest(req);
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid playback request.');
    }

    const embedUrl = provider.getPlaybackUrl(req);
    const numericTmdb = isValidPositiveInt(req.tmdbId) ? Number(req.tmdbId) : undefined;
    const normalizedImdb = isValidImdbId(req.imdbId)
      ? String(req.imdbId).trim().toLowerCase()
      : isValidImdbId(req.tmdbId)
      ? String(req.tmdbId).trim().toLowerCase()
      : undefined;
    const idTag = numericTmdb ?? normalizedImdb ?? 'unknown';
    const sessionId = `pb_${providerId}_${req.type}_${idTag}_${req.seasonNumber || 1}_${req.episodeNumber || 1}_${Date.now()}`;

    return {
      provider: providerId,
      providerName: provider.getProviderName(),
      embedUrl,
      tmdbId: numericTmdb,
      imdbId: normalizedImdb,
      type: req.type,
      seasonNumber: req.seasonNumber,
      episodeNumber: req.episodeNumber,
      title: req.title || (req.type === 'movie' ? 'Movie' : 'TV Show'),
      sessionId
    };
  }

  async checkHealth() {
    return this.providers.get(this.defaultProvider)!.checkHealth();
  }
}

export const playbackService = new PlaybackService();
