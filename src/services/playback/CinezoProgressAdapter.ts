/**
 * Cinezo (https://player.cinezo.live) postMessage Watch Progress Adapter
 *
 * Verified live behavior on https://player.cinezo.live (checked against embed bundle):
 * - Outbound iframe events from origin `https://player.cinezo.live`:
 *   1. `PLAYER_EVENT`:
 *      {
 *        type: 'PLAYER_EVENT',
 *        data: {
 *          event: 'play' | 'pause' | 'seeked' | 'ended' | 'timeupdate',
 *          currentTime: number,
 *          duration: number,
 *          tmdbId: number,
 *          mediaType: 'movie' | 'tv',
 *          season?: number,
 *          episode?: number
 *        }
 *      }
 *   2. `MEDIA_DATA`:
 *      {
 *        type: 'MEDIA_DATA',
 *        data: {
 *          id: number,
 *          type: 'movie' | 'tv',
 *          title?: string,
 *          poster_path?: string | null,
 *          backdrop_path?: null,
 *          progress: { watched: number, duration: number },
 *          last_updated: number,
 *          last_season_watched?: number,
 *          last_episode_watched?: number,
 *          show_progress?: Record<string, {
 *            season: number,
 *            episode: number,
 *            progress: { watched: number, duration: number }
 *          }>
 *        }
 *      }
 *   (Note: cinezo.live's homepage docs snippet mentions `WATCH_PROGRESS`, whereas the live
 *   `player.cinezo.live` embed actually emits `PLAYER_EVENT` and `MEDIA_DATA`.)
 *
 * Resume & Seek Constraints (Verified in player.cinezo.live bundle):
 * - Cinezo stores per-title progress inside its own cross-origin iframe localStorage (`__MW::progress`)
 *   and resumes in the same browser via its internal player loader.
 * - `player.cinezo.live` does NOT expose URL seek parameters (?t=/startAt) or an inbound
 *   postMessage command handler. ULTRA+ therefore captures playback progress reliably into
 *   Guest/Signed-in ULTRA+ storage & Continue Watching without inventing unsupported seek APIs.
 *
 * Security & Integrity Guarantees:
 * - Strictly checks `event.origin === 'https://player.cinezo.live'` AND
 *   `event.source === iframe.contentWindow`.
 * - Never accesses the iframe DOM or cross-origin storage.
 * - Validates TMDB ID, media type, episode numbers, and finite non-negative timestamps.
 * - Protects saved prior progress against `<5s` pre-seek / buffering events on startup.
 * - Deduplicates `PLAYER_EVENT` + `MEDIA_DATA` arriving in the same 1s tick while flushing
 *   immediately on pause, seeked, ended, episode_switch, visibilitychange, pagehide,
 *   beforeunload, and unmount.
 */

export const CINEZO_ORIGIN = 'https://player.cinezo.live';
export const CINEZO_ALLOWED_ORIGINS = ['https://player.cinezo.live'] as const;

export type CinezoPlayerEventName = 'play' | 'pause' | 'seeked' | 'ended' | 'timeupdate';

export interface CinezoProgressCheckpoint {
  tmdbId: number;
  type: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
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

export interface CinezoEpisodeChangePayload {
  season: number;
  episode: number;
}

export interface CinezoAdapterOptions {
  tmdbId: number;
  type: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  getIframeElement: () => HTMLIFrameElement | null;
  priorSavedPositionSeconds?: number;
  checkpointIntervalMs?: number;
  onCheckpoint: (checkpoint: CinezoProgressCheckpoint) => void;
  onEpisodeChange?: (payload: CinezoEpisodeChangePayload) => void;
}

const VALID_PLAYER_EVENTS = new Set<CinezoPlayerEventName>([
  'play',
  'pause',
  'seeked',
  'ended',
  'timeupdate'
]);

export class CinezoProgressAdapter {
  private options: CinezoAdapterOptions;
  private destroyed = false;
  private isPlaying = false;
  private hasPlayedInSession = false;
  private hasExplicitSeek = false;
  private currentTime = 0;
  private duration = 0;
  private lastSavedAtMs = 0;
  private lastSavedPosition = -1;

  constructor(options: CinezoAdapterOptions) {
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

  /**
   * Updates the active TV episode tracking state when Cinezo switches episodes
   * internally inside the embed iframe without reloading the host iframe.
   */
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

  public flushImmediate(reason: CinezoProgressCheckpoint['reason']): void {
    if (this.destroyed) return;
    if (!this.hasMeaningfulSessionPlayback()) return;
    this.emitCheckpoint(reason, false, true);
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
    // Protect existing saved resume progress from initial 0s..4s startup/buffering bounces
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
    return (CINEZO_ALLOWED_ORIGINS as readonly string[]).includes(origin);
  }

  private handleWindowMessage = (event: MessageEvent): void => {
    if (this.destroyed) return;

    // 1. Strict Origin Verification (exact player.cinezo.live origin only)
    if (!this.isAllowedOrigin(event.origin)) return;

    // 2. Strict Source Verification against active iframe window
    const iframe = this.options.getIframeElement();
    if (!iframe || !iframe.contentWindow || event.source !== iframe.contentWindow) return;

    const payload = event.data;
    if (!payload || typeof payload !== 'object' || typeof payload.type !== 'string') return;

    if (payload.type === 'PLAYER_EVENT') {
      this.handlePlayerEvent(payload.data);
    } else if (payload.type === 'MEDIA_DATA') {
      this.handleMediaData(payload.data);
    }
  };

  private handlePlayerEvent(rawData: unknown): void {
    if (!rawData || typeof rawData !== 'object') return;
    const data = rawData as Record<string, unknown>;

    const eventName = data.event;
    if (typeof eventName !== 'string' || !VALID_PLAYER_EVENTS.has(eventName as CinezoPlayerEventName)) {
      return;
    }

    const tmdbId = Number(data.tmdbId);
    if (!Number.isInteger(tmdbId) || tmdbId <= 0 || tmdbId !== this.options.tmdbId) {
      return;
    }

    const mediaType = data.mediaType === 'tv' ? 'tv' : data.mediaType === 'movie' ? 'movie' : null;
    if (!mediaType || mediaType !== this.options.type) {
      return;
    }

    if (mediaType === 'tv') {
      this.syncIncomingEpisodeIfChanged(data.season, data.episode);
    }

    const rawCurrentTime = Number(data.currentTime);
    if (!Number.isFinite(rawCurrentTime) || rawCurrentTime < 0) {
      return;
    }

    const rawDuration = data.duration !== undefined && data.duration !== null ? Number(data.duration) : 0;

    switch (eventName as CinezoPlayerEventName) {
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
    if (!rawData || typeof rawData !== 'object') return;
    const data = rawData as Record<string, unknown>;

    const id = Number(data.id);
    if (!Number.isInteger(id) || id <= 0 || id !== this.options.tmdbId) {
      return;
    }

    const mediaType = data.type === 'tv' ? 'tv' : data.type === 'movie' ? 'movie' : null;
    if (!mediaType || mediaType !== this.options.type) {
      return;
    }

    if (mediaType === 'tv') {
      this.syncIncomingEpisodeIfChanged(data.last_season_watched, data.last_episode_watched);
    }

    const progressObj = data.progress;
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
    reason: CinezoProgressCheckpoint['reason'],
    explicitEnded: boolean,
    force: boolean
  ): void {
    if (this.destroyed) return;
    if (!force && !explicitEnded && this.currentTime < 2) return;

    // Deduplicate back-to-back ticks (e.g. PLAYER_EVENT timeupdate + MEDIA_DATA within the same second)
    // unless explicit flush reason applies.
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
      currentTime: this.currentTime,
      duration: this.duration,
      explicitEnded,
      reason
    });
  }
}
