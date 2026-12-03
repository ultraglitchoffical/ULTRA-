// ULTRA+ Independent Watch Party Socket.IO & REST Client
// Connects directly to standalone Node.js + Socket.IO Watch Party backend (e.g. Railway deployment)

import { io, Socket } from 'socket.io-client';
import { WatchPartyConnectionState } from '../types/watchParty';

const RUNTIME_URL_OVERRIDE_KEY = 'ultra_watch_party_server_override';

function sanitizeServerUrl(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.protocol === 'http:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolveWatchPartyServerUrl(): {
  url: string | null;
  source: 'env' | 'override' | 'local_dev_default' | 'unconfigured';
} {
  const envUrl = sanitizeServerUrl(import.meta.env.VITE_WATCH_PARTY_SERVER_URL);
  if (envUrl) {
    return { url: envUrl, source: 'env' };
  }

  if (typeof window !== 'undefined') {
    try {
      const override = sanitizeServerUrl(localStorage.getItem(RUNTIME_URL_OVERRIDE_KEY));
      if (override) {
        return { url: override, source: 'override' };
      }
    } catch {}

    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return { url: 'http://127.0.0.1:4000', source: 'local_dev_default' };
    }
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
    const clean = sanitizeServerUrl(url);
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
  private stateListeners: Set<(state: WatchPartyConnectionState) => void> = new Set();

  getConnectionState(): WatchPartyConnectionState {
    const { url } = resolveWatchPartyServerUrl();
    if (!url) return 'unconfigured';
    return this.connectionState;
  }

  subscribeConnectionState(cb: (state: WatchPartyConnectionState) => void): () => void {
    this.stateListeners.add(cb);
    cb(this.getConnectionState());
    return () => {
      this.stateListeners.delete(cb);
    };
  }

  private setState(next: WatchPartyConnectionState) {
    this.connectionState = next;
    this.stateListeners.forEach((cb) => cb(next));
  }

  ensureConnected(): Socket | null {
    const { url } = resolveWatchPartyServerUrl();
    if (!url) {
      this.setState('unconfigured');
      return null;
    }

    if (this.socket && this.activeUrl === url) {
      if (!this.socket.connected) {
        this.setState('connecting');
        this.socket.connect();
      }
      return this.socket;
    }

    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    this.activeUrl = url;
    this.setState('connecting');

    const socket = io(url, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 8000,
      timeout: 12000
    });

    socket.on('connect', () => {
      this.setState('connected');
    });

    socket.on('reconnect_attempt', () => {
      this.setState('reconnecting');
    });

    socket.on('reconnect', () => {
      this.setState('connected');
    });

    socket.on('connect_error', () => {
      this.setState(socket.active ? 'reconnecting' : 'unavailable');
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

  emitWithAck<T = any>(event: string, payload: unknown, timeoutMs = 8000): Promise<{ ok: boolean; error?: string; code?: string; data?: T }> {
    const socket = this.ensureConnected();
    if (!socket) {
      return Promise.resolve({ ok: false, error: 'Watch Party backend server is not configured.' });
    }

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        resolve({ ok: false, error: 'Request timed out waiting for Watch Party server.' });
      }, timeoutMs);

      socket.emit(event, payload, (response: { ok: boolean; error?: string; code?: string; data?: T }) => {
        clearTimeout(timer);
        resolve(response || { ok: false, error: 'Empty server acknowledgement.' });
      });
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.activeUrl = null;
    this.setState(resolveWatchPartyServerUrl().url ? 'disconnected' : 'unconfigured');
  }
}

export const watchPartySocketClient = new WatchPartySocketClient();
