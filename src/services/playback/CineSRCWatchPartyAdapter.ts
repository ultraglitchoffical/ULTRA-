// ULTRA+ Watch Party Adapter for CineSRC (https://cinesrc.st)
// Primary bidirectional postMessage sync adapter with strict origin & source validation,
// ready-queue buffering, echo-loop suppression, and TV episode-transition support.

import { NormalisedPlayerEvent, WatchPartyPlayerAdapter } from './WatchPartyPlayerAdapter';

export const CINESRC_TRUSTED_ORIGIN = 'https://cinesrc.st';

export type CineSRCOutgoingCommand =
  | 'play'
  | 'pause'
  | 'seek'
  | 'getCurrentTime'
  | 'getDuration'
  | 'getPaused'
  | 'setVolume'
  | 'setMuted'
  | 'setPlaybackRate';

export interface CineSRCOutgoingMessage {
  type: 'cinesrc:command';
  command: CineSRCOutgoingCommand;
  args?: unknown[];
}

export interface CineSRCAdapterOptions {
  /** Override window target for automated Node tests (defaults to global window). */
  eventTarget?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  /** Default echo-suppression window in ms after applying remote sync commands. */
  defaultEchoSuppressMs?: number;
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function toPositiveInteger(value: unknown): number | undefined {
  const num = toFiniteNumber(value);
  if (num === undefined) return undefined;
  const rounded = Math.floor(num);
  return rounded >= 1 ? rounded : undefined;
}

function toNonNegativeInteger(value: unknown): number | undefined {
  const num = toFiniteNumber(value);
  if (num === undefined) return undefined;
  const rounded = Math.floor(num);
  return rounded >= 0 ? rounded : undefined;
}

export class CineSRCWatchPartyAdapter implements WatchPartyPlayerAdapter {
  public readonly providerId = 'cinesrc';
  public readonly iframe: HTMLIFrameElement;

  private readonly eventTarget: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  private readonly defaultEchoSuppressMs: number;
  private readonly listeners = new Set<(event: NormalisedPlayerEvent) => void>();

  private ready = false;
  private disposed = false;
  private remoteSyncSuppressUntil = 0;

  private lastKnownState: {
    currentTime: number;
    duration: number;
    playing: boolean;
    playbackRate: number;
    muted?: boolean;
    volume?: number;
    lastUpdatedAt: number;
  } = {
    currentTime: 0,
    duration: 0,
    playing: false,
    playbackRate: 1,
    lastUpdatedAt: 0
  };

  /** Pending commands issued before cinesrc:ready — deduplicated so we never spam on mount. */
  private pendingState: {
    desiredPlay?: boolean;
    seekTime?: number;
    playbackRate?: number;
    volume?: number;
    muted?: boolean;
  } = {};

  private readonly handleMessage = (event: MessageEvent): void => {
    if (this.disposed) return;

    // Security: strictly require exact trusted origin AND matching iframe contentWindow
    if (event.origin !== CINESRC_TRUSTED_ORIGIN) return;
    if (!this.iframe.contentWindow || event.source !== this.iframe.contentWindow) return;

    const payload = event.data;
    if (!payload || typeof payload !== 'object' || typeof payload.type !== 'string') return;
    const type = payload.type;
    if (!type.startsWith('cinesrc:')) return;

    const dataObj =
      payload.data && typeof payload.data === 'object' ? (payload.data as Record<string, any>) : payload;

    const currentTimeRaw =
      toFiniteNumber(payload.currentTime) ?? toFiniteNumber(dataObj.currentTime) ?? toFiniteNumber(dataObj.time);
    const durationRaw = toFiniteNumber(payload.duration) ?? toFiniteNumber(dataObj.duration);

    if (currentTimeRaw !== undefined && currentTimeRaw >= 0) {
      this.lastKnownState.currentTime = currentTimeRaw;
    }
    if (durationRaw !== undefined && durationRaw > 0) {
      this.lastKnownState.duration = durationRaw;
    }
    this.lastKnownState.lastUpdatedAt = Date.now();

    const makeBaseEvent = (
      eventName: NormalisedPlayerEvent['event'],
      overrides: Partial<NormalisedPlayerEvent> = {}
    ): NormalisedPlayerEvent => ({
      event: eventName,
      currentTime: this.lastKnownState.currentTime,
      duration: this.lastKnownState.duration,
      playing: this.lastKnownState.playing,
      muted: this.lastKnownState.muted,
      volume: this.lastKnownState.volume,
      playbackRate: this.lastKnownState.playbackRate,
      raw: payload,
      ...overrides
    });

    switch (type) {
      case 'cinesrc:ready': {
        this.ready = true;
        this.flushPendingCommands();
        this.requestStatus();
        this.emit(makeBaseEvent('ready'));
        break;
      }

      case 'cinesrc:loadedmetadata': {
        this.ready = true;
        this.flushPendingCommands();
        this.emit(makeBaseEvent('loadedmetadata'));
        break;
      }

      case 'cinesrc:play': {
        this.lastKnownState.playing = true;
        this.emit(makeBaseEvent('play', { playing: true }));
        break;
      }

      case 'cinesrc:pause': {
        this.lastKnownState.playing = false;
        this.emit(makeBaseEvent('pause', { playing: false }));
        break;
      }

      case 'cinesrc:timeupdate': {
        this.emit(makeBaseEvent('timeupdate'));
        break;
      }

      case 'cinesrc:seeking': {
        this.emit(makeBaseEvent('seeking'));
        break;
      }

      case 'cinesrc:seeked': {
        this.emit(makeBaseEvent('seeked'));
        break;
      }

      case 'cinesrc:ended': {
        this.lastKnownState.playing = false;
        this.emit(makeBaseEvent('ended', { playing: false }));
        break;
      }

      case 'cinesrc:nextepisode': {
        const seasonNumber =
          toNonNegativeInteger(payload.season) ??
          toNonNegativeInteger(payload.seasonNumber) ??
          toNonNegativeInteger(dataObj.season) ??
          toNonNegativeInteger(dataObj.seasonNumber);
        const episodeNumber =
          toPositiveInteger(payload.episode) ??
          toPositiveInteger(payload.episodeNumber) ??
          toPositiveInteger(dataObj.episode) ??
          toPositiveInteger(dataObj.episodeNumber);
        const internalNavigation = Boolean(payload.internalNavigation ?? dataObj.internalNavigation);
        const source =
          typeof (payload.source ?? dataObj.source) === 'string'
            ? String(payload.source ?? dataObj.source)
            : undefined;

        this.emit(
          makeBaseEvent('nextepisode', {
            seasonNumber,
            episodeNumber,
            internalNavigation,
            source
          })
        );
        break;
      }

      case 'cinesrc:error': {
        const rawErr = payload.error ?? payload.message ?? dataObj.error ?? dataObj.message;
        const errorText =
          typeof rawErr === 'string'
            ? rawErr
            : rawErr && typeof rawErr === 'object' && typeof rawErr.message === 'string'
            ? rawErr.message
            : 'Playback error reported by CineSRC player.';
        this.emit(makeBaseEvent('error', { error: errorText }));
        break;
      }

      case 'cinesrc:response': {
        const command =
          typeof (payload.command ?? dataObj.command) === 'string'
            ? String(payload.command ?? dataObj.command)
            : undefined;
        const result = payload.result !== undefined ? payload.result : dataObj.result;

        if (command === 'getCurrentTime') {
          const t = toFiniteNumber(result);
          if (t !== undefined && t >= 0) this.lastKnownState.currentTime = t;
        } else if (command === 'getDuration') {
          const d = toFiniteNumber(result);
          if (d !== undefined && d > 0) this.lastKnownState.duration = d;
        } else if (command === 'getPaused') {
          if (typeof result === 'boolean') {
            this.lastKnownState.playing = !result;
          }
        }

        this.emit(makeBaseEvent('response', { command, result }));
        break;
      }

      case 'cinesrc:sourceused':
      case 'cinesrc:close':
      default:
        // Ignore auxiliary CineSRC events gracefully without breaking sync state
        break;
    }
  };

  constructor(iframe: HTMLIFrameElement, options: CineSRCAdapterOptions = {}) {
    this.iframe = iframe;
    this.eventTarget = options.eventTarget ?? window;
    this.defaultEchoSuppressMs = options.defaultEchoSuppressMs ?? 950;
    this.eventTarget.addEventListener('message', this.handleMessage as EventListener);
  }

  private emit(event: NormalisedPlayerEvent): void {
    this.listeners.forEach((cb) => {
      try {
        cb(event);
      } catch (err) {
        console.error('[CineSRCWatchPartyAdapter] Listener error:', err);
      }
    });
  }

  private postCommand(command: CineSRCOutgoingCommand, args?: unknown[]): boolean {
    if (this.disposed) return false;
    const win = this.iframe.contentWindow;
    if (!win) return false;

    const message: CineSRCOutgoingMessage = args !== undefined
      ? { type: 'cinesrc:command', command, args }
      : { type: 'cinesrc:command', command };

    try {
      // Security: always send outgoing messages to the exact trusted origin
      win.postMessage(message, CINESRC_TRUSTED_ORIGIN);
      return true;
    } catch (err) {
      console.warn(`[CineSRCWatchPartyAdapter] Failed to send "${command}" command:`, err);
      return false;
    }
  }

  private flushPendingCommands(): void {
    if (!this.ready || this.disposed) return;

    const pending = this.pendingState;
    this.pendingState = {};

    if (pending.muted !== undefined) {
      this.postCommand('setMuted', [pending.muted]);
    }
    if (pending.volume !== undefined) {
      this.postCommand('setVolume', [pending.volume]);
    }
    if (pending.playbackRate !== undefined) {
      this.postCommand('setPlaybackRate', [pending.playbackRate]);
    }
    if (pending.seekTime !== undefined) {
      this.markRemoteSyncApplied();
      this.lastKnownState.currentTime = pending.seekTime;
      this.postCommand('seek', [pending.seekTime]);
    }
    if (pending.desiredPlay === true) {
      this.markRemoteSyncApplied();
      this.postCommand('play');
    } else if (pending.desiredPlay === false) {
      this.markRemoteSyncApplied();
      this.postCommand('pause');
    }
  }

  public isReady(): boolean {
    return this.ready;
  }

  public markRemoteSyncApplied(windowMs = this.defaultEchoSuppressMs): void {
    this.remoteSyncSuppressUntil = Math.max(this.remoteSyncSuppressUntil, Date.now() + windowMs);
  }

  public isWithinRemoteSyncWindow(): boolean {
    return Date.now() < this.remoteSyncSuppressUntil;
  }

  public getLastKnownState(): {
    currentTime: number;
    duration: number;
    playing: boolean;
    playbackRate: number;
    lastUpdatedAt: number;
  } {
    return {
      currentTime: this.lastKnownState.currentTime,
      duration: this.lastKnownState.duration,
      playing: this.lastKnownState.playing,
      playbackRate: this.lastKnownState.playbackRate,
      lastUpdatedAt: this.lastKnownState.lastUpdatedAt
    };
  }

  public requestStatus(): void {
    this.getCurrentTime();
    this.getDuration();
    this.getPaused();
  }

  public getCurrentTime(): void {
    this.postCommand('getCurrentTime');
  }

  public getDuration(): void {
    this.postCommand('getDuration');
  }

  public getPaused(): void {
    this.postCommand('getPaused');
  }

  public play(time?: number): void {
    const cleanTime = typeof time === 'number' && Number.isFinite(time) ? Math.max(0, time) : undefined;
    const needsSeek = cleanTime !== undefined && Math.abs(cleanTime - this.lastKnownState.currentTime) > 1.5;

    if (!this.ready) {
      if (cleanTime !== undefined) this.pendingState.seekTime = cleanTime;
      this.pendingState.desiredPlay = true;
      return;
    }

    this.markRemoteSyncApplied();
    if (needsSeek && cleanTime !== undefined) {
      this.lastKnownState.currentTime = cleanTime;
      this.postCommand('seek', [cleanTime]);
    }
    this.lastKnownState.playing = true;
    this.postCommand('play');
  }

  public pause(time?: number): void {
    const cleanTime = typeof time === 'number' && Number.isFinite(time) ? Math.max(0, time) : undefined;
    const needsSeek = cleanTime !== undefined && Math.abs(cleanTime - this.lastKnownState.currentTime) > 1.5;

    if (!this.ready) {
      if (cleanTime !== undefined) this.pendingState.seekTime = cleanTime;
      this.pendingState.desiredPlay = false;
      return;
    }

    this.markRemoteSyncApplied();
    if (needsSeek && cleanTime !== undefined) {
      this.lastKnownState.currentTime = cleanTime;
      this.postCommand('seek', [cleanTime]);
    }
    this.lastKnownState.playing = false;
    this.postCommand('pause');
  }

  public seek(time: number): void {
    if (!Number.isFinite(time)) return;
    const cleanTime = Math.max(0, time);

    if (!this.ready) {
      this.pendingState.seekTime = cleanTime;
      return;
    }

    this.markRemoteSyncApplied();
    this.lastKnownState.currentTime = cleanTime;
    this.postCommand('seek', [cleanTime]);
  }

  public setVolume(volume: number): void {
    if (!Number.isFinite(volume)) return;
    const clamped = Math.max(0, Math.min(1, volume));
    this.lastKnownState.volume = clamped;

    if (!this.ready) {
      this.pendingState.volume = clamped;
      return;
    }

    this.postCommand('setVolume', [clamped]);
  }

  public setMuted(muted: boolean): void {
    const flag = Boolean(muted);
    this.lastKnownState.muted = flag;

    if (!this.ready) {
      this.pendingState.muted = flag;
      return;
    }

    this.postCommand('setMuted', [flag]);
  }

  public setPlaybackRate(rate: number): void {
    if (!Number.isFinite(rate)) return;
    const clamped = Number(Math.max(0.25, Math.min(2, rate)).toFixed(2));
    this.lastKnownState.playbackRate = clamped;

    if (!this.ready) {
      this.pendingState.playbackRate = clamped;
      return;
    }

    this.postCommand('setPlaybackRate', [clamped]);
  }

  public subscribe(callback: (event: NormalisedPlayerEvent) => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.eventTarget.removeEventListener('message', this.handleMessage as EventListener);
    this.listeners.clear();
    this.pendingState = {};
  }
}
