/**
 * Official CineSRC (https://cinesrc.st/docs) postMessage Integration Adapter
 *
 * Security & Fidelity guarantees:
 * - Strictly verifies allowed CineSRC origins (`https://cinesrc.st` / `https://www.cinesrc.st`)
 *   AND `event.source === iframe.contentWindow`.
 * - Sends commands exclusively to verified CineSRC origin (never `'*'`).
 * - Validates and bounds-checks every playback timestamp & duration before emitting checkpoints.
 * - Protects existing saved resume position during startup seek verification so early `0s`
 *   embed events never clobber valid saved resume timestamps.
 * - Throttles periodic checkpoints (5s) while flushing immediately on pause, seeked, ended,
 *   beforeunload, pagehide, hidden visibility, episode switches, and unmount.
 * - Handles `cinesrc:nextepisode` with `internalNavigation` awareness (without forcing iframe reload).
 */

export const CINESRC_ORIGIN = 'https://cinesrc.st';
export const CINESRC_ALLOWED_ORIGINS = ['https://cinesrc.st', 'https://www.cinesrc.st'] as const;

export type CineSRCCommandName =
  | 'play'
  | 'pause'
  | 'seek'
  | 'setVolume'
  | 'setMuted'
  | 'setPlaybackRate'
  | 'getCurrentTime'
  | 'getDuration'
  | 'getVolume'
  | 'getMuted'
  | 'getPaused'
  | 'getPlaybackRate';

export interface CineSRCProgressCheckpoint {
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

export interface CineSRCNextEpisodePayload {
  season: number;
  episode: number;
  internalNavigation: boolean;
  source?: 'button' | 'up-next' | 'auto' | 'episode-selector' | string;
}

export interface CineSRCAdapterOptions {
  tmdbId: number;
  type: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  getIframeElement: () => HTMLIFrameElement | null;
  resumePositionSeconds?: number;
  startFromBeginning?: boolean;
  checkpointIntervalMs?: number;
  onCheckpoint: (checkpoint: CineSRCProgressCheckpoint) => void;
  onNextEpisode?: (payload: CineSRCNextEpisodePayload) => void;
  onSourceUsed?: (sourceId: string) => void;
  onLoadedMetadata?: (duration: number) => void;
  onPlay?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onClose?: () => void;
  onError?: (message: string) => void;
  onReady?: () => void;
}

/**
 * Builds the official CineSRC embed URL cleanly, supporting `?t=` resume, `continueprompt=false`,
 * and official server prioritisation (`prioritize=true&lastserver=wave`) when requested for confirmed anime.
 */
export function buildCineSRCPlayerUrl(params: {
  tmdbId: number;
  type: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  autoplay?: boolean;
  autonext?: boolean;
  resumeSeconds?: number;
  disableContinuePrompt?: boolean;
  prioritizeServer?: string;
}): string {
  const {
    tmdbId,
    type,
    seasonNumber = 1,
    episodeNumber = 1,
    autoplay = true,
    autonext = true,
    resumeSeconds,
    disableContinuePrompt = true,
    prioritizeServer
  } = params;

  const basePath =
    type === 'tv'
      ? `${CINESRC_ORIGIN}/embed/tv/${tmdbId}?s=${seasonNumber}&e=${episodeNumber}`
      : `${CINESRC_ORIGIN}/embed/movie/${tmdbId}`;

  const url = new URL(basePath);
  if (!autoplay) url.searchParams.set('autoplay', 'false');
  if (type === 'tv' && !autonext) url.searchParams.set('autonext', 'false');
  if (disableContinuePrompt) url.searchParams.set('continueprompt', 'false');
  if (typeof resumeSeconds === 'number' && Number.isFinite(resumeSeconds) && resumeSeconds >= 5) {
    url.searchParams.set('t', String(Math.floor(resumeSeconds)));
  }
  if (typeof prioritizeServer === 'string' && prioritizeServer.trim()) {
    url.searchParams.set('prioritize', 'true');
    url.searchParams.set('lastserver', prioritizeServer.trim().toLowerCase());
  }
  return url.toString();
}

export class CineSRCProgressAdapter {
  private options: CineSRCAdapterOptions;
  private destroyed = false;
  private isReady = false;
  private isPlaying = false;
  private currentTime = 0;
  private duration = 0;
  private lastSavedAtMs = 0;
  private lastSavedPosition = -1;
  private pendingSeekSeconds: number | null = null;
  private resumeVerificationDone = true;
  private seekRetryCount = 0;
  private verifyTimer: ReturnType<typeof setTimeout> | null = null;
  private verifiedOrigin: string = CINESRC_ORIGIN;
  private activeSourceId: string | null = null;

  constructor(options: CineSRCAdapterOptions) {
    this.options = { ...options };
    if (
      typeof options.resumePositionSeconds === 'number' &&
      Number.isFinite(options.resumePositionSeconds) &&
      options.resumePositionSeconds >= 5 &&
      !options.startFromBeginning
    ) {
      this.pendingSeekSeconds = Math.floor(options.resumePositionSeconds);
      this.currentTime = this.pendingSeekSeconds;
      this.lastSavedPosition = this.pendingSeekSeconds;
      this.resumeVerificationDone = false;
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('message', this.handleWindowMessage);
      window.addEventListener('pagehide', this.handlePageHide);
      window.addEventListener('beforeunload', this.handleBeforeUnload);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  public getActiveSourceId(): string | null {
    return this.activeSourceId;
  }

  public sendCommand(command: CineSRCCommandName, args?: unknown[]): void {
    if (this.destroyed) return;
    const iframe = this.options.getIframeElement();
    const targetWindow = iframe?.contentWindow;
    if (!targetWindow) return;

    try {
      const payload: { type: 'cinesrc:command'; command: CineSRCCommandName; args?: unknown[] } = {
        type: 'cinesrc:command',
        command
      };
      if (args !== undefined) {
        payload.args = args;
      }
      targetWindow.postMessage(payload, this.verifiedOrigin);
    } catch {
      // Cross-origin postMessage safety guard
    }
  }

  public seek(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds < 0 || this.destroyed) return;
    const target = Math.floor(seconds);
    this.pendingSeekSeconds = target;
    this.resumeVerificationDone = target === 0;
    this.seekRetryCount = 0;
    if (target === 0) {
      this.currentTime = 0;
      this.lastSavedPosition = -1;
    }
    if (this.isReady) {
      this.sendCommand('seek', [target]);
    }
  }

  /**
   * Updates the active TV episode metadata seamlessly when CineSRC handles
   * episode transitions via `internalNavigation: true` without replacing the iframe.
   */
  public updateActiveEpisode(
    seasonNumber: number,
    episodeNumber: number,
    resetProgressState = true,
    nextResumeSeconds = 0
  ): void {
    if (this.currentTime >= 5) {
      this.emitCheckpoint('episode_switch', false, true);
    }
    this.options.seasonNumber = seasonNumber;
    this.options.episodeNumber = episodeNumber;
    if (resetProgressState) {
      if (Number.isFinite(nextResumeSeconds) && nextResumeSeconds >= 5) {
        const floorTarget = Math.floor(nextResumeSeconds);
        this.currentTime = floorTarget;
        this.pendingSeekSeconds = floorTarget;
        this.resumeVerificationDone = false;
        this.seekRetryCount = 0;
        this.lastSavedPosition = floorTarget;
        this.lastSavedAtMs = 0;
        this.duration = 0;
        this.executePendingSeekWithVerification();
      } else {
        this.currentTime = 0;
        this.duration = 0;
        this.lastSavedAtMs = 0;
        this.lastSavedPosition = -1;
        this.pendingSeekSeconds = null;
        this.resumeVerificationDone = true;
        this.seekRetryCount = 0;
      }
    }
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.flushImmediate('unmount');
    this.destroyed = true;
    if (this.verifyTimer) {
      clearTimeout(this.verifyTimer);
      this.verifyTimer = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('message', this.handleWindowMessage);
      window.removeEventListener('pagehide', this.handlePageHide);
      window.removeEventListener('beforeunload', this.handleBeforeUnload);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  public flushImmediate(reason: CineSRCProgressCheckpoint['reason']): void {
    if (this.destroyed) return;
    if (this.currentTime < 1 && this.duration <= 0) return;
    this.emitCheckpoint(reason, false, true);
  }

  private handlePageHide = (): void => {
    this.flushImmediate('pagehide');
  };

  private handleBeforeUnload = (): void => {
    this.flushImmediate('beforeunload');
  };

  private handleVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      this.sendCommand('getCurrentTime');
      this.flushImmediate('visibility_hidden');
    }
  };

  private isAllowedOrigin(origin: string): boolean {
    return (CINESRC_ALLOWED_ORIGINS as readonly string[]).includes(origin);
  }

  private handleWindowMessage = (event: MessageEvent): void => {
    if (this.destroyed) return;

    // 1. Strict Origin Verification
    if (!this.isAllowedOrigin(event.origin)) return;

    // 2. Strict Source Verification against active iframe window
    const iframe = this.options.getIframeElement();
    if (!iframe || !iframe.contentWindow || event.source !== iframe.contentWindow) return;

    this.verifiedOrigin = event.origin;

    const payload = event.data;
    if (!payload || typeof payload !== 'object' || typeof payload.type !== 'string') return;
    if (!payload.type.startsWith('cinesrc:')) return;

    switch (payload.type) {
      case 'cinesrc:ready': {
        this.isReady = true;
        this.options.onReady?.();
        this.sendCommand('getDuration');
        this.executePendingSeekWithVerification();
        break;
      }

      case 'cinesrc:loadedmetadata': {
        this.updateKnownDuration(payload.duration);
        if (this.duration > 0) {
          this.options.onLoadedMetadata?.(this.duration);
        }
        if (this.pendingSeekSeconds !== null && !this.resumeVerificationDone) {
          this.executePendingSeekWithVerification();
        }
        break;
      }

      case 'cinesrc:play': {
        this.isPlaying = true;
        this.options.onPlay?.();
        if (this.pendingSeekSeconds !== null && !this.resumeVerificationDone) {
          this.executePendingSeekWithVerification();
        }
        break;
      }

      case 'cinesrc:sourceused': {
        const sourceId = typeof payload.sourceId === 'string' ? payload.sourceId.trim() : '';
        if (sourceId) {
          this.activeSourceId = sourceId;
          this.options.onSourceUsed?.(sourceId);
        }
        break;
      }

      case 'cinesrc:pause': {
        this.isPlaying = false;
        this.updateTimestampsIfPresent(payload.currentTime, payload.duration);
        this.sendCommand('getDuration');
        this.sendCommand('getCurrentTime');
        this.flushImmediate('pause');
        break;
      }

      case 'cinesrc:timeupdate': {
        const updated = this.updateTimestampsIfPresent(payload.currentTime, payload.duration);
        const pos = Number(payload.currentTime);
        if (Number.isFinite(pos) && pos >= 0) {
          this.options.onTimeUpdate?.(pos, this.duration);
        }
        if (updated) {
          const intervalMs = this.options.checkpointIntervalMs ?? 5000;
          const elapsed = Date.now() - this.lastSavedAtMs;
          const movedEnough = Math.abs(this.currentTime - this.lastSavedPosition) >= 5;
          const firstCheckpointReady = this.lastSavedAtMs === 0 && this.currentTime >= 5;
          if ((elapsed >= intervalMs && movedEnough) || firstCheckpointReady) {
            this.emitCheckpoint('interval', false, false);
          }
        }
        break;
      }

      case 'cinesrc:seeking': {
        this.updateTimestampsIfPresent(payload.currentTime, payload.duration);
        break;
      }

      case 'cinesrc:seeked': {
        // Explicit seek by user or verified resume seek settles any pending resume lock
        const pos = Number(payload.currentTime);
        if (Number.isFinite(pos) && pos >= 0) {
          if (this.pendingSeekSeconds !== null && !this.resumeVerificationDone) {
            if (Math.abs(pos - this.pendingSeekSeconds) <= 15 || this.seekRetryCount >= 2) {
              this.resumeVerificationDone = true;
              this.pendingSeekSeconds = null;
            }
          }
        }
        const updated = this.updateTimestampsIfPresent(payload.currentTime, payload.duration);
        if (updated || this.currentTime >= 0) {
          this.emitCheckpoint('seeked', false, true);
        }
        break;
      }

      case 'cinesrc:ended': {
        this.isPlaying = false;
        this.resumeVerificationDone = true;
        this.pendingSeekSeconds = null;
        this.updateTimestampsIfPresent(payload.currentTime, payload.duration);
        if (this.duration > 0) {
          this.currentTime = this.duration;
        }
        this.emitCheckpoint('ended', true, true);
        break;
      }

      case 'cinesrc:nextepisode': {
        const season = Number(payload.season);
        const episode = Number(payload.episode);
        const internalNavigation = Boolean(payload.internalNavigation);
        if (Number.isInteger(season) && season >= 0 && Number.isInteger(episode) && episode > 0) {
          this.options.onNextEpisode?.({
            season,
            episode,
            internalNavigation,
            source: typeof payload.source === 'string' ? payload.source : undefined
          });
        }
        break;
      }

      case 'cinesrc:close': {
        this.flushImmediate('unmount');
        this.options.onClose?.();
        break;
      }

      case 'cinesrc:error': {
        const errMsg = typeof payload.error === 'string' ? payload.error : 'CineSRC playback error';
        this.options.onError?.(errMsg);
        break;
      }

      case 'cinesrc:response': {
        this.handleGetterResponse(payload.command, payload.result);
        break;
      }

      default:
        break;
    }
  };

  private handleGetterResponse(command: unknown, result: unknown): void {
    if (command === 'getDuration') {
      this.updateKnownDuration(result);
    } else if (command === 'getCurrentTime') {
      const pos = Number(result);
      if (Number.isFinite(pos) && pos >= 0) {
        if (this.pendingSeekSeconds !== null && !this.resumeVerificationDone) {
          const delta = Math.abs(pos - this.pendingSeekSeconds);
          if (delta <= 15) {
            this.resumeVerificationDone = true;
            this.pendingSeekSeconds = null;
          } else if (this.seekRetryCount < 2) {
            this.seekRetryCount += 1;
            this.sendCommand('seek', [this.pendingSeekSeconds]);
            // Keep protecting saved resume time until verification finishes
            return;
          } else {
            // Retries exhausted; accept live position if > 0 or stop retrying without wiping prematurely
            this.resumeVerificationDone = true;
            this.pendingSeekSeconds = null;
          }
        }
        this.currentTime = this.duration > 0 ? Math.min(this.duration, Math.round(pos)) : Math.round(pos);
        if (!this.isPlaying && this.resumeVerificationDone) {
          this.emitCheckpoint('pause', false, true);
        }
      }
    }
  }

  private executePendingSeekWithVerification(): void {
    if (this.pendingSeekSeconds === null || this.resumeVerificationDone || this.destroyed) return;
    const target = this.pendingSeekSeconds;
    this.sendCommand('seek', [target]);

    if (this.verifyTimer) clearTimeout(this.verifyTimer);
    this.verifyTimer = setTimeout(() => {
      if (!this.destroyed && this.pendingSeekSeconds !== null && !this.resumeVerificationDone) {
        this.sendCommand('getCurrentTime');
      }
    }, 900);
  }

  private updateKnownDuration(rawDuration: unknown): void {
    const dur = Number(rawDuration);
    if (Number.isFinite(dur) && dur > 0) {
      this.duration = Math.round(dur);
      if (this.currentTime > this.duration) {
        this.currentTime = this.duration;
      }
    }
  }

  private updateTimestampsIfPresent(rawCurrentTime: unknown, rawDuration: unknown): boolean {
    this.updateKnownDuration(rawDuration);
    const pos = Number(rawCurrentTime);
    if (!Number.isFinite(pos) || pos < 0) return false;
    const rounded = this.duration > 0 ? Math.min(this.duration, Math.round(pos)) : Math.round(pos);

    // Protect pending resume target against early pre-seek 0s..4s startup updates
    if (this.pendingSeekSeconds !== null && !this.resumeVerificationDone) {
      if (Math.abs(rounded - this.pendingSeekSeconds) <= 15) {
        this.resumeVerificationDone = true;
        this.pendingSeekSeconds = null;
        this.currentTime = rounded;
        return true;
      }
      if (rounded < 5 && this.pendingSeekSeconds >= 10 && this.seekRetryCount < 2) {
        return false;
      }
    }

    this.currentTime = rounded;
    return true;
  }

  private emitCheckpoint(
    reason: CineSRCProgressCheckpoint['reason'],
    explicitEnded: boolean,
    force: boolean
  ): void {
    if (this.destroyed) return;
    if (!force && !explicitEnded && this.currentTime < 2) return;

    // Protect existing higher resume position if an embed tears down before startup seek finishes
    if (
      !explicitEnded &&
      !this.options.startFromBeginning &&
      this.pendingSeekSeconds !== null &&
      !this.resumeVerificationDone &&
      this.currentTime < this.pendingSeekSeconds
    ) {
      return;
    }

    // Avoid redundant writes if nothing meaningful changed since last checkpoint (unless pause/seeked/ended/unload)
    if (
      !explicitEnded &&
      reason !== 'pause' &&
      reason !== 'seeked' &&
      reason !== 'unmount' &&
      reason !== 'pagehide' &&
      reason !== 'beforeunload' &&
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
