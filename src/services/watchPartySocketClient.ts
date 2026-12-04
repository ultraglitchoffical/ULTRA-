// ULTRA+ Independent Watch Party Socket.IO & REST Client
// Connects directly to standalone Node.js + Socket.IO Watch Party backend (e.g. Railway deployment)

import { io, Socket } from 'socket.io-client';
import { WatchPartyConnectionState } from '../types/watchParty';

const RUNTIME_URL_OVERRIDE_KEY = 'ultra_watch_party_server_override';

export function sanitizeWatchPartyServerUrl(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (
      parsed.protocol === 'http:' &&
      parsed.hostname !== 'localhost' &&
      parsed.hostname !== '127.0.0.1'
    ) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function isLocalDevelopmentHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

export function resolveWatchPartyServerUrl(): {
  url: string | null;
  source: 'env' | 'override' | 'local_dev_default' | 'unconfigured';
} {
  if (typeof window !== 'undefined') {
    try {
      const override = sanitizeWatchPartyServerUrl(localStorage.getItem(RUNTIME_URL_OVERRIDE_KEY));
      if (override) {
        return { url: override, source: 'override' };
      }
    } catch {}
  }

  const envUrl = sanitizeWatchPartyServerUrl(import.meta.env.VITE_WATCH_PARTY_SERVER_URL);
  if (envUrl) {
    return { url: envUrl, source: 'env' };
  }

  if (isLocalDevelopmentHost()) {
    return { url: 'http://127.0.0.1:4000', source: 'local_dev_default' };
  }

  return { url: null, source: 'unconfigured' };
}

export function setWatchPartyServerUrlOverride(url: string | null): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (!url || !url.trim()) {
      localStorage.removeItem(RUNTIME_URL_OVERRIDE_KEY);
      watchPartySocketClient.disconnect();
      return true;
    }
    const clean = sanitizeWatchPartyServerUrl(url);
    if (!clean) return false;
    localStorage.setItem(RUNTIME_URL_OVERRIDE_KEY, clean);
    watchPartySocketClient.disconnect();
    return true;
  } catch {
    return false;
  }
}

export class WatchPartySocketClient {
  private socket: Socket | null = null;
  private activeUrl: string | null = null;
  private connectionState: WatchPartyConnectionState = 'idle';
  private lastError: string | null = null;
  private failedAttempts = 0;
  private hasConnectedOnce = false;
  private stateListeners: Set<(state: WatchPartyConnectionState) => void> = new Set();

  getConnectionState(): WatchPartyConnectionState {
    const { url } = resolveWatchPartyServerUrl();
    if (!url) return 'unconfigured';
    return this.connectionState;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  subscribeConnectionState(cb: (state: WatchPartyConnectionState) => void): () => void {
    this.stateListeners.add(cb);
    cb(this.getConnectionState());
    return () => {
      this.stateListeners.delete(cb);
    };
  }

  setConnectionStatus(next: WatchPartyConnectionState, errorMessage?: string | null): void {
    if (errorMessage !== undefined) {
      this.lastError = errorMessage;
    }
    this.setState(next);
  }

  private setState(next: WatchPartyConnectionState) {
    this.connectionState = next;
    this.stateListeners.forEach((cb) => cb(next));
  }

  ensureConnected(authToken?: string | null): Socket | null {
    const { url } = resolveWatchPartyServerUrl();
    if (!url) {
      this.lastError = 'VITE_WATCH_PARTY_SERVER_URL is not configured.';
      this.setState('unconfigured');
      return null;
    }

    if (this.socket && this.activeUrl === url) {
      if (authToken) {
        this.socket.auth = { token: authToken };
      }
      if (!this.socket.connected) {
        this.setState(this.hasConnectedOnce ? 'reconnecting' : 'connecting');
        this.socket.connect();
      }
      return this.socket;
    }

    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }

    this.activeUrl = url;
    this.failedAttempts = 0;
    this.hasConnectedOnce = false;
    this.lastError = null;
    this.setState('connecting');

    const socket = io(url, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 8000,
      timeout: 12000,
      auth: authToken ? { token: authToken } : undefined
    });

    socket.on('connect', () => {
      this.hasConnectedOnce = true;
      this.failedAttempts = 0;
      this.lastError = null;
      this.setState('connected');
    });

    socket.io.on('reconnect_attempt', () => {
      this.setState('reconnecting');
    });

    socket.io.on('reconnect', () => {
      this.failedAttempts = 0;
      this.lastError = null;
      this.setState('connected');
    });

    socket.io.on('reconnect_failed', () => {
      this.lastError = 'Unable to reconnect to Watch Party server after multiple attempts.';
      this.setState('connection_failed');
    });

    socket.on('connect_error', (err: any) => {
      this.failedAttempts += 1;
      this.lastError = err?.message || 'Watch Party Socket.IO connection error.';
      if (!socket.active || (!this.hasConnectedOnce && this.failedAttempts >= 3)) {
        this.setState('connection_failed');
      } else {
        this.setState('reconnecting');
      }
    });

    socket.on('disconnect', (reason) => {
      if (reason === 'io client disconnect') {
        this.setState('disconnected');
      } else {
        this.setState('reconnecting');
      }
    });

    this.socket = socket;
    return socket;
  }

  getSocket(): Socket | null {
    return this.socket;
  }

  emitWithAck<T = any>(
    event: string,
    payload: unknown,
    timeoutMs = 8000
  ): Promise<{ ok: boolean; error?: string; code?: string; data?: T }> {
    const socket = this.ensureConnected();
    if (!socket) {
      return Promise.resolve({
        ok: false,
        code: 'UNCONFIGURED',
        error: 'Watch Party backend server is not configured.'
      });
    }

    if (
      this.connectionState === 'connection_failed' ||
      this.connectionState === 'auth_rejected' ||
      this.connectionState === 'room_unavailable'
    ) {
      socket.connect();
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = (res: { ok: boolean; error?: string; code?: string; data?: T }) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(res);
      };

      const timer = setTimeout(() => {
        finish({
          ok: false,
          code: 'TIMEOUT',
          error: this.lastError || 'Request timed out waiting for Watch Party server.'
        });
      }, timeoutMs);

      socket.emit(
        event,
        payload,
        (response: { ok: boolean; error?: string; code?: string; data?: T }) => {
          finish(response || { ok: false, error: 'Empty server acknowledgement.' });
        }
      );
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.io.off('reconnect_attempt');
      this.socket.io.off('reconnect');
      this.socket.io.off('reconnect_failed');
      this.socket.disconnect();
      this.socket = null;
    }
    this.activeUrl = null;
    this.hasConnectedOnce = false;
    this.failedAttempts = 0;
    this.lastError = null;
    this.setState(resolveWatchPartyServerUrl().url ? 'disconnected' : 'unconfigured');
  }
}

export const watchPartySocketClient = new WatchPartySocketClient();
