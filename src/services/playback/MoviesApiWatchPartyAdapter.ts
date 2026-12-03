// ULTRA+ MoviesAPI.to Watch Party Player Adapter
// Target Origin: https://moviesapi.to

import { WatchPartyPlayerAdapter, NormalisedPlayerEvent } from './WatchPartyPlayerAdapter';

export class MoviesApiWatchPartyAdapter implements WatchPartyPlayerAdapter {
  public providerId = 'moviesapi';
  private targetOrigin = 'https://moviesapi.to';
  private listeners: Set<(event: NormalisedPlayerEvent) => void> = new Set();
  private messageHandler: (event: MessageEvent) => void;
  private remoteSyncSuppressUntil = 0;
  private lastKnownState = { currentTime: 0, duration: 0, playing: false, lastUpdatedAt: 0 };

  constructor(public iframe: HTMLIFrameElement) {
    this.messageHandler = (event: MessageEvent) => {
      if (!event.origin || (event.origin !== 'https://moviesapi.to' && event.origin !== 'https://www.moviesapi.to')) {
        return;
      }
      if (this.iframe.contentWindow && event.source !== this.iframe.contentWindow) {
        return;
      }

      this.targetOrigin = event.origin;
      const message = event.data;
      if (!message || typeof message !== 'object' || message.source !== 'moviesapi-player') {
        return;
      }

      const eventName = message.event;
      if (!eventName) return;

      let normalisedType: NormalisedPlayerEvent['event'] = 'playerstatus';
      if (eventName === 'play') {
        normalisedType = 'play';
      } else if (eventName === 'pause') {
        normalisedType = 'pause';
      } else if (eventName === 'seeked' || eventName === 'seek') {
        normalisedType = 'seeked';
      } else if (eventName === 'ended') {
        normalisedType = 'ended';
      } else if (eventName === 'timeupdate') {
        normalisedType = 'timeupdate';
      } else if (eventName === 'playerstatus' || eventName === 'status') {
        normalisedType = 'playerstatus';
      }

      const rawTime = message.currentTime ?? message.time;
      const currentTime = typeof rawTime === 'number' && isFinite(rawTime) && rawTime >= 0 ? rawTime : this.lastKnownState.currentTime;
      const duration = typeof message.duration === 'number' && isFinite(message.duration) && message.duration > 0 ? message.duration : this.lastKnownState.duration;
      const playing =
        typeof message.playing === 'boolean'
          ? message.playing
          : eventName === 'play' || (eventName === 'timeupdate' && !message.paused);

      this.lastKnownState = {
        currentTime,
        duration,
        playing: Boolean(playing),
        lastUpdatedAt: Date.now()
      };

      const normalisedEvent: NormalisedPlayerEvent = {
        event: normalisedType,
        currentTime,
        duration,
        playing: Boolean(playing),
        muted: Boolean(message.muted),
        volume: typeof message.volume === 'number' ? message.volume : 1,
        raw: message
      };

      this.listeners.forEach((cb) => cb(normalisedEvent));
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('message', this.messageHandler);
    }
  }

  markRemoteSyncApplied(windowMs = 750): void {
    this.remoteSyncSuppressUntil = Math.max(this.remoteSyncSuppressUntil, Date.now() + windowMs);
  }

  isWithinRemoteSyncWindow(): boolean {
    return Date.now() < this.remoteSyncSuppressUntil;
  }

  getLastKnownState() {
    return { ...this.lastKnownState };
  }

  private postAction(action: string, extra: Record<string, any> = {}) {
    if (!this.iframe || !this.iframe.contentWindow) return;
    try {
      this.iframe.contentWindow.postMessage(
        {
          action,
          ...extra
        },
        this.targetOrigin
      );
    } catch {
      // Cross-origin frame might be mid-navigation
    }
  }

  requestStatus(): void {
    this.postAction('getStatus');
  }

  play(time?: number): void {
    this.markRemoteSyncApplied(800);
    if (typeof time === 'number' && isFinite(time) && time >= 0 && Math.abs(time - this.lastKnownState.currentTime) >= 1.5) {
      this.postAction('seek', { time });
    }
    this.postAction('play');
  }

  pause(time?: number): void {
    this.markRemoteSyncApplied(800);
    if (typeof time === 'number' && isFinite(time) && time >= 0 && Math.abs(time - this.lastKnownState.currentTime) >= 1.5) {
      this.postAction('seek', { time });
    }
    this.postAction('pause');
  }

  seek(time: number): void {
    if (typeof time === 'number' && isFinite(time) && time >= 0) {
      this.markRemoteSyncApplied(850);
      this.postAction('seek', { time });
    }
  }

  setMuted(muted: boolean): void {
    this.postAction(muted ? 'mute' : 'unmute');
  }

  setVolume(volume: number): void {
    this.postAction('setVolume', { volume: Math.max(0, Math.min(1, volume)) });
  }

  subscribe(callback: (event: NormalisedPlayerEvent) => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  dispose(): void {
    this.listeners.clear();
    if (typeof window !== 'undefined') {
      window.removeEventListener('message', this.messageHandler);
    }
  }
}
