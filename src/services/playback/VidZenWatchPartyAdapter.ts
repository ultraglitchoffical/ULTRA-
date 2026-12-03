// ULTRA+ VidZen Watch Party Player Adapter
// Target Origin: https://vidzen.fun

import { WatchPartyPlayerAdapter, NormalisedPlayerEvent } from './WatchPartyPlayerAdapter';

export class VidZenWatchPartyAdapter implements WatchPartyPlayerAdapter {
  public providerId = 'vidzen';
  private targetOrigin = 'https://vidzen.fun';
  private listeners: Set<(event: NormalisedPlayerEvent) => void> = new Set();
  private messageHandler: (event: MessageEvent) => void;
  private remoteSyncSuppressUntil = 0;
  private lastKnownState = { currentTime: 0, duration: 0, playing: false, lastUpdatedAt: 0 };

  constructor(public iframe: HTMLIFrameElement) {
    this.messageHandler = (event: MessageEvent) => {
      // Strictly validate allowed origin
      if (!event.origin || (event.origin !== 'https://vidzen.fun' && event.origin !== 'https://www.vidzen.fun')) {
        return;
      }
      // Strictly validate source window matches iframe
      if (this.iframe.contentWindow && event.source !== this.iframe.contentWindow) {
        return;
      }

      this.targetOrigin = event.origin;
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      const payload = data.type === 'PLAYER_EVENT' ? data.data : data;
      if (!payload || typeof payload !== 'object') return;

      const eventType = payload.event || payload.action || payload.type;
      if (!eventType) return;

      let normalisedType: NormalisedPlayerEvent['event'] = 'playerstatus';
      if (eventType === 'playerstatus' || eventType === 'status') {
        normalisedType = 'playerstatus';
      } else if (eventType === 'play' || eventType === 'playing') {
        normalisedType = 'play';
      } else if (eventType === 'pause' || eventType === 'paused') {
        normalisedType = 'pause';
      } else if (eventType === 'seek' || eventType === 'seeked') {
        normalisedType = 'seeked';
      } else if (eventType === 'timeupdate') {
        normalisedType = 'timeupdate';
      } else if (eventType === 'ended') {
        normalisedType = 'ended';
      }

      const rawTime = payload.currentTime ?? payload.time;
      const currentTime = typeof rawTime === 'number' && isFinite(rawTime) && rawTime >= 0 ? rawTime : this.lastKnownState.currentTime;
      const duration = typeof payload.duration === 'number' && isFinite(payload.duration) && payload.duration > 0 ? payload.duration : this.lastKnownState.duration;
      const playing =
        typeof payload.playing === 'boolean'
          ? payload.playing
          : typeof payload.isPlaying === 'boolean'
          ? payload.isPlaying
          : normalisedType === 'play'
          ? true
          : normalisedType === 'pause' || normalisedType === 'ended'
          ? false
          : this.lastKnownState.playing;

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
        muted: Boolean(payload.muted),
        volume: typeof payload.volume === 'number' ? payload.volume : 1,
        raw: payload
      };

      this.listeners.forEach((cb) => cb(normalisedEvent));
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('message', this.messageHandler);
    }
  }

  markRemoteSyncApplied(windowMs = 700): void {
    this.remoteSyncSuppressUntil = Math.max(this.remoteSyncSuppressUntil, Date.now() + windowMs);
  }

  isWithinRemoteSyncWindow(): boolean {
    return Date.now() < this.remoteSyncSuppressUntil;
  }

  getLastKnownState() {
    return { ...this.lastKnownState };
  }

  private postCommand(cmd: string, extra: Record<string, any> = {}) {
    if (!this.iframe || !this.iframe.contentWindow) return;
    try {
      this.iframe.contentWindow.postMessage(
        {
          command: cmd,
          ...extra
        },
        this.targetOrigin
      );
    } catch {
      // Cross-origin frame might be mid-navigation
    }
  }

  requestStatus(): void {
    this.postCommand('getStatus');
  }

  play(time?: number): void {
    this.markRemoteSyncApplied(750);
    if (typeof time === 'number' && isFinite(time) && time >= 0) {
      this.postCommand('play', { time });
    } else {
      this.postCommand('play');
    }
  }

  pause(time?: number): void {
    this.markRemoteSyncApplied(750);
    if (typeof time === 'number' && isFinite(time) && time >= 0) {
      this.postCommand('pause', { time });
    } else {
      this.postCommand('pause');
    }
  }

  seek(time: number): void {
    if (typeof time === 'number' && isFinite(time) && time >= 0) {
      this.markRemoteSyncApplied(800);
      this.postCommand('seek', { time });
    }
  }

  setMuted(muted: boolean): void {
    this.postCommand('mute', { muted });
  }

  setVolume(level: number): void {
    this.postCommand('volume', { level: Math.max(0, Math.min(1, level)) });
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
