// ULTRA+ CineSRC Watch Party adapter using the documented, origin-checked postMessage API.
import { NormalisedPlayerEvent, WatchPartyPlayerAdapter } from './WatchPartyPlayerAdapter';
const CINESRC_ORIGIN = 'https://cinesrc.st';

type CineSRCMessage = {
  type?: string; event?: string; command?: string; result?: unknown;
  data?: Record<string, unknown>; currentTime?: number; duration?: number;
  season?: number; episode?: number; internalNavigation?: boolean;
  [key: string]: unknown;
};

export class CinesrcWatchPartyAdapter implements WatchPartyPlayerAdapter {
  public providerId = 'cinesrc';
  private listeners = new Set<(event: NormalisedPlayerEvent) => void>();
  private remoteSyncSuppressUntil = 0;
  private lastKnownState = { currentTime: 0, duration: 0, playing: false, lastUpdatedAt: 0 };
  private messageHandler: (event: MessageEvent) => void;

  constructor(public iframe: HTMLIFrameElement) {
    this.messageHandler = (event: MessageEvent) => {
      if (event.origin !== CINESRC_ORIGIN || !this.iframe.contentWindow || event.source !== this.iframe.contentWindow) return;
      const message = event.data as CineSRCMessage;
      if (!message || typeof message !== 'object') return;
      const payload = message.data && typeof message.data === 'object' ? { ...message, ...message.data } : message;
      const eventType = String(payload.event || payload.type || '').toLowerCase().replace(/^cinesrc:/, '');
      if (eventType === 'ready') { this.requestStatus(); return; }
      if (eventType === 'response') { this.handleResponse(payload); return; }

      const currentTime = this.validNumber(payload.currentTime, this.lastKnownState.currentTime);
      const duration = this.validPositiveNumber(payload.duration, this.lastKnownState.duration);
      let type: NormalisedPlayerEvent['event'] | null = null;
      if (eventType === 'play') { type = 'play'; this.lastKnownState.playing = true; }
      else if (eventType === 'pause') { type = 'pause'; this.lastKnownState.playing = false; }
      else if (eventType === 'seeked') type = 'seeked';
      else if (eventType === 'timeupdate') type = 'timeupdate';
      else if (eventType === 'ended') { type = 'ended'; this.lastKnownState.playing = false; }
      else if (eventType === 'loadedmetadata') type = 'playerstatus';
      else if (eventType === 'nextepisode') {
        const seasonNumber = this.integer(payload.season, 0);
        const episodeNumber = this.integer(payload.episode, 1);
        if (seasonNumber === null || episodeNumber === null) return;
        this.updateState(currentTime, duration);
        this.emit({ event: 'episode_change', ...this.lastKnownState, seasonNumber, episodeNumber,
          internalNavigation: payload.internalNavigation === true, raw: payload });
        return;
      } else return;

      if (!type) return;
      this.updateState(currentTime, duration);
      this.emit({ event: type, ...this.lastKnownState, raw: payload });
    };
    if (typeof window !== 'undefined') window.addEventListener('message', this.messageHandler);
  }

  private validNumber(value: unknown, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
  }
  private validPositiveNumber(value: unknown, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
  }
  private integer(value: unknown, minimum: number): number | null {
    const n = Number(value);
    return Number.isInteger(n) && n >= minimum ? n : null;
  }
  private updateState(currentTime: number, duration: number): void {
    this.lastKnownState = { ...this.lastKnownState, currentTime, duration, lastUpdatedAt: Date.now() };
  }
  private emit(event: NormalisedPlayerEvent): void { this.listeners.forEach((listener) => listener(event)); }
  private postCommand(command: string, args?: unknown[]): void {
    if (!this.iframe?.contentWindow) return;
    try {
      this.iframe.contentWindow.postMessage({ type: 'cinesrc:command', command, ...(args ? { args } : {}) }, CINESRC_ORIGIN);
    } catch { /* iframe may be navigating */ }
  }
  private handleResponse(payload: CineSRCMessage): void {
    const command = String(payload.command || '').toLowerCase();
    const result = payload.result;
    if (command === 'getcurrenttime' && typeof result === 'number' && Number.isFinite(result)) this.lastKnownState.currentTime = Math.max(0, result);
    else if (command === 'getduration' && typeof result === 'number' && Number.isFinite(result)) this.lastKnownState.duration = Math.max(0, result);
    else if (command === 'getpaused' && typeof result === 'boolean') this.lastKnownState.playing = !result;
    else return;
    this.lastKnownState.lastUpdatedAt = Date.now();
    this.emit({ event: 'playerstatus', ...this.lastKnownState, raw: payload });
  }
  markRemoteSyncApplied(windowMs = 900): void { this.remoteSyncSuppressUntil = Math.max(this.remoteSyncSuppressUntil, Date.now() + windowMs); }
  isWithinRemoteSyncWindow(): boolean { return Date.now() < this.remoteSyncSuppressUntil; }
  getLastKnownState() { return { ...this.lastKnownState }; }
  requestStatus(): void { this.postCommand('getCurrentTime'); this.postCommand('getDuration'); this.postCommand('getPaused'); }
  play(time?: number): void { this.markRemoteSyncApplied(1000); if (typeof time === 'number' && Number.isFinite(time) && time >= 0) this.postCommand('seek', [time]); this.postCommand('play'); }
  pause(time?: number): void { this.markRemoteSyncApplied(1000); if (Number.isFinite(time) && (time as number) >= 0) this.postCommand('seek', [time as number]); this.postCommand('pause'); }
  seek(time: number): void { if (Number.isFinite(time) && time >= 0) { this.markRemoteSyncApplied(1000); this.postCommand('seek', [time]); } }
  setVolume(level: number): void { if (Number.isFinite(level)) this.postCommand('setVolume', [Math.max(0, Math.min(1, level))]); }
  setMuted(muted: boolean): void { this.postCommand('setMuted', [Boolean(muted)]); }
  subscribe(callback: (event: NormalisedPlayerEvent) => void): () => void { this.listeners.add(callback); return () => this.listeners.delete(callback); }
  dispose(): void { this.listeners.clear(); if (typeof window !== 'undefined') window.removeEventListener('message', this.messageHandler); }
}
