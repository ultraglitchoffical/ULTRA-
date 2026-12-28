// ULTRA+ Watch Party Normalised Player Adapter & Honest Provider Capability Registry

export interface NormalisedPlayerEvent {
  event: 'play' | 'pause' | 'seeked' | 'ended' | 'timeupdate' | 'playerstatus' | 'episode_change';
  currentTime: number;
  duration: number;
  playing: boolean;
  muted?: boolean;
  volume?: number;
  seasonNumber?: number;
  episodeNumber?: number;
  internalNavigation?: boolean;
  raw?: any;
}

export interface ProviderSyncCapabilities {
  id: string;
  name: string;
  badge: string;
  desc: string;
  supported: boolean;
  supportsPlayPause: boolean;
  supportsSeek: boolean;
  supportsTimeUpdates: boolean;
  supportsDuration: boolean;
  supportsEpisodeTransitions: boolean;
  supportsPlayerCommands: boolean;
  verificationStatus:
    | 'adapter_implemented_external_unverified'
    | 'continue_watching_only_not_watch_party_verified'
    | 'unsupported_for_watch_party';
}

export interface WatchPartyPlayerAdapter {
  providerId: string;
  iframe: HTMLIFrameElement;

  requestStatus(): void;
  play(time?: number): void;
  pause(time?: number): void;
  seek(time: number): void;
  setVolume?(volume: number): void;
  setMuted?(muted: boolean): void;
  markRemoteSyncApplied?(windowMs?: number): void;
  isWithinRemoteSyncWindow?(): boolean;
  getLastKnownState?(): { currentTime: number; duration: number; playing: boolean; lastUpdatedAt: number };

  subscribe(callback: (event: NormalisedPlayerEvent) => void): () => void;
  dispose(): void;
}
