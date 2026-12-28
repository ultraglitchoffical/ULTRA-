// ULTRA+ Watch Party Normalised Player Adapter & Honest Provider Capability Registry

export interface NormalisedPlayerEvent {
  event:
    | 'ready'
    | 'loadedmetadata'
    | 'play'
    | 'pause'
    | 'seeking'
    | 'seeked'
    | 'ended'
    | 'timeupdate'
    | 'playerstatus'
    | 'nextepisode'
    | 'error'
    | 'response';
  currentTime: number;
  duration: number;
  playing: boolean;
  muted?: boolean;
  volume?: number;
  playbackRate?: number;
  seasonNumber?: number;
  episodeNumber?: number;
  internalNavigation?: boolean;
  source?: string;
  error?: string;
  command?: string;
  result?: unknown;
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
  setPlaybackRate?(rate: number): void;
  getCurrentTime?(): void;
  getDuration?(): void;
  getPaused?(): void;
  isReady?(): boolean;
  markRemoteSyncApplied?(windowMs?: number): void;
  isWithinRemoteSyncWindow?(): boolean;
  getLastKnownState?(): {
    currentTime: number;
    duration: number;
    playing: boolean;
    playbackRate?: number;
    lastUpdatedAt: number;
  };

  subscribe(callback: (event: NormalisedPlayerEvent) => void): () => void;
  dispose(): void;
}

export interface DriftCorrectionDecision {
  action: 'none' | 'rate_adjust' | 'seek';
  driftSeconds: number;
  recommendedRate: number;
  targetTime?: number;
}

export const WATCH_PARTY_DRIFT_CONFIG = {
  /** Ignore tiny drift below this threshold (no rate change, no seek). */
  ignoreThresholdSeconds: 0.6,
  /** Return adjusted playback rate back to the room rate once drift narrows below this value. */
  rateResetThresholdSeconds: 0.35,
  /** Perform a hard seek only when drift reaches or exceeds this threshold. */
  seekThresholdSeconds: 2.5,
  /** Gentle playback rate offset for moderate drift. */
  rateNudge: 0.04
} as const;

/**
 * Shared 3-tier Watch Party drift correction policy:
 * - Tiny drift (< 0.6s): ignore (snap back to room rate when within 0.35s).
 * - Moderate drift (0.6s..2.5s): gently nudge playback rate (+/- 0.04, clamped to roomRate +/- 0.05).
 * - Substantial drift (>= 2.5s): hard seek to targetTime and reset rate to roomRate.
 */
export function evaluateWatchPartyDrift(params: {
  targetTime: number;
  localTime: number;
  roomRate?: number;
  currentAppliedRate?: number;
  supportsRateAdjust?: boolean;
}): DriftCorrectionDecision {
  const roomRate = Number.isFinite(params.roomRate) && (params.roomRate as number) > 0
    ? Math.max(0.25, Math.min(2, params.roomRate as number))
    : 1;
  const currentAppliedRate = Number.isFinite(params.currentAppliedRate)
    ? (params.currentAppliedRate as number)
    : roomRate;
  const supportsRateAdjust = params.supportsRateAdjust !== false;

  const drift = params.targetTime - params.localTime;
  const absDrift = Math.abs(drift);

  if (absDrift >= WATCH_PARTY_DRIFT_CONFIG.seekThresholdSeconds) {
    return {
      action: 'seek',
      driftSeconds: drift,
      recommendedRate: roomRate,
      targetTime: Math.max(0, params.targetTime)
    };
  }

  if (supportsRateAdjust && absDrift >= WATCH_PARTY_DRIFT_CONFIG.ignoreThresholdSeconds) {
    const minRate = Math.max(0.25, roomRate - 0.05);
    const maxRate = Math.min(2, roomRate + 0.05);
    const nudge = drift > 0 ? WATCH_PARTY_DRIFT_CONFIG.rateNudge : -WATCH_PARTY_DRIFT_CONFIG.rateNudge;
    const recommendedRate = Number(Math.max(minRate, Math.min(maxRate, roomRate + nudge)).toFixed(2));
    return {
      action: 'rate_adjust',
      driftSeconds: drift,
      recommendedRate
    };
  }

  // If we previously nudged the rate and drift has converged, return cleanly to room rate
  if (Math.abs(currentAppliedRate - roomRate) > 0.005 && absDrift <= WATCH_PARTY_DRIFT_CONFIG.rateResetThresholdSeconds) {
    return {
      action: 'rate_adjust',
      driftSeconds: drift,
      recommendedRate: roomRate
    };
  }

  return {
    action: 'none',
    driftSeconds: drift,
    recommendedRate: currentAppliedRate
  };
}
