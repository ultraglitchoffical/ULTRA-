// ULTRA+ Independent Watch Party Service
// Powered by Standalone Node.js + Socket.IO Backend (Zero Mandatory Supabase SQL Dependency)

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  WatchPartyData,
  WatchPartyPublicSummary,
  WatchPartyDirectorySummary,
  WatchPartyRoomPreview,
  WatchPartyChatMessage,
  WatchPartyPermissions,
  WatchPartyPlaybackSyncEvent,
  QuickReactionEvent,
  WatchPartyConnectionState,
  WatchPartyParticipant,
  WatchPartyServerId,
  WatchPartyInvitationSummary,
  WatchPartyReportSummary,
  WatchPartyChatReplyRef,
  WatchPartyCustomEmojiToken,
  WatchPartyRoomTheme,
  WatchPartySoundboardPermission,
  SoundboardPlayEvent,
  WatchPartyAdminRoomsResponse,
  WatchPartyCleanupLogEntry,
  WatchPartyCleanupRunResult,
  WatchPartyCleanupWorkerStats
} from '../types/watchParty';
import { ContentItem } from '../types';
import { ProfileAgePolicy } from '../types/classification';
import { isWatchPartySupportedProvider } from './playback/watchPartyAdapterFactory';
import { watchPartySocketClient, resolveWatchPartyServerUrl } from './watchPartySocketClient';
import { api } from './api';

const GUEST_ID_KEY = 'ultra_wp_guest_id';
const GUEST_NAME_KEY = 'ultra_wp_guest_name';
const GUEST_AVATAR_KEY = 'ultra_wp_guest_avatar';
const ROOM_TOKEN_STORAGE_PREFIX = 'ultra_wp_room_session_v1:';
const RECENT_ROOMS_KEY = 'ultra_wp_recent_rooms_v1';

export interface RecentWatchPartyRecord {
  roomCode: string;
  partyName: string;
  title: string;
  mediaType: 'movie' | 'tv';
  posterPath?: string | null;
  backdropPath?: string | null;
  hostName?: string;
  joinedAt: number;
}

function sanitizeAvatarClient(candidate?: string | null): string | undefined {
  if (!candidate || typeof candidate !== 'string') return undefined;
  const trimmed = candidate.trim();
  if (!trimmed) return undefined;
  if (/^preset:[a-z0-9_-]{2,24}$/i.test(trimmed)) return trimmed.toLowerCase();
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) && trimmed.length <= 65536) {
    return trimmed;
  }
  if ((trimmed.startsWith('https://') || trimmed.startsWith('http://localhost') || trimmed.startsWith('http://127.0.0.1')) && trimmed.length <= 500) {
    return trimmed;
  }
  return undefined;
}

export interface WatchPartySessionRecord {
  roomId: string;
  roomCode: string;
  participantId: string;
  sessionToken: string;
  expiresAt: number;
}

export interface WatchPartyIdentity {
  id: string;
  profileId: string;
  name: string;
  avatar?: string;
  isGuest: boolean;
  agePolicy?: ProfileAgePolicy;
}

export class WatchPartyService {
  private sessionCache: Map<string, WatchPartySessionRecord> = new Map();

  getServerConfig() {
    return resolveWatchPartyServerUrl();
  }

  isBackendConfigured(): boolean {
    return Boolean(resolveWatchPartyServerUrl().url);
  }

  subscribeConnectionState(cb: (state: WatchPartyConnectionState) => void): () => void {
    return watchPartySocketClient.subscribeConnectionState(cb);
  }

  getOrCreateGuestIdentity(
    preferredName?: string,
    agePolicy?: ProfileAgePolicy,
    preferredAvatar?: string | null
  ): WatchPartyIdentity {
    let guestId = '';
    let storedName = '';
    let storedAvatar: string | undefined;
    if (typeof window !== 'undefined') {
      try {
        guestId = sessionStorage.getItem(GUEST_ID_KEY) || localStorage.getItem(GUEST_ID_KEY) || '';
        if (!guestId) {
          guestId = `guest_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
          sessionStorage.setItem(GUEST_ID_KEY, guestId);
          localStorage.setItem(GUEST_ID_KEY, guestId);
        }
        storedName = localStorage.getItem(GUEST_NAME_KEY) || '';
        storedAvatar = sanitizeAvatarClient(localStorage.getItem(GUEST_AVATAR_KEY));
      } catch {
        guestId = `guest_${Date.now().toString(36)}`;
      }
    } else {
      guestId = `guest_${Date.now().toString(36)}`;
    }

    const finalName = (preferredName || storedName || '').trim() || `Guest ${guestId.slice(-4).toUpperCase()}`;
    if (preferredName && preferredName.trim() && typeof window !== 'undefined') {
      try {
        localStorage.setItem(GUEST_NAME_KEY, preferredName.trim().slice(0, 48));
      } catch {}
    }

    const resolvedAvatar =
      preferredAvatar === null
        ? undefined
        : sanitizeAvatarClient(preferredAvatar) ?? storedAvatar;

    return {
      id: guestId,
      profileId: guestId,
      name: finalName,
      avatar: resolvedAvatar,
      isGuest: true,
      agePolicy
    };
  }

  saveGuestDisplayName(name: string): void {
    if (typeof window === 'undefined' || !name.trim()) return;
    try {
      localStorage.setItem(GUEST_NAME_KEY, name.trim().slice(0, 48));
    } catch {}
  }

  getStoredGuestAvatar(): string | undefined {
    if (typeof window === 'undefined') return undefined;
    try {
      return sanitizeAvatarClient(localStorage.getItem(GUEST_AVATAR_KEY));
    } catch {
      return undefined;
    }
  }

  saveGuestAvatar(avatar?: string): void {
    if (typeof window === 'undefined') return;
    try {
      const clean = sanitizeAvatarClient(avatar);
      if (clean) {
        localStorage.setItem(GUEST_AVATAR_KEY, clean);
      } else {
        localStorage.removeItem(GUEST_AVATAR_KEY);
      }
    } catch {}
  }

  resolveMemberIdentity(
    user: { id: string; name?: string; email?: string; avatar?: string } | null | undefined,
    activeProfile: {
      id: string;
      name?: string;
      displayName?: string;
      username?: string;
      avatar?: string;
      customAvatarUrl?: string;
      privacySettings?: {
        showWatchPartyIdentity?: boolean;
      };
      watchPartyIdentity?: {
        displayNameType?: 'profile_name' | 'username' | 'custom';
        customPartyName?: string;
        avatarType?: 'profile' | 'temporary';
        temporaryAvatarUrl?: string;
      };
    } | null | undefined,
    agePolicy?: ProfileAgePolicy,
    guestPreferredName?: string,
    guestPreferredAvatar?: string | null
  ): WatchPartyIdentity {
    if (user?.id) {
      const showWpIdentity = activeProfile?.privacySettings?.showWatchPartyIdentity !== false;
      const wpId = showWpIdentity ? activeProfile?.watchPartyIdentity : undefined;
      let resolvedName =
        activeProfile?.displayName ||
        activeProfile?.name ||
        user.name ||
        'ULTRA+ Member';

      if (wpId?.displayNameType === 'custom' && wpId.customPartyName?.trim()) {
        resolvedName = wpId.customPartyName.trim();
      } else if (wpId?.displayNameType === 'username' && activeProfile?.username?.trim()) {
        resolvedName = activeProfile.username.trim();
      }

      const resolvedAvatar =
        wpId?.avatarType === 'temporary' && sanitizeAvatarClient(wpId.temporaryAvatarUrl)
          ? sanitizeAvatarClient(wpId.temporaryAvatarUrl)
          : sanitizeAvatarClient(activeProfile?.customAvatarUrl) ||
            sanitizeAvatarClient(activeProfile?.avatar) ||
            sanitizeAvatarClient(user.avatar);

      return {
        id: user.id,
        profileId: activeProfile?.id || user.id,
        name: resolvedName,
        avatar: resolvedAvatar,
        isGuest: false,
        agePolicy
      };
    }

    return this.getOrCreateGuestIdentity(guestPreferredName, agePolicy, guestPreferredAvatar);
  }

  getStoredGuestName(): string {
    if (typeof window === 'undefined') return '';
    try {
      return localStorage.getItem(GUEST_NAME_KEY) || '';
    } catch {
      return '';
    }
  }

  storeRoomSession(record: WatchPartySessionRecord): void {
    this.sessionCache.set(record.roomId, record);
    if (record.roomCode) {
      this.sessionCache.set(record.roomCode.toUpperCase(), record);
    }
    if (typeof window !== 'undefined') {
      try {
        const serialized = JSON.stringify(record);
        sessionStorage.setItem(`${ROOM_TOKEN_STORAGE_PREFIX}${record.roomId}`, serialized);
        if (record.roomCode) {
          sessionStorage.setItem(`${ROOM_TOKEN_STORAGE_PREFIX}${record.roomCode.toUpperCase()}`, serialized);
        }
      } catch {}
    }
  }

  getStoredRoomSession(idOrCode: string): WatchPartySessionRecord | null {
    if (!idOrCode) return null;
    const clean = idOrCode.trim();
    const cached = this.sessionCache.get(clean) || this.sessionCache.get(clean.toUpperCase());
    if (cached && cached.expiresAt > Date.now()) {
      return cached;
    }

    if (typeof window !== 'undefined') {
      try {
        const raw =
          sessionStorage.getItem(`${ROOM_TOKEN_STORAGE_PREFIX}${clean}`) ||
          sessionStorage.getItem(`${ROOM_TOKEN_STORAGE_PREFIX}${clean.toUpperCase()}`);
        if (raw) {
          const parsed = JSON.parse(raw) as WatchPartySessionRecord;
          if (parsed && parsed.sessionToken && parsed.expiresAt > Date.now()) {
            this.sessionCache.set(parsed.roomId, parsed);
            if (parsed.roomCode) this.sessionCache.set(parsed.roomCode.toUpperCase(), parsed);
            return parsed;
          }
        }
      } catch {}
    }
    return null;
  }

  clearRoomSession(idOrCode: string, roomCode?: string): void {
    this.sessionCache.delete(idOrCode);
    if (roomCode) this.sessionCache.delete(roomCode.toUpperCase());
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem(`${ROOM_TOKEN_STORAGE_PREFIX}${idOrCode}`);
        if (roomCode) {
          sessionStorage.removeItem(`${ROOM_TOKEN_STORAGE_PREFIX}${roomCode.toUpperCase()}`);
        }
      } catch {}
    }
  }

  private async getOptionalSupabaseAccessToken(forceRefresh = false): Promise<string | null> {
    if (!isSupabaseConfigured) return null;
    try {
      if (forceRefresh) {
        const refreshed = await supabase.auth.refreshSession();
        return refreshed.data?.session?.access_token || null;
      }
      const { data } = await supabase.auth.getSession();
      const session = data?.session;
      if (!session) return null;

      // Proactively refresh if token is within 30s of expiry
      if (session.expires_at && session.expires_at * 1000 - Date.now() < 30_000) {
        const refreshed = await supabase.auth.refreshSession();
        return refreshed.data?.session?.access_token || session.access_token || null;
      }
      return session.access_token || null;
    } catch {
      return null;
    }
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    options?: { roomSessionRoomId?: string; retryOnAuthExpired?: boolean }
  ): Promise<T> {
    const { url } = resolveWatchPartyServerUrl();
    if (!url) {
      throw new Error('Watch Party backend server URL is not configured (VITE_WATCH_PARTY_SERVER_URL).');
    }

    const executeFetch = async (forceRefreshToken: boolean): Promise<{ response: Response; data: any }> => {
      const token = await this.getOptionalSupabaseAccessToken(forceRefreshToken);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...((init.headers as Record<string, string>) || {})
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      if (options?.roomSessionRoomId) {
        const roomSession = this.getStoredRoomSession(options.roomSessionRoomId);
        if (roomSession?.sessionToken) {
          headers['X-Watch-Party-Session'] = roomSession.sessionToken;
        }
      }

      let response: Response;
      try {
        response = await fetch(`${url}${path}`, {
          ...init,
          headers
        });
      } catch {
        throw new Error(`Unable to reach Watch Party server at ${url}. Ensure the backend is running.`);
      }

      const data = await response.json().catch(() => ({}));
      return { response, data };
    };

    let { response, data } = await executeFetch(false);

    // Retry once automatically if Supabase JWT expired in flight
    if (
      response.status === 401 &&
      data?.code === 'AUTH_EXPIRED' &&
      options?.retryOnAuthExpired !== false &&
      isSupabaseConfigured
    ) {
      ({ response, data } = await executeFetch(true));
    }

    if (!response.ok || data?.ok === false) {
      const err: any = new Error(data?.error || `Watch Party request failed (${response.status})`);
      err.status = response.status;
      err.code = data?.code;
      throw err;
    }
    return data as T;
  }

  async checkHealth(): Promise<{
    reachable: boolean;
    url: string | null;
    storageMode?: string;
    supabasePersistence?: { enabled: boolean; mode: string; jwksConfigured?: boolean };
    publicRoomCount?: number;
    cinesrcSyncSupported?: boolean;
    error?: string;
  }> {
    const { url } = resolveWatchPartyServerUrl();
    if (!url) {
      return { reachable: false, url: null, error: 'VITE_WATCH_PARTY_SERVER_URL not configured.' };
    }
    try {
      const res = await fetch(`${url}/health`);
      if (!res.ok) {
        return { reachable: false, url, error: `Health check returned HTTP ${res.status}` };
      }
      const data = await res.json();
      let cinesrcSyncSupported: boolean | undefined;
      try {
        const provRes = await fetch(`${url}/api/providers`);
        if (provRes.ok) {
          const provJson = await provRes.json();
          const cinesrc = Array.isArray(provJson?.providers)
            ? provJson.providers.find((p: any) => String(p?.id || '').toLowerCase() === 'cinesrc')
            : undefined;
          if (cinesrc) {
            cinesrcSyncSupported = Boolean(cinesrc.supportsWatchPartySync);
          }
        }
      } catch {
        // Optional capability probe
      }
      return {
        reachable: data?.status === 'ok',
        url,
        storageMode: data?.storageMode,
        supabasePersistence: data?.supabasePersistence,
        publicRoomCount: data?.publicRoomCount,
        cinesrcSyncSupported
      };
    } catch (err: any) {
      return { reachable: false, url, error: err?.message || 'Backend unreachable.' };
    }
  }

  async getIceServers(participantId?: string): Promise<{
    iceServers: RTCIceServer[];
    hasTurn: boolean;
    maxRecommendedMeshPeers: number;
  }> {
    try {
      const q = participantId ? `?participantId=${encodeURIComponent(participantId)}` : '';
      const res = await this.request<{
        iceServers: RTCIceServer[];
        hasTurn: boolean;
        maxRecommendedMeshPeers: number;
      }>(`/api/ice-servers${q}`);
      return res;
    } catch {
      return {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' }
        ],
        hasTurn: false,
        maxRecommendedMeshPeers: 6
      };
    }
  }

  async createParty(params: {
    partyName: string;
    content: ContentItem;
    hostId: string;
    hostProfileId: string;
    hostName: string;
    hostAvatar?: string;
    isGuest?: boolean;
    privacy?: 'public' | 'private';
    password?: string;
    server?: WatchPartyServerId;
    seasonNumber?: number;
    episodeNumber?: number;
    hostApprovalRequired?: boolean;
    globalMicAllowed?: boolean;
    globalCameraAllowed?: boolean;
    followersCanControlPlayback?: boolean;
    lockWhenStarted?: boolean;
    autoFullscreenOnJoin?: boolean;
    maxParticipants?: number;
    hostAgePolicy?: ProfileAgePolicy;
  }): Promise<WatchPartyData> {
    const server: WatchPartyServerId = isWatchPartySupportedProvider(params.server)
      ? (params.server as WatchPartyServerId)
      : 'cinesrc';

    const res = await this.request<{
      room: WatchPartyData;
      participant: WatchPartyParticipant;
      sessionToken: string;
      tokenExpiresAt: number;
    }>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify({
        partyName: params.partyName,
        content: {
          id: params.content.id || params.content.tmdbId,
          tmdbId: params.content.tmdbId || params.content.id,
          type: params.content.type,
          title: params.content.title,
          posterPath: params.content.posterPath,
          backdropPath: params.content.backdropPath,
          overview: params.content.overview,
          releaseDate: params.content.releaseDate,
          year: params.content.year,
          rating: params.content.rating,
          certification: params.content.certification || params.content.contentRating
        },
        host: {
          participantId: params.hostId,
          profileId: params.hostProfileId,
          name: params.hostName,
          avatar: params.hostAvatar,
          isGuest: params.isGuest !== false,
          maxAgeBand: params.hostAgePolicy?.maxAgeBand,
          ratingRegion: params.hostAgePolicy?.ratingRegion
        },
        privacy: params.privacy || 'private',
        password: params.password || undefined,
        server,
        seasonNumber: params.seasonNumber,
        episodeNumber: params.episodeNumber,
        hostApprovalRequired: params.hostApprovalRequired,
        globalMicAllowed: params.globalMicAllowed,
        globalCameraAllowed: params.globalCameraAllowed,
        followersCanControlPlayback: params.followersCanControlPlayback,
        lockWhenStarted: params.lockWhenStarted,
        autoFullscreenOnJoin: params.autoFullscreenOnJoin,
        maxParticipants: params.maxParticipants
      })
    });

    this.storeRoomSession({
      roomId: res.room.id,
      roomCode: res.room.roomCode || res.room.customCode || res.room.id,
      participantId: res.participant.id,
      sessionToken: res.sessionToken,
      expiresAt: res.tokenExpiresAt
    });

    return this.normalizeRoomData(res.room);
  }

  async previewParty(codeOrId: string): Promise<WatchPartyRoomPreview | null> {
    try {
      const res = await this.request<{ room: WatchPartyRoomPreview }>(
        `/api/rooms/${encodeURIComponent(codeOrId.trim())}/preview`
      );
      return res.room;
    } catch (err: any) {
      if (err?.status === 404) return null;
      throw err;
    }
  }

  async joinParty(
    codeOrId: string,
    participant: {
      id: string;
      profileId: string;
      name: string;
      avatar?: string;
      isGuest?: boolean;
      password?: string;
      inviteToken?: string;
      agePolicy?: ProfileAgePolicy;
    }
  ): Promise<{
    status:
      | 'joined'
      | 'waiting_approval'
      | 'locked'
      | 'ended'
      | 'full'
      | 'password_required'
      | 'invalid_password'
      | 'invalid_invite'
      | 'banned'
      | 'unauthorized'
      | 'forbidden_profile'
      | 'error';
    party?: WatchPartyData;
    participant?: WatchPartyParticipant;
    message?: string;
  }> {
    try {
      const res = await this.request<{
        status: 'joined' | 'waiting_approval';
        room: WatchPartyData;
        participant: WatchPartyParticipant;
        sessionToken: string;
        tokenExpiresAt: number;
      }>(`/api/rooms/${encodeURIComponent(codeOrId.trim())}/join`, {
        method: 'POST',
        body: JSON.stringify({
          participantId: participant.id,
          profileId: participant.profileId,
          name: participant.name,
          avatar: participant.avatar,
          isGuest: participant.isGuest !== false,
          password: participant.password,
          inviteToken: participant.inviteToken,
          maxAgeBand: participant.agePolicy?.maxAgeBand,
          ratingRegion: participant.agePolicy?.ratingRegion
        })
      });

      this.storeRoomSession({
        roomId: res.room.id,
        roomCode: res.room.roomCode || res.room.customCode || res.room.id,
        participantId: res.participant.id,
        sessionToken: res.sessionToken,
        expiresAt: res.tokenExpiresAt
      });

      return {
        status: res.status,
        party: this.normalizeRoomData(res.room),
        participant: res.participant
      };
    } catch (err: any) {
      const code = String(err?.code || '').toLowerCase();
      if (
        code === 'password_required' ||
        code === 'invalid_password' ||
        code === 'invalid_invite' ||
        code === 'locked' ||
        code === 'ended' ||
        code === 'full' ||
        code === 'banned' ||
        code === 'unauthorized' ||
        code === 'forbidden_profile'
      ) {
        return {
          status: code as any,
          message: err.message
        };
      }
      return {
        status: 'error',
        message: err?.message || 'Unable to join Watch Party room.'
      };
    }
  }

  async getPublicParties(): Promise<WatchPartyPublicSummary[]> {
    if (!this.isBackendConfigured()) return [];
    const res = await this.request<{ rooms: WatchPartyPublicSummary[] }>('/api/rooms');
    return res.rooms || [];
  }

  async getPublicDirectoryState(): Promise<{
    rooms: WatchPartyPublicSummary[];
    summary: WatchPartyDirectorySummary;
  }> {
    if (!this.isBackendConfigured()) {
      return { rooms: [], summary: { totalRoomsOnline: 0, totalPeopleWatching: 0 } };
    }
    const res = await this.request<{
      rooms: WatchPartyPublicSummary[];
      summary?: WatchPartyDirectorySummary;
    }>('/api/rooms');
    const rooms = res.rooms || [];
    const summary: WatchPartyDirectorySummary = res.summary || {
      totalRoomsOnline: rooms.length,
      totalPeopleWatching: rooms.reduce((acc, r) => acc + Math.max(0, Number(r.participantCount || 0)), 0)
    };
    return { rooms, summary };
  }

  subscribeToPublicParties(
    callback: (parties: WatchPartyPublicSummary[]) => void,
    onError?: (err: Error) => void,
    onSummary?: (summary: WatchPartyDirectorySummary) => void
  ): () => void {
    if (!this.isBackendConfigured()) {
      callback([]);
      onSummary?.({ totalRoomsOnline: 0, totalPeopleWatching: 0 });
      return () => {};
    }

    this.getPublicDirectoryState()
      .then(({ rooms, summary }) => {
        callback(rooms);
        onSummary?.(summary);
      })
      .catch((err) => onError?.(err instanceof Error ? err : new Error('Unable to load public directory')));

    const socket = watchPartySocketClient.ensureConnected();
    if (!socket) {
      return () => {};
    }

    const onDirectory = (rooms: WatchPartyPublicSummary[]) => {
      const list = rooms || [];
      callback(list);
      onSummary?.({
        totalRoomsOnline: list.length,
        totalPeopleWatching: list.reduce((acc, r) => acc + Math.max(0, Number(r.participantCount || 0)), 0)
      });
    };

    const onDirectorySummary = (summary: WatchPartyDirectorySummary) => {
      if (summary) onSummary?.(summary);
    };

    const doSubscribe = () => {
      socket.emit('directory:subscribe');
    };

    socket.on('directory:public_rooms', onDirectory);
    socket.on('directory:summary', onDirectorySummary);
    socket.on('connect', doSubscribe);
    if (socket.connected) {
      doSubscribe();
    }

    return () => {
      socket.off('directory:public_rooms', onDirectory);
      socket.off('directory:summary', onDirectorySummary);
      socket.off('connect', doSubscribe);
      if (socket.connected) {
        socket.emit('directory:unsubscribe');
      }
    };
  }

  subscribeToParty(
    roomId: string,
    sessionToken: string,
    callbacks: {
      onSnapshot: (data: WatchPartyData) => void;
      onPlaybackSync: (cmd: WatchPartyPlaybackSyncEvent) => void;
      onChatMessage: (msg: WatchPartyChatMessage) => void;
      onReaction: (reaction: QuickReactionEvent) => void;
      onHostPermissionChange: (perm: WatchPartyPermissions) => void;
      onHostChanged?: (payload: {
        roomId: string;
        newHostId: string;
        newHostName: string;
        previousHostId?: string;
        reason: string;
      }) => void;
      onAdmitted?: (snapshot: WatchPartyData) => void;
      onRejected?: (reason: string) => void;
      onKicked?: (reason: string) => void;
      onRoomEnded?: (reason: string) => void;
      onAuthRejected?: (reason: string) => void;
      onRoomUnavailable?: (reason: string) => void;
      onSoundboardPlay?: (event: SoundboardPlayEvent) => void;
      onError?: (err: Error) => void;
    }
  ): () => void {
    const socket = watchPartySocketClient.ensureConnected();
    if (!socket) {
      callbacks.onError?.(new Error('Watch Party backend server is not configured.'));
      return () => {};
    }

    let disposed = false;

    const subscribeRoom = () => {
      if (disposed) return;
      socket.emit('room:subscribe', { roomId, sessionToken }, (ack: any) => {
        if (disposed) return;
        if (!ack?.ok) {
          const code = String(ack?.code || '').toUpperCase();
          const message = ack?.error || 'Failed to subscribe to Watch Party room.';
          if (code === 'UNAUTHORIZED' || code === 'FORBIDDEN') {
            watchPartySocketClient.setConnectionStatus('auth_rejected', message);
            callbacks.onAuthRejected?.(message);
          } else if (code === 'NOT_FOUND') {
            watchPartySocketClient.setConnectionStatus('room_unavailable', message);
            callbacks.onRoomUnavailable?.(message);
          } else {
            watchPartySocketClient.setConnectionStatus('connection_failed', message);
          }
          callbacks.onError?.(new Error(message));
        } else if (ack.data) {
          watchPartySocketClient.setConnectionStatus('connected', null);
          callbacks.onSnapshot(this.normalizeRoomData(ack.data));
        }
      });
    };

    const onSnapshot = (snap: WatchPartyData) => {
      if (snap?.id === roomId || snap?.roomCode === roomId) {
        callbacks.onSnapshot(this.normalizeRoomData(snap));
      }
    };
    const onPlayback = (cmd: WatchPartyPlaybackSyncEvent) => {
      if (cmd?.roomId === roomId) callbacks.onPlaybackSync(cmd);
    };
    const onChat = (msg: WatchPartyChatMessage) => {
      if ((msg as any)?.roomId && (msg as any).roomId !== roomId) return;
      callbacks.onChatMessage(msg);
    };
    const onReaction = (react: QuickReactionEvent) => {
      if (!react?.roomId || react.roomId === roomId) callbacks.onReaction(react);
    };
    const onPerms = (perm: WatchPartyPermissions) => {
      if ((perm as any)?.roomId && (perm as any).roomId !== roomId) return;
      callbacks.onHostPermissionChange(perm);
    };
    const onHostChanged = (payload: any) => {
      if (payload?.roomId === roomId) callbacks.onHostChanged?.(payload);
    };
    const onAdmitted = (payload: any) => {
      if (payload?.roomId === roomId && payload.snapshot) {
        callbacks.onAdmitted?.(this.normalizeRoomData(payload.snapshot));
      }
    };
    const onRejected = (payload: any) => {
      if (payload?.roomId === roomId) {
        const reason = payload.reason || 'Request rejected.';
        watchPartySocketClient.setConnectionStatus('auth_rejected', reason);
        callbacks.onRejected?.(reason);
      }
    };
    const onKicked = (payload: any) => {
      if (payload?.roomId === roomId) {
        const reason = payload.reason || 'Removed by host.';
        watchPartySocketClient.setConnectionStatus('auth_rejected', reason);
        callbacks.onKicked?.(reason);
      }
    };
    const onEnded = (payload: any) => {
      if (payload?.roomId === roomId) {
        const reason = payload.reason || 'Watch Party ended.';
        watchPartySocketClient.setConnectionStatus('room_unavailable', reason);
        callbacks.onRoomEnded?.(reason);
      }
    };

    const onSoundboardPlay = (event: SoundboardPlayEvent) => {
      if (!event?.roomId || event.roomId === roomId) callbacks.onSoundboardPlay?.(event);
    };

    socket.on('room:snapshot', onSnapshot);
    socket.on('room:playback_sync', onPlayback);
    socket.on('room:chat_message', onChat);
    socket.on('room:reaction', onReaction);
    socket.on('room:soundboard_play', onSoundboardPlay);
    socket.on('room:permissions_updated', onPerms);
    socket.on('room:host_changed', onHostChanged);
    socket.on('room:admitted', onAdmitted);
    socket.on('room:rejected', onRejected);
    socket.on('room:participant_kicked', onKicked);
    socket.on('room:ended', onEnded);
    socket.on('connect', subscribeRoom);

    if (socket.connected) {
      subscribeRoom();
    }

    return () => {
      disposed = true;
      socket.off('room:snapshot', onSnapshot);
      socket.off('room:playback_sync', onPlayback);
      socket.off('room:chat_message', onChat);
      socket.off('room:reaction', onReaction);
      socket.off('room:soundboard_play', onSoundboardPlay);
      socket.off('room:permissions_updated', onPerms);
      socket.off('room:host_changed', onHostChanged);
      socket.off('room:admitted', onAdmitted);
      socket.off('room:rejected', onRejected);
      socket.off('room:participant_kicked', onKicked);
      socket.off('room:ended', onEnded);
      socket.off('connect', subscribeRoom);
    };
  }

  async broadcastPlaybackCommand(
    roomId: string,
    action: 'play' | 'pause' | 'seek' | 'sync' | 'heartbeat' | 'buffer' | 'episode_change',
    time: number,
    options?: {
      playbackRate?: number;
      seasonNumber?: number;
      episodeNumber?: number;
      bufferStatus?: 'buffering' | 'ready' | 'playing';
      commandId?: string;
    }
  ): Promise<{ ok: boolean; error?: string }> {
    return watchPartySocketClient.emitWithAck('playback:command', {
      roomId,
      action,
      time,
      ...options
    });
  }

  async sendChatMessage(
    roomId: string,
    text: string,
    isSpoiler = false,
    options?: {
      replyTo?: WatchPartyChatReplyRef;
      customEmojis?: WatchPartyCustomEmojiToken[];
    }
  ): Promise<{ ok: boolean; error?: string; data?: WatchPartyChatMessage }> {
    return watchPartySocketClient.emitWithAck<WatchPartyChatMessage>('chat:send', {
      roomId,
      message: text,
      isSpoiler,
      ...(options?.replyTo ? { replyTo: options.replyTo } : {}),
      ...(options?.customEmojis?.length ? { customEmojis: options.customEmojis } : {})
    });
  }

  async broadcastReaction(roomId: string, emoji: string, customEmojiUrl?: string): Promise<void> {
    await watchPartySocketClient.emitWithAck('reaction:send', {
      roomId,
      emoji,
      ...(customEmojiUrl ? { customEmojiUrl } : {})
    });
  }

  async playSoundboardSound(
    roomId: string,
    payload: {
      soundId: string;
      soundboardId: string;
      soundName: string;
      audioUrl: string;
      durationMs?: number;
    }
  ): Promise<{ ok: boolean; error?: string; data?: SoundboardPlayEvent }> {
    return watchPartySocketClient.emitWithAck<SoundboardPlayEvent>('soundboard:play', {
      roomId,
      ...payload
    });
  }

  async updateSettings(
    roomId: string,
    updates: {
      partyName?: string;
      privacy?: 'public' | 'private';
      selectedServer?: WatchPartyServerId;
      globalMicAllowed?: boolean;
      globalCameraAllowed?: boolean;
      hostApprovalRequired?: boolean;
      followersCanControlPlayback?: boolean;
      chatAvailable?: boolean;
      lockWhenStarted?: boolean;
      autoFullscreenOnJoin?: boolean;
      locked?: boolean;
      soundboardsEnabled?: boolean;
      soundboardPermission?: WatchPartySoundboardPermission;
      soundboardCooldownSeconds?: number;
      roomTheme?: WatchPartyRoomTheme;
    }
  ): Promise<{ ok: boolean; error?: string }> {
    return watchPartySocketClient.emitWithAck('room:update_settings', {
      roomId,
      ...updates
    });
  }

  async admitParticipant(roomId: string, targetParticipantId: string): Promise<boolean> {
    const res = await watchPartySocketClient.emitWithAck('room:admit', { roomId, targetParticipantId });
    return res.ok;
  }

  async rejectParticipant(roomId: string, targetParticipantId: string): Promise<boolean> {
    const res = await watchPartySocketClient.emitWithAck('room:reject', { roomId, targetParticipantId });
    return res.ok;
  }

  async kickParticipant(roomId: string, targetParticipantId: string): Promise<boolean> {
    const res = await watchPartySocketClient.emitWithAck('room:kick', { roomId, targetParticipantId });
    return res.ok;
  }

  async muteParticipant(
    roomId: string,
    targetParticipantId: string,
    micAllowed: boolean,
    cameraAllowed?: boolean
  ): Promise<boolean> {
    const res = await watchPartySocketClient.emitWithAck('room:mute_participant', {
      roomId,
      targetParticipantId,
      micAllowed,
      cameraAllowed
    });
    return res.ok;
  }

  async transferHost(roomId: string, targetParticipantId: string): Promise<boolean> {
    const res = await watchPartySocketClient.emitWithAck('room:transfer_host', {
      roomId,
      targetParticipantId
    });
    return res.ok;
  }

  async endRoom(roomId: string): Promise<boolean> {
    const res = await watchPartySocketClient.emitWithAck('room:end', { roomId });
    return res.ok;
  }

  async leaveParty(roomId: string, roomCode?: string): Promise<void> {
    try {
      const socket = watchPartySocketClient.getSocket();
      if (socket && socket.connected) {
        await watchPartySocketClient.emitWithAck('room:leave', { roomId }, 2500);
      }
    } catch {
      // Proceed to clear local session regardless of server ack
    } finally {
      this.clearRoomSession(roomId, roomCode);
    }
  }

  getRecentRooms(): RecentWatchPartyRecord[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(RECENT_ROOMS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item): item is RecentWatchPartyRecord => Boolean(item && typeof item.roomCode === 'string' && item.roomCode.trim()))
        .sort((a, b) => Number(b.joinedAt || 0) - Number(a.joinedAt || 0))
        .slice(0, 8);
    } catch {
      return [];
    }
  }

  recordRecentRoom(record: Omit<RecentWatchPartyRecord, 'joinedAt'>): void {
    if (typeof window === 'undefined' || !record.roomCode?.trim()) return;
    try {
      const code = record.roomCode.trim().toUpperCase();
      const existing = this.getRecentRooms().filter((r) => r.roomCode.toUpperCase() !== code);
      const next: RecentWatchPartyRecord[] = [
        {
          roomCode: record.roomCode.trim(),
          partyName: String(record.partyName || record.title || 'Watch Party').slice(0, 80),
          title: String(record.title || record.partyName || 'Watch Party').slice(0, 80),
          mediaType: (record.mediaType === 'tv' ? 'tv' : 'movie') as 'movie' | 'tv',
          posterPath: record.posterPath ?? null,
          backdropPath: record.backdropPath ?? null,
          hostName: record.hostName ? String(record.hostName).slice(0, 48) : undefined,
          joinedAt: Date.now()
        },
        ...existing
      ].slice(0, 8);
      localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(next));
    } catch {}
  }

  removeRecentRoom(roomCode: string): void {
    if (typeof window === 'undefined' || !roomCode?.trim()) return;
    try {
      const target = roomCode.trim().toUpperCase();
      const filtered = this.getRecentRooms().filter((r) => r.roomCode.toUpperCase() !== target);
      localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(filtered));
    } catch {}
  }

  clearRecentRooms(): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(RECENT_ROOMS_KEY);
    } catch {}
  }

  async addToQueue(roomId: string, item: ContentItem): Promise<{ ok: boolean; error?: string }> {
    return watchPartySocketClient.emitWithAck('queue:action', {
      roomId,
      action: 'add',
      item: {
        tmdbId: item.tmdbId || item.id,
        title: item.title,
        type: item.type,
        posterPath: item.posterPath,
        backdropPath: item.backdropPath,
        year: item.year
      }
    });
  }

  async voteQueueItem(roomId: string, queueItemId: string): Promise<boolean> {
    const res = await watchPartySocketClient.emitWithAck('queue:action', {
      roomId,
      action: 'vote',
      queueItemId
    });
    return res.ok;
  }

  async playQueueItem(roomId: string, queueItemId: string): Promise<boolean> {
    const res = await watchPartySocketClient.emitWithAck('queue:action', {
      roomId,
      action: 'play_next',
      queueItemId
    });
    return res.ok;
  }

  async removeFromQueue(roomId: string, queueItemId: string): Promise<boolean> {
    const res = await watchPartySocketClient.emitWithAck('queue:action', {
      roomId,
      action: 'remove',
      queueItemId
    });
    return res.ok;
  }

  async fetchPersistedMessages(roomId: string): Promise<WatchPartyChatMessage[]> {
    const res = await this.request<{ messages: WatchPartyChatMessage[] }>(
      `/api/rooms/${encodeURIComponent(roomId)}/messages`,
      { method: 'GET' },
      { roomSessionRoomId: roomId }
    );
    return res.messages || [];
  }

  async listInvitations(roomId: string): Promise<WatchPartyInvitationSummary[]> {
    const res = await this.request<{ invitations: WatchPartyInvitationSummary[] }>(
      `/api/rooms/${encodeURIComponent(roomId)}/invitations`,
      { method: 'GET' },
      { roomSessionRoomId: roomId }
    );
    return res.invitations || [];
  }

  async createInvitation(
    roomId: string,
    options?: {
      invitedEmail?: string;
      invitedProfileId?: string;
      role?: 'participant' | 'cohost';
      maxUses?: number;
      expiresInHours?: number;
    }
  ): Promise<{ invitation: WatchPartyInvitationSummary; inviteToken: string }> {
    const res = await this.request<{ invitation: WatchPartyInvitationSummary; inviteToken: string }>(
      `/api/rooms/${encodeURIComponent(roomId)}/invitations`,
      {
        method: 'POST',
        body: JSON.stringify(options || {})
      },
      { roomSessionRoomId: roomId }
    );
    return {
      invitation: res.invitation,
      inviteToken: res.inviteToken
    };
  }

  async revokeInvitation(roomId: string, invitationId: string): Promise<void> {
    await this.request(
      `/api/rooms/${encodeURIComponent(roomId)}/invitations/${encodeURIComponent(invitationId)}/revoke`,
      { method: 'POST', body: '{}' },
      { roomSessionRoomId: roomId }
    );
  }

  async submitReport(
    roomId: string,
    payload: {
      reportedParticipantId?: string;
      reportedMessageId?: string;
      reason: string;
      category?: string;
      details?: string;
    }
  ): Promise<WatchPartyReportSummary> {
    const res = await this.request<{ report: WatchPartyReportSummary }>(
      `/api/rooms/${encodeURIComponent(roomId)}/reports`,
      {
        method: 'POST',
        body: JSON.stringify(payload)
      },
      { roomSessionRoomId: roomId }
    );
    return res.report;
  }

  async askFeroQueueSuggestion(roomId: string, currentTitle: string): Promise<boolean> {
    try {
      const trending = await api.getTrending('all', 'day');
      const pick = trending.find((item) => item.title && item.title.toLowerCase() !== currentTitle.toLowerCase()) || trending[0];
      if (!pick) return false;
      const addRes = await this.addToQueue(roomId, pick);
      if (addRes.ok) {
        await this.sendChatMessage(
          roomId,
          `Added trending pick to queue: ${pick.title}${pick.year ? ` (${pick.year})` : ''}.`
        );
      }
      return addRes.ok;
    } catch {
      return false;
    }
  }

  private normalizeRoomData(raw: any): WatchPartyData {
    const roomCode = raw?.roomCode || raw?.customCode || raw?.id || '';
    const rawSettings = raw?.settings && typeof raw.settings === 'object' ? raw.settings : {};
    const rawPermissions =
      rawSettings.permissions && typeof rawSettings.permissions === 'object' ? rawSettings.permissions : {};
    const rawPlayback = raw?.playbackState && typeof raw.playbackState === 'object' ? raw.playbackState : {};
    const rawContent = raw?.content && typeof raw.content === 'object' ? raw.content : {};
    const selectedServer: WatchPartyServerId = isWatchPartySupportedProvider(raw?.selectedServer)
      ? raw.selectedServer
      : 'cinesrc';

    return {
      ...raw,
      roomCode,
      customCode: roomCode,
      customLink: raw?.customLink || `/watch-party/${roomCode}`,
      selectedServer,
      content: {
        id: Number(rawContent.id) || Number(rawContent.tmdbId) || 0,
        tmdbId: Number(rawContent.tmdbId) || Number(rawContent.id) || 0,
        type: rawContent.type === 'tv' ? 'tv' : 'movie',
        title: String(rawContent.title || raw?.partyName || 'Watch Party'),
        posterPath: rawContent.posterPath ?? null,
        backdropPath: rawContent.backdropPath ?? null,
        overview: rawContent.overview || '',
        releaseDate: rawContent.releaseDate || '',
        year: rawContent.year,
        rating: rawContent.rating,
        certification: rawContent.certification || rawContent.contentRating
      },
      settings: {
        allowLateJoin: rawSettings.allowLateJoin !== false,
        lockWhenStarted: Boolean(rawSettings.lockWhenStarted),
        voiceAvailable: rawSettings.voiceAvailable !== false,
        videoAvailable: rawSettings.videoAvailable !== false,
        chatAvailable: rawSettings.chatAvailable !== false,
        publicDiscovery: Boolean(rawSettings.publicDiscovery),
        autoFullscreenOnJoin: Boolean(rawSettings.autoFullscreenOnJoin),
        customCode: rawSettings.customCode || roomCode,
        customLink: rawSettings.customLink || `/watch-party/${roomCode}`,
        defaultServer: isWatchPartySupportedProvider(rawSettings.defaultServer)
          ? rawSettings.defaultServer
          : selectedServer,
        permissions: {
          globalMicAllowed: rawPermissions.globalMicAllowed !== false,
          globalCameraAllowed: rawPermissions.globalCameraAllowed !== false,
          hostApprovalRequired: Boolean(rawPermissions.hostApprovalRequired),
          followersCanControlPlayback: Boolean(rawPermissions.followersCanControlPlayback),
          soundboardPermission:
            rawPermissions.soundboardPermission === 'hosts_only' ||
            rawPermissions.soundboardPermission === 'disabled'
              ? rawPermissions.soundboardPermission
              : 'everyone'
        },
        soundboardsEnabled: rawSettings.soundboardsEnabled !== false,
        soundboardPermission:
          rawSettings.soundboardPermission === 'hosts_only' ||
          rawSettings.soundboardPermission === 'disabled'
            ? rawSettings.soundboardPermission
            : rawPermissions.soundboardPermission === 'hosts_only' ||
              rawPermissions.soundboardPermission === 'disabled'
            ? rawPermissions.soundboardPermission
            : 'everyone',
        soundboardCooldownSeconds:
          Number.isFinite(Number(rawSettings.soundboardCooldownSeconds))
            ? Math.max(1, Math.min(30, Math.round(Number(rawSettings.soundboardCooldownSeconds))))
            : 3,
        roomTheme: ['midnight', 'cinema', 'aurora', 'minimal', 'cosmic', 'velvet'].includes(
          String(rawSettings.roomTheme || '')
        )
          ? (rawSettings.roomTheme as WatchPartyRoomTheme)
          : 'midnight',
        maxParticipants: Number(rawSettings.maxParticipants || raw?.maxParticipants || 25),
        hasPassword: Boolean(rawSettings.hasPassword),
        effectiveMaxAgeBand: rawSettings.effectiveMaxAgeBand,
        queue: Array.isArray(rawSettings.queue) ? rawSettings.queue : []
      },
      playbackState: {
        playing: Boolean(rawPlayback.playing),
        currentTime: Number(rawPlayback.currentTime || 0),
        duration: Number(rawPlayback.duration || 0),
        playbackRate: Number(rawPlayback.playbackRate || 1),
        seasonNumber: rawPlayback.seasonNumber,
        episodeNumber: rawPlayback.episodeNumber,
        updatedAt: Number(rawPlayback.updatedAt || Date.now()),
        serverUpdatedAt: Number(rawPlayback.serverUpdatedAt || Date.now()),
        updatedBy: String(rawPlayback.updatedBy || raw?.hostName || 'Host'),
        updatedById: String(rawPlayback.updatedById || raw?.hostId || ''),
        revision: Number(rawPlayback.revision || 1),
        commandId: rawPlayback.commandId,
        providerId: isWatchPartySupportedProvider(rawPlayback.providerId) ? rawPlayback.providerId : selectedServer,
        selectedServer: isWatchPartySupportedProvider(rawPlayback.selectedServer)
          ? rawPlayback.selectedServer
          : selectedServer
      },
      participants: Array.isArray(raw?.participants)
        ? raw.participants.map((p: any) => {
            const band = p?.maxAgeBand;
            const isKidsBand = band === 'All' || band === '7+';
            const completeAgePolicy: ProfileAgePolicy | undefined = p?.agePolicy
              ? {
                  profileId: String(p.agePolicy.profileId || p.profileId || p.id || 'participant'),
                  isGuest: Boolean(p.agePolicy.isGuest ?? p.isGuest),
                  profileType: p.agePolicy.profileType || (isKidsBand ? 'child' : band === '13+' || band === '16+' ? 'teen' : 'adult'),
                  isKids: Boolean(p.agePolicy.isKids ?? isKidsBand),
                  kidsModeLocked: Boolean(p.agePolicy.kidsModeLocked),
                  age: p.agePolicy.age ?? null,
                  birthYear: p.agePolicy.birthYear ?? null,
                  maxAgeBand: p.agePolicy.maxAgeBand || band || '18+',
                  ratingRegion: p.agePolicy.ratingRegion || p.ratingRegion || 'US',
                  unknownRatingPolicy: p.agePolicy.unknownRatingPolicy || (isKidsBand ? 'block' : 'conservative_13_plus'),
                  blockedTmdbIds: Array.isArray(p.agePolicy.blockedTmdbIds) ? p.agePolicy.blockedTmdbIds : [],
                  hasPin: Boolean(p.agePolicy.hasPin)
                }
              : band
              ? {
                  profileId: String(p.profileId || p.id || 'participant'),
                  isGuest: Boolean(p.isGuest),
                  profileType: isKidsBand ? 'child' : band === '13+' || band === '16+' ? 'teen' : 'adult',
                  isKids: isKidsBand,
                  kidsModeLocked: false,
                  age: null,
                  birthYear: null,
                  maxAgeBand: band,
                  ratingRegion: p.ratingRegion || 'US',
                  unknownRatingPolicy: isKidsBand ? 'block' : 'conservative_13_plus',
                  blockedTmdbIds: [],
                  hasPin: false
                }
              : undefined;

            return {
              ...p,
              name: String(p?.name || 'ULTRA+ Viewer'),
              agePolicy: completeAgePolicy
            };
          })
        : [],
      waitingRoom: Array.isArray(raw?.waitingRoom) ? raw.waitingRoom : [],
      chat: Array.isArray(raw?.chat) ? raw.chat : [],
      activityLog: Array.isArray(raw?.activityLog) ? raw.activityLog : []
    };
  }

  // =========================================================================
  // ADMIN WATCH PARTY CLEANUP & MANAGEMENT METHODS
  // =========================================================================

  async adminListRooms(
    filter: 'all' | 'active' | 'abandoned' | 'eligible' | 'expired' = 'all',
    search = ''
  ): Promise<WatchPartyAdminRoomsResponse> {
    const params = new URLSearchParams();
    if (filter && filter !== 'all') params.set('filter', filter);
    if (search.trim()) params.set('search', search.trim());
    const qs = params.toString();
    const res = await this.request<{ ok: boolean } & WatchPartyAdminRoomsResponse>(
      `/api/admin/watch-parties${qs ? `?${qs}` : ''}`,
      { method: 'GET' }
    );
    return {
      rooms: Array.isArray(res.rooms) ? res.rooms : [],
      stats: res.stats || {
        total: 0,
        activeCount: 0,
        abandonedCount: 0,
        eligibleForCleanupCount: 0,
        expiredCount: 0
      },
      worker: res.worker
    };
  }

  async adminDeleteRoom(
    codeOrId: string,
    reason?: string
  ): Promise<{
    deletedRoomId: string;
    roomCode: string;
    partyName: string;
    participantsDisconnected: number;
    reason: string;
  }> {
    return this.request(`/api/admin/watch-parties/${encodeURIComponent(codeOrId)}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason: reason?.trim() || undefined })
    });
  }

  async adminRunCleanup(includeAllAbandoned = false): Promise<WatchPartyCleanupRunResult> {
    const res = await this.request<{ ok: boolean; result: WatchPartyCleanupRunResult }>(
      '/api/admin/watch-parties/cleanup',
      {
        method: 'POST',
        body: JSON.stringify({ includeAllAbandoned })
      }
    );
    return res.result;
  }

  async adminGetCleanupLogs(
    limit = 100
  ): Promise<{ logs: WatchPartyCleanupLogEntry[]; worker: WatchPartyCleanupWorkerStats }> {
    const res = await this.request<{
      ok: boolean;
      logs: WatchPartyCleanupLogEntry[];
      worker: WatchPartyCleanupWorkerStats;
    }>(`/api/admin/watch-parties/cleanup-logs?limit=${Math.max(1, Math.min(250, limit))}`, {
      method: 'GET'
    });
    return {
      logs: Array.isArray(res.logs) ? res.logs : [],
      worker: res.worker
    };
  }
}

export const watchPartyService = new WatchPartyService();
