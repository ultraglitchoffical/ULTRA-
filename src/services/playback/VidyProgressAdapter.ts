/**
 * Vidy.st (https://vidy.st / https://www.vidy.st) postMessage Watch Progress Adapter
 *
 * Verified live behavior on https://www.vidy.st:
 * - https://vidy.st/* redirects 307/308 to https://www.vidy.st/*, so accepted message origins
 *   MUST include both `https://vidy.st` and `https://www.vidy.st`.
 * - Outbound `window.parent.postMessage` messages may be JSON-stringified OR plain objects:
 *   1. `PLAYER_EVENT`:
 *      - Wrapper `{ type: 'PLAYER_EVENT', data: { event, currentTime | timestamp, duration, id, mediaType | type, season, episode } }`
 *      - Or flat `{ event: 'timeupdate' | 'play' | 'pause' | 'ended', currentTime | timestamp, duration }`
 *   2. `MEDIA_DATA`:
 *      - `{ type: 'MEDIA_DATA', data: "<JSON stringified localStorage map>" }` (or object)
 *      - Dictionary keys follow `movie-{tmdbId}`, `tv-{tmdbId}`, and `anime-{anilistId}` with:
 *        - `progress: { watched: number, duration: number }`
 *        - `last_season_watched` / `last_episode_watched` (TV) or `last_episode_watched` (Anime)
 *
 * Security & Integrity Guarantees:
 * - Strictly checks origin against `https://vidy.st` / `https://www.vidy.st` AND `event.source === iframe.contentWindow`.
 * - For `MEDIA_DATA` dictionary payloads, looks up ONLY the key matching the active session
 *   (`movie-${tmdbId}`, `tv-${tmdbId}`, or `anime-${anilistId}`) and ignores unrelated history entries.
 * - Always stores ULTRA+ progress under the title's ULTRA+ TMDB ID + season/episode even when Vidy
 *   plays an anime route using its AniList ID!
 * - Protects saved resume positions against initial `<5s` startup/buffering events before playback starts.
 */

export const VIDY_ALLOWED_ORIGINS = ['https://vidy.st', 'https://www.vidy.st'] as const;

export type VidyRouteMediaType = 'movie' | 'tv' | 'anime';
export type VidyPlayerEventName = 'play' | 'pause' | 'ended' | 'timeupdate' | 'seeked';

export interface VidyProgressCheckpoint {
  tmdbId: number;
  type: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  anilistId?: number;
  currentTime: number;
  duration: number;
  explicitEnded?: boolean;
  reason:
    | 'interval'
    | 'pause'
    | 'seeked'
    | 'ended'
    | 'visibility_hidden'
    | 'pagehide'
    | 'beforeunload'
    | 'unmount'
    | 'episode_switch';
}

export interface VidyEpisodeChangePayload {
  season: number;
  episode: number;
}

export interface VidyAdapterOptions {
  tmdbId: number;
  type: 'movie' | 'tv';
  vidyMediaType: VidyRouteMediaType;
  anilistId?: number;
  seasonNumber?: number;
  episodeNumber?: number;
  getIframeElement: () => HTMLIFrameElement | null;
  priorSavedPositionSeconds?: number;
  checkpointIntervalMs?: number;
  onCheckpoint: (checkpoint: VidyProgressCheckpoint) => void;
  onEpisodeChange?: (payload: VidyEpisodeChangePayload) => void;
}

const VALID_VIDY_EVENTS = new Set<VidyPlayerEventName>([
  'play',
  'pause',
  'ended',
  'timeupdate',
  'seeked'
]);

function safeParseJsonIfNeeded(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

export class VidyProgressAdapter {
  private options: VidyAdapterOptions;
  private destroyed = false;
  private isPlaying = false;
  private hasPlayedInSession = false;
  private hasExplicitSeek = false;
  private currentTime = 0;
  private duration = 0;
  private lastSavedAtMs = 0;
  private lastSavedPosition = -1;

  constructor(options: VidyAdapterOptions) {
    this.options = { ...options };

    if (typeof window !== 'undefined') {
      window.addEventListener('message', this.handleWindowMessage);
      window.addEventListener('pagehide', this.handlePageHide);
      window.addEventListener('beforeunload', this.handleBeforeUnload);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  public updateActiveEpisode(
    seasonNumber: number,
    episodeNumber: number,
    resetProgressState = true
  ): void {
    if (this.destroyed || this.options.type !== 'tv') return;
    if (!Number.isInteger(seasonNumber) || seasonNumber < 0) return;
    if (!Number.isInteger(episodeNumber) || episodeNumber <= 0) return;

    const prevSeason = this.options.seasonNumber ?? 1;
    const prevEpisode = this.options.episodeNumber ?? 1;
    if (prevSeason === seasonNumber && prevEpisode === episodeNumber) {
      return;
    }

    if (this.hasMeaningfulSessionPlayback()) {
      this.emitCheckpoint('episode_switch', false, true);
    }

    this.options.seasonNumber = seasonNumber;
    this.options.episodeNumber = episodeNumber;

    if (resetProgressState) {
      this.resetSessionState();
    }
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.flushImmediate('unmount');
    this.destroyed = true;

    if (typeof window !== 'undefined') {
      window.removeEventListener('message', this.handleWindowMessage);
      window.removeEventListener('pagehide', this.handlePageHide);
      window.removeEventListener('beforeunload', this.handleBeforeUnload);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  public flushImmediate(reason: VidyProgressCheckpoint['reason']): void {
    if (this.destroyed) return;
    if (!this.hasMeaningfulSessionPlayback()) return;
    this.emitCheckpoint(reason, false, true);
  }

  /**
   * Exposed for deterministic message-handling verification as well as live window events.
   */
  public processParsedMessage(rawPayload: unknown): void {
    if (this.destroyed) return;

    const payload = safeParseJsonIfNeeded(rawPayload);
    if (!payload || typeof payload !== 'object') return;
    const obj = payload as Record<string, unknown>;

    if (obj.type === 'PLAYER_EVENT') {
      this.handlePlayerEvent(obj.data);
    } else if (obj.type === 'MEDIA_DATA') {
      this.handleMediaData(obj.data);
    } else if (typeof obj.event === 'string' && VALID_VIDY_EVENTS.has(obj.event as VidyPlayerEventName)) {
      // Documented flat PLAYER_EVENT shape fallback
      this.handlePlayerEvent(obj);
    }
  }

  private getExpectedVidyId(): number {
    if (this.options.vidyMediaType === 'anime' && this.options.anilistId) {
      return this.options.anilistId;
    }
    return this.options.tmdbId;
  }

  private getExpectedMediaDataKey(): string {
    return `${this.options.vidyMediaType}-${this.getExpectedVidyId()}`;
  }

  private resetSessionState(): void {
    this.isPlaying = false;
    this.hasPlayedInSession = false;
    this.hasExplicitSeek = false;
    this.currentTime = 0;
    this.duration = 0;
    this.lastSavedAtMs = 0;
    this.lastSavedPosition = -1;
  }

  private hasMeaningfulSessionPlayback(): boolean {
    if (!this.hasPlayedInSession && !this.hasExplicitSeek) {
      return false;
    }
    const prior = this.options.priorSavedPositionSeconds ?? 0;
    if (prior >= 5 && this.currentTime < 5 && !this.hasExplicitSeek) {
      return false;
    }
    return this.currentTime >= 2 || (this.hasExplicitSeek && this.currentTime >= 0);
  }

  private handlePageHide = (): void => {
    this.flushImmediate('pagehide');
  };

  private handleBeforeUnload = (): void => {
    this.flushImmediate('beforeunload');
  };

  private handleVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      this.flushImmediate('visibility_hidden');
    }
  };

  private isAllowedOrigin(origin: string): boolean {
    return (VIDY_ALLOWED_ORIGINS as readonly string[]).includes(origin);
  }

  private handleWindowMessage = (event: MessageEvent): void => {
    if (this.destroyed) return;
    if (!this.isAllowedOrigin(event.origin)) return;

    const iframe = this.options.getIframeElement();
    if (!iframe || !iframe.contentWindow || event.source !== iframe.contentWindow) return;

    this.processParsedMessage(event.data);
  };

  private matchesExpectedMediaIdentity(rawId: unknown, rawMediaType: unknown): boolean {
    const expectedId = this.getExpectedVidyId();

    if (rawId !== undefined && rawId !== null && String(rawId).trim() !== '') {
      const parsedId = Number(rawId);
      if (!Number.isInteger(parsedId) || parsedId !== expectedId) {
        return false;
      }
    }

    if (typeof rawMediaType === 'string' && rawMediaType.trim()) {
      const normType = rawMediaType.trim().toLowerCase();
      if (normType !== this.options.vidyMediaType) {
        return false;
      }
    }

    return true;
  }

  private handlePlayerEvent(rawData: unknown): void {
    const parsed = safeParseJsonIfNeeded(rawData);
    if (!parsed || typeof parsed !== 'object') return;
    const data = parsed as Record<string, unknown>;

    const eventName = data.event;
    if (typeof eventName !== 'string' || !VALID_VIDY_EVENTS.has(eventName as VidyPlayerEventName)) {
      return;
    }

    const incomingId = data.id ?? data.tmdbId;
    const incomingMediaType = data.mediaType ?? data.type;
    if (!this.matchesExpectedMediaIdentity(incomingId, incomingMediaType)) {
      return;
    }

    // Detect internal TV / Anime episode switches when Vidy advances via nextEpisode/episodeSelector
    if (this.options.type === 'tv') {
      if (this.options.vidyMediaType === 'anime') {
        // In Vidy's /anime route, `season` equals `episode` — keep TMDB season intact and sync episode only
        this.syncIncomingEpisodeIfChanged(this.options.seasonNumber ?? 1, data.episode);
      } else {
        this.syncIncomingEpisodeIfChanged(data.season, data.episode);
      }
    }

    // Vidy emits `currentTime` in 122 chunk OR `timestamp` in 5114 chunk
    const rawTimeCandidate =
      data.currentTime !== undefined && data.currentTime !== null ? data.currentTime : data.timestamp;
    const rawCurrentTime = Number(rawTimeCandidate);
    if (!Number.isFinite(rawCurrentTime) || rawCurrentTime < 0) {
      return;
    }

    const rawDuration = data.duration !== undefined && data.duration !== null ? Number(data.duration) : 0;

    switch (eventName as VidyPlayerEventName) {
      case 'play': {
        this.isPlaying = true;
        this.hasPlayedInSession = true;
        this.updateTimestamps(rawCurrentTime, rawDuration);
        break;
      }

      case 'pause': {
        this.isPlaying = false;
        this.updateTimestamps(rawCurrentTime, rawDuration);
        if (this.hasMeaningfulSessionPlayback()) {
          this.emitCheckpoint('pause', false, true);
        }
        break;
      }

      case 'seeked': {
        this.hasPlayedInSession = true;
        this.hasExplicitSeek = true;
        this.updateTimestamps(rawCurrentTime, rawDuration);
        this.emitCheckpoint('seeked', false, true);
        break;
      }

      case 'timeupdate': {
        this.isPlaying = true;
        this.hasPlayedInSession = true;
        this.updateTimestamps(rawCurrentTime, rawDuration);
        this.maybeEmitIntervalCheckpoint();
        break;
      }

      case 'ended': {
        this.isPlaying = false;
        this.hasPlayedInSession = true;
        this.updateTimestamps(rawCurrentTime, rawDuration);
        if (this.duration > 0) {
          this.currentTime = this.duration;
        }
        this.emitCheckpoint('ended', true, true);
        break;
      }
    }
  }

  private handleMediaData(rawData: unknown): void {
    const parsed = safeParseJsonIfNeeded(rawData);
    if (!parsed || typeof parsed !== 'object') return;
    const obj = parsed as Record<string, unknown>;

    // Extract active item from Vidy's full localStorage dictionary (keyed by movie-id / tv-id / anime-id)
    // OR support direct single-entry object format
    const expectedKey = this.getExpectedMediaDataKey();
    let entry: Record<string, unknown> | null = null;

    if (obj[expectedKey] && typeof obj[expectedKey] === 'object') {
      entry = obj[expectedKey] as Record<string, unknown>;
    } else if ('progress' in obj && ('id' in obj || 'type' in obj)) {
      entry = obj;
    } else {
      // Dictionary didn't contain an entry for the active playback session — ignore unrelated history entries
      return;
    }

    if (!entry || !this.matchesExpectedMediaIdentity(entry.id, entry.type)) {
      return;
    }

    if (this.options.type === 'tv') {
      if (this.options.vidyMediaType === 'anime') {
        this.syncIncomingEpisodeIfChanged(
          this.options.seasonNumber ?? 1,
          entry.last_episode_watched
        );
      } else {
        this.syncIncomingEpisodeIfChanged(
          entry.last_season_watched,
          entry.last_episode_watched
        );
      }
    }

    const progressObj = entry.progress;
    if (!progressObj || typeof progressObj !== 'object') return;

    const watched = Number((progressObj as Record<string, unknown>).watched);
    const rawDur = Number((progressObj as Record<string, unknown>).duration);
    if (!Number.isFinite(watched) || watched < 0) return;

    if (watched >= 1) {
      this.hasPlayedInSession = true;
    }

    if (!this.hasPlayedInSession && !this.hasExplicitSeek) {
      return;
    }

    this.updateTimestamps(watched, rawDur);
    if (this.isPlaying || watched >= 5) {
      this.maybeEmitIntervalCheckpoint();
    }
  }

  private syncIncomingEpisodeIfChanged(rawSeason: unknown, rawEpisode: unknown): void {
    if (this.options.type !== 'tv') return;
    if (rawSeason === undefined || rawSeason === null || rawEpisode === undefined || rawEpisode === null) {
      return;
    }
    const season = Number(rawSeason);
    const episode = Number(rawEpisode);
    if (!Number.isInteger(season) || season < 0 || !Number.isInteger(episode) || episode <= 0) {
      return;
    }

    const activeSeason = this.options.seasonNumber ?? 1;
    const activeEpisode = this.options.episodeNumber ?? 1;
    if (season === activeSeason && episode === activeEpisode) {
      return;
    }

    if (this.hasMeaningfulSessionPlayback()) {
      this.emitCheckpoint('episode_switch', false, true);
    }

    this.options.seasonNumber = season;
    this.options.episodeNumber = episode;
    this.resetSessionState();
    this.options.onEpisodeChange?.({ season, episode });
  }

  private updateKnownDuration(rawDuration: number): void {
    if (Number.isFinite(rawDuration) && rawDuration > 0) {
      this.duration = Math.round(rawDuration);
      if (this.currentTime > this.duration) {
        this.currentTime = this.duration;
      }
    }
  }

  private updateTimestamps(rawCurrentTime: number, rawDuration: number): void {
    this.updateKnownDuration(rawDuration);
    const rounded = Math.max(0, Math.round(rawCurrentTime));
    this.currentTime = this.duration > 0 ? Math.min(this.duration, rounded) : rounded;
  }

  private maybeEmitIntervalCheckpoint(): void {
    const prior = this.options.priorSavedPositionSeconds ?? 0;
    if (prior >= 5 && this.currentTime < 5 && !this.hasExplicitSeek) {
      return;
    }

    const intervalMs = this.options.checkpointIntervalMs ?? 5000;
    const elapsed = Date.now() - this.lastSavedAtMs;
    const movedEnough = Math.abs(this.currentTime - this.lastSavedPosition) >= 5;
    const firstCheckpointReady = this.lastSavedAtMs === 0 && this.currentTime >= 5;

    if ((elapsed >= intervalMs && movedEnough) || firstCheckpointReady) {
      this.emitCheckpoint('interval', false, false);
    }
  }

  private emitCheckpoint(
    reason: VidyProgressCheckpoint['reason'],
    explicitEnded: boolean,
    force: boolean
  ): void {
    if (this.destroyed) return;
    if (!force && !explicitEnded && this.currentTime < 2) return;

    if (
      !explicitEnded &&
      reason !== 'pause' &&
      reason !== 'seeked' &&
      reason !== 'unmount' &&
      reason !== 'pagehide' &&
      reason !== 'beforeunload' &&
      reason !== 'episode_switch' &&
      Math.abs(this.currentTime - this.lastSavedPosition) < 2 &&
      this.lastSavedAtMs > 0
    ) {
      return;
    }

    this.lastSavedAtMs = Date.now();
    this.lastSavedPosition = this.currentTime;

    this.options.onCheckpoint({
      tmdbId: this.options.tmdbId,
      type: this.options.type,
      seasonNumber: this.options.type === 'tv' ? (this.options.seasonNumber ?? 1) : undefined,
      episodeNumber: this.options.type === 'tv' ? (this.options.episodeNumber || 1) : undefined,
      anilistId: this.options.anilistId,
      currentTime: this.currentTime,
      duration: this.duration,
      explicitEnded,
      reason
    });
  }
}
