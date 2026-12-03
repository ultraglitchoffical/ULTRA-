// ULTRA+ Independent Watch Party Service
// Powered by Standalone Node.js + Socket.IO Backend (Zero Mandatory Supabase SQL Dependency)

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  WatchPartyData,
  WatchPartyPublicSummary,
  WatchPartyRoomPreview,
  WatchPartyChatMessage,
  WatchPartyPermissions,
  WatchPartyPlaybackSyncEvent,
  QuickReactionEvent,
  WatchPartyConnectionState,
  WatchPartyParticipant,
  WatchPartyServerId
} from '../types/watchParty';
import { ContentItem } from '../types';
import { ProfileAgePolicy } from '../types/classification';
import { isWatchPartySupportedProvider } from './playback/watchPartyAdapterFactory';
import { watchPartySocketClient, resolveWatchPartyServerUrl } from './watchPartySocketClient';
import { api } from './api';

const GUEST_ID_KEY = 'ultra_wp_guest_id';
const GUEST_NAME_KEY = 'ultra_wp_guest_name';
const ROOM_TOKEN_STORAGE_PREFIX = 'ultra_wp_room_session_v1:';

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

  getOrCreateGuestIdentity(preferredName?: string, agePolicy?: ProfileAgePolicy): WatchPartyIdentity {
    let guestId = '';
    let storedName = '';
    if (typeof window !== 'undefined') {
      try {
        guestId = sessionStorage.getItem(GUEST_ID_KEY) || localStorage.getItem(GUEST_ID_KEY) || '';
        if (!guestId) {
          guestId = `guest_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
          sessionStorage.setItem(GUEST_ID_KEY, guestId);
          localStorage.setItem(GUEST_ID_KEY, guestId);
        }
        storedName = localStorage.getItem(GUEST_NAME_KEY) || '';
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

    return {
      id: guestId,
      profileId: guestId,
      name: finalName,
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

  private async getOptionalSupabaseAccessToken(): Promise<string | null> {
    if (!isSupabaseConfigured) return null;
    try {
      const { data } = await supabase.auth.getSession();
      return data?.session?.access_token || null;
    } catch {
      return null;
    }
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const { url } = resolveWatchPartyServerUrl();
    if (!url) {
      throw new Error('Watch Party backend server URL is not configured (VITE_WATCH_PARTY_SERVER_URL).');
    }

    const token = await this.getOptionalSupabaseAccessToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((init.headers as Record<string, string>) || {})
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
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
    publicRoomCount?: number;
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
      return {
        reachable: data?.status === 'ok',
        url,
        storageMode: data?.storageMode,
        publicRoomCount: data?.publicRoomCount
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
    maxParticipants?: number;
    hostAgePolicy?: ProfileAgePolicy;
  }): Promise<WatchPartyData> {
    const server: WatchPartyServerId = isWatchPartySupportedProvider(params.server)
      ? (params.server as WatchPartyServerId)
      : 'vidzen';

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
      agePolicy?: ProfileAgePolicy;
    }
  ): Promise<{
    status: 'joined' | 'waiting_approval' | 'locked' | 'ended' | 'full' | 'password_required' | 'invalid_password' | 'banned' | 'error';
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
        code === 'locked' ||
        code === 'ended' ||
        code === 'full' ||
        code === 'banned'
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

  subscribeToPublicParties(
    callback: (parties: WatchPartyPublicSummary[]) => void,
    onError?: (err: Error) => void
  ): () => void {
    if (!this.isBackendConfigured()) {
      callback([]);
      return () => {};
    }

    this.getPublicParties()
      .then(callback)
      .catch((err) => onError?.(err instanceof Error ? err : new Error('Unable to load public directory')));

    const socket = watchPartySocketClient.ensureConnected();
    if (!socket) {
      return () => {};
    }

    const onDirectory = (rooms: WatchPartyPublicSummary[]) => {
      callback(rooms || []);
    };

    const doSubscribe = () => {
      socket.emit('directory:subscribe');
    };

    socket.on('directory:public_rooms', onDirectory);
    socket.on('connect', doSubscribe);
    if (socket.connected) {
      doSubscribe();
    }

    return () => {
      socket.off('directory:public_rooms', onDirectory);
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
      onError?: (err: Error) => void;
    }
  ): () => void {
    const socket = watchPartySocketClient.ensureConnected();
    if (!socket) {
      callbacks.onError?.(new Error('Watch Party backend server is not configured.'));
      return () => {};
    }

    const subscribeRoom = () => {
      socket.emit('room:subscribe', { roomId, sessionToken }, (ack: any) => {
        if (!ack?.ok) {
          callbacks.onError?.(new Error(ack?.error || 'Failed to subscribe to Watch Party room.'));
        } else if (ack.data) {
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
      callbacks.onChatMessage(msg);
    };
    const onReaction = (react: QuickReactionEvent) => {
      if (!react?.roomId || react.roomId === roomId) callbacks.onReaction(react);
    };
    const onPerms = (perm: WatchPartyPermissions) => {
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
      if (payload?.roomId === roomId) callbacks.onRejected?.(payload.reason || 'Request rejected.');
    };
    const onKicked = (payload: any) => {
      if (payload?.roomId === roomId) callbacks.onKicked?.(payload.reason || 'Removed by host.');
    };
    const onEnded = (payload: any) => {
      if (payload?.roomId === roomId) callbacks.onRoomEnded?.(payload.reason || 'Watch Party ended.');
    };

    socket.on('room:snapshot', onSnapshot);
    socket.on('room:playback_sync', onPlayback);
    socket.on('room:chat_message', onChat);
    socket.on('room:reaction', onReaction);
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
      socket.off('room:snapshot', onSnapshot);
      socket.off('room:playback_sync', onPlayback);
      socket.off('room:chat_message', onChat);
      socket.off('room:reaction', onReaction);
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
    isSpoiler = false
  ): Promise<{ ok: boolean; error?: string; data?: WatchPartyChatMessage }> {
    return watchPartySocketClient.emitWithAck<WatchPartyChatMessage>('chat:send', {
      roomId,
      message: text,
      isSpoiler
    });
  }

  async broadcastReaction(roomId: string, emoji: string): Promise<void> {
    await watchPartySocketClient.emitWithAck('reaction:send', { roomId, emoji });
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
      locked?: boolean;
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
    await watchPartySocketClient.emitWithAck('room:leave', { roomId });
    this.clearRoomSession(roomId, roomCode);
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

  async askFeroQueueSuggestion(roomId: string, currentTitle: string): Promise<boolean> {
    try {
      const trending = await api.getTrending('all', 'day');
      const pick = trending.find((item) => item.title && item.title.toLowerCase() !== currentTitle.toLowerCase()) || trending[0];
      if (!pick) return false;
      const addRes = await this.addToQueue(roomId, pick);
      if (addRes.ok) {
        await this.sendChatMessage(roomId, `Fero recommendation added to queue: ${pick.title} (${pick.year || ''}).`);
      }
      return addRes.ok;
    } catch {
      return false;
    }
  }

  private normalizeRoomData(raw: any): WatchPartyData {
    const roomCode = raw.roomCode || raw.customCode || raw.id;
    return {
      ...raw,
      roomCode,
      customCode: roomCode,
      customLink: raw.customLink || `/watch-party/${roomCode}`,
      selectedServer: isWatchPartySupportedProvider(raw.selectedServer) ? raw.selectedServer : 'vidzen',
      participants: Array.isArray(raw.participants)
        ? raw.participants.map((p: any) => ({
            ...p,
            agePolicy:
              p.agePolicy ||
              (p.maxAgeBand
                ? {
                    maxAgeBand: p.maxAgeBand,
                    ratingRegion: p.ratingRegion || 'US'
                  }
                : undefined)
          }))
        : [],
      waitingRoom: Array.isArray(raw.waitingRoom) ? raw.waitingRoom : [],
      chat: Array.isArray(raw.chat) ? raw.chat : [],
      activityLog: Array.isArray(raw.activityLog) ? raw.activityLog : []
    };
  }
}

export const watchPartyService = new WatchPartyService();
