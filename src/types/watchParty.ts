// ULTRA+ Watch Party Real-Time Types Definition

import { ContentItem } from './index';
import type { ProfileAgePolicy, UltraAgeBand } from './classification';

export type WatchPartyStatus = 'SCHEDULED' | 'OPEN' | 'LIVE' | 'LOCKED' | 'ENDED' | 'CANCELLED';
export type WatchPartyPrivacy = 'public' | 'private';
export type WatchPartyServerId = 'cinesrc' | 'vidzen';

export type WatchPartyConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'connection_failed'
  | 'auth_rejected'
  | 'room_unavailable'
  | 'unconfigured'
  | 'unavailable';

export interface WatchPartyParticipant {
  id: string;
  profileId: string;
  name: string;
  avatar?: string;
  role?: 'host' | 'cohost' | 'participant';
  isHost: boolean;
  isCoHost?: boolean;
  isGuest?: boolean;
  joinedAt: string;
  lastSeenAt?: number;
  status: 'connected' | 'waiting_approval' | 'reconnecting' | 'out_of_sync';
  isMuted?: boolean;
  isCameraOn?: boolean;
  isScreenSharing?: boolean;
  isSpeaking?: boolean;
  micAllowedByHost?: boolean;
  cameraAllowedByHost?: boolean;
  currentPlaybackTime?: number;
  maxAgeBand?: UltraAgeBand;
  ratingRegion?: string;
  agePolicy?: ProfileAgePolicy;
}

export type WatchPartyLayoutMode = 'cinema' | 'standard' | 'chat' | 'social' | 'compact';
export type WatchPartyRoomTheme = 'midnight' | 'cinema' | 'aurora' | 'minimal' | 'cosmic' | 'velvet';
export type WatchPartySoundboardPermission = 'everyone' | 'hosts_only' | 'disabled';

export interface WatchPartyChatReplyRef {
  messageId: string;
  senderName: string;
  preview: string;
}

export interface WatchPartyCustomEmojiToken {
  id?: string;
  shortcode: string;
  imageUrl: string;
  name?: string;
  animated?: boolean;
}

export interface WatchPartyChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  isHost?: boolean;
  isCoHost?: boolean;
  isGuest?: boolean;
  message: string;
  isSpoiler?: boolean;
  createdAt: string;
  editedAt?: string;
  pinned?: boolean;
  replyTo?: WatchPartyChatReplyRef;
  customEmojis?: WatchPartyCustomEmojiToken[];
  reactions?: Record<string, string[]>;
}

export interface WatchPartyActivityLog {
  id: string;
  text: string;
  timestamp: string;
  type?: 'join' | 'leave' | 'playback' | 'status' | 'permission' | 'system';
}

export interface WatchPartyPlaybackState {
  playing: boolean;
  currentTime: number;
  duration: number;
  playbackRate?: number;
  seasonNumber?: number;
  episodeNumber?: number;
  updatedAt: number;
  serverUpdatedAt?: number;
  updatedBy: string;
  updatedById?: string;
  revision?: number;
  commandId?: string;
  providerId: WatchPartyServerId;
  selectedServer: WatchPartyServerId;
}

export interface WatchPartyPermissions {
  globalMicAllowed: boolean;
  globalCameraAllowed: boolean;
  hostApprovalRequired: boolean;
  followersCanControlPlayback: boolean;
  soundboardPermission?: WatchPartySoundboardPermission;
}

export interface WatchPartyQueueItem {
  id: string;
  contentId: string;
  tmdbId?: number;
  title: string;
  posterPath?: string | null;
  backdropPath?: string | null;
  type: 'movie' | 'tv';
  year?: number;
  seasonNumber?: number;
  episodeNumber?: number;
  suggestedBy: string;
  suggestedById: string;
  votes: string[];
  createdAt: string;
}

export interface WatchPartySettings {
  allowLateJoin: boolean;
  lockWhenStarted: boolean;
  voiceAvailable: boolean;
  videoAvailable: boolean;
  chatAvailable: boolean;
  publicDiscovery: boolean;
  autoFullscreenOnJoin?: boolean;
  soundboardsEnabled?: boolean;
  soundboardPermission?: WatchPartySoundboardPermission;
  soundboardCooldownSeconds?: number;
  roomTheme?: WatchPartyRoomTheme;
  customLink?: string;
  customCode?: string;
  defaultServer: WatchPartyServerId;
  permissions: WatchPartyPermissions;
  maxParticipants?: number;
  hasPassword?: boolean;
  effectiveMaxAgeBand?: UltraAgeBand;
  queue?: WatchPartyQueueItem[];
}

export interface WatchPartyData {
  id: string;
  roomCode?: string;
  partyName: string;
  description?: string;
  hostId: string;
  hostProfileId: string;
  hostName: string;
  hostAvatar?: string;
  content: ContentItem;
  privacy: WatchPartyPrivacy;
  status: WatchPartyStatus;
  hasPassword?: boolean;
  effectiveMaxAgeBand?: UltraAgeBand;
  scheduledTime?: string | null;
  startedAt?: string | null;
  lockedAt?: string | null;
  endedAt?: string | null;
  settings: WatchPartySettings;
  participants: WatchPartyParticipant[];
  waitingRoom: WatchPartyParticipant[];
  participantCount?: number;
  playbackState: WatchPartyPlaybackState;
  chat: WatchPartyChatMessage[];
  activityLog: WatchPartyActivityLog[];
  customLink?: string;
  customCode?: string;
  selectedServer: WatchPartyServerId;
  createdAt: string;
  updatedAt: string;
}

export interface WatchPartyDirectorySummary {
  totalRoomsOnline: number;
  totalPeopleWatching: number;
}

export interface WatchPartyPublicSummary {
  id: string;
  roomCode: string;
  customCode: string;
  customLink: string;
  partyName: string;
  hostName: string;
  hostAvatar?: string;
  content: ContentItem;
  privacy: WatchPartyPrivacy;
  status: WatchPartyStatus;
  hasPassword: boolean;
  participantCount: number;
  maxParticipants: number;
  selectedServer: WatchPartyServerId;
  effectiveMaxAgeBand?: UltraAgeBand;
  playbackState: {
    playing: boolean;
    seasonNumber?: number;
    episodeNumber?: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface WatchPartyRoomPreview {
  exists: boolean;
  id?: string;
  roomCode?: string;
  partyName?: string;
  hostName?: string;
  privacy?: WatchPartyPrivacy;
  status?: WatchPartyStatus;
  hasPassword?: boolean;
  participantCount?: number;
  maxParticipants?: number;
  selectedServer?: WatchPartyServerId;
  effectiveMaxAgeBand?: UltraAgeBand;
  content?: ContentItem;
  playbackState?: {
    playing: boolean;
    seasonNumber?: number;
    episodeNumber?: number;
  };
  permissions?: WatchPartyPermissions;
}

export interface QuickReactionEvent {
  id: string;
  roomId?: string;
  emoji: string;
  customEmojiUrl?: string;
  participantId: string;
  participantName: string;
  timestamp: number;
}

export interface SoundboardPlayEvent {
  id: string;
  roomId: string;
  soundId: string;
  soundboardId: string;
  soundName: string;
  audioUrl: string;
  durationMs?: number;
  participantId: string;
  participantName: string;
  timestamp: number;
}

export interface CustomEmojiItem {
  id: string;
  packId: string;
  ownerId: string;
  shortcode: string;
  name: string;
  storagePath: string;
  assetUrl: string;
  mimeType: string;
  width: number;
  height: number;
  fileSizeBytes: number;
  isAnimated: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface EmojiPackRecord {
  id: string;
  ownerId: string;
  ownerName?: string;
  profileId?: string | null;
  name: string;
  description: string;
  thumbnailUrl?: string | null;
  visibility: 'private' | 'public';
  status: 'draft' | 'published' | 'removed';
  installsCount: number;
  favoritesCount: number;
  createdAt: string;
  updatedAt: string;
  emojis: CustomEmojiItem[];
  isInstalled?: boolean;
  isFavorited?: boolean;
}

export interface SoundboardSoundItem {
  id: string;
  soundboardId: string;
  ownerId: string;
  name: string;
  category: string;
  storagePath: string;
  audioUrl: string;
  mimeType: string;
  durationMs: number;
  fileSizeBytes: number;
  sortOrder: number;
  createdAt: string;
}

export interface SoundboardRecord {
  id: string;
  ownerId: string;
  ownerName?: string;
  profileId?: string | null;
  name: string;
  description: string;
  artworkUrl?: string | null;
  visibility: 'private' | 'public';
  status: 'draft' | 'published' | 'removed';
  favoritesCount: number;
  createdAt: string;
  updatedAt: string;
  sounds: SoundboardSoundItem[];
  isFavorited?: boolean;
}

export interface WatchPartyPlaybackSyncEvent {
  roomId: string;
  action: 'play' | 'pause' | 'seek' | 'sync' | 'heartbeat' | 'buffer' | 'episode_change';
  time: number;
  playbackRate?: number;
  seasonNumber?: number;
  episodeNumber?: number;
  bufferStatus?: 'buffering' | 'ready' | 'playing';
  commandId: string;
  revision?: number;
  senderId: string;
  senderName: string;
  sentAt?: number;
  serverReceiptTime?: number;
  playbackState?: WatchPartyPlaybackState;
}

export interface WatchPartyInvitationSummary {
  id: string;
  partyId: string;
  invitedEmail?: string | null;
  invitedProfileId?: string | null;
  tokenPrefix: string;
  status: 'active' | 'accepted' | 'revoked' | 'expired';
  role: 'participant' | 'cohost';
  maxUses: number;
  usesCount: number;
  expiresAt: string;
  createdAt: string;
}

export interface WatchPartyReportSummary {
  id: string;
  partyId: string;
  reportedParticipantId?: string | null;
  reportedName?: string | null;
  reporterParticipantId?: string | null;
  reporterName?: string | null;
  reason: string;
  category: string;
  details?: string | null;
  status: string;
  createdAt: string;
}


