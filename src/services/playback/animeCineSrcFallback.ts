// ULTRA+ Confirmed Anime CineSrc Server Priority & Fallback Engine
// Priority Order (Confirmed Anime ONLY): Wave -> Orbit -> Aurora -> Remaining CineSrc Servers

import type {
  AnimeCineSrcPriorityServer,
  AnimeCineSrcStage,
  AnimePlaybackSessionDiagnostics,
  AnimeServerStepDiagnostic
} from '../../types/index';

export const CINESRC_ANIME_PRIORITY_SERVERS: readonly AnimeCineSrcPriorityServer[] = [
  'wave',
  'orbit',
  'aurora'
] as const;

export interface CineSrcServerCatalogEntry {
  id: string;
  name: string;
  rank: number;
  tier: 'anime_primary' | 'anime_backup_1' | 'anime_backup_2' | 'remaining';
}

/**
 * Authoritative CineSrc server IDs verified directly from CineSrc's live `getProviderList` API.
 */
export const CINESRC_SERVER_CATALOG: readonly CineSrcServerCatalogEntry[] = [
  { id: 'wave', name: 'Wave', rank: 98, tier: 'anime_primary' },
  { id: 'orbit', name: 'Orbit', rank: 92, tier: 'anime_backup_1' },
  { id: 'aurora', name: 'Aurora', rank: 90, tier: 'anime_backup_2' },
  { id: 'nebula', name: 'Nebula', rank: 120, tier: 'remaining' },
  { id: 'light', name: 'Light', rank: 111, tier: 'remaining' },
  { id: 'flux', name: 'Flux', rank: 110.5, tier: 'remaining' },
  { id: 'erebus', name: 'Erebus', rank: 100, tier: 'remaining' },
  { id: 'ember', name: 'Ember', rank: 99.5, tier: 'remaining' },
  { id: 'comet', name: 'Comet', rank: 99, tier: 'remaining' },
  { id: 'frost', name: 'Frost', rank: 98.5, tier: 'remaining' },
  { id: 'storm', name: 'Storm', rank: 91, tier: 'remaining' },
  { id: 'river', name: 'River', rank: 88, tier: 'remaining' },
  { id: 'surge', name: 'Surge', rank: 86, tier: 'remaining' },
  { id: 'mist', name: 'Mist', rank: 85, tier: 'remaining' },
  { id: 'tempest', name: 'Tempest', rank: 81, tier: 'remaining' },
  { id: 'thunder', name: 'Thunder', rank: 80, tier: 'remaining' },
  { id: 'paris', name: 'Paris (FR&ENG)', rank: 72, tier: 'remaining' },
  { id: 'brisa', name: 'Brisa (ES/LAT)', rank: 62, tier: 'remaining' }
] as const;

export const CINESRC_STAGE_TIMEOUT_MS = 7500;
export const CINESRC_REMAINING_TIMEOUT_MS = 11000;

export function getNextAnimePriorityStage(currentStage: AnimeCineSrcStage): AnimeCineSrcStage {
  switch (currentStage) {
    case 'wave':
      return 'orbit';
    case 'orbit':
      return 'aurora';
    case 'aurora':
      return 'remaining';
    case 'remaining':
    case 'exhausted':
    default:
      return 'exhausted';
  }
}

export function resolveCineSrcPriorityParamForStage(
  stage: AnimeCineSrcStage,
  manualServerId?: string | null
): string | undefined {
  if (stage === 'wave' || stage === 'orbit' || stage === 'aurora') {
    return stage;
  }
  if (stage === 'manual' && manualServerId && manualServerId.trim()) {
    return manualServerId.trim().toLowerCase();
  }
  return undefined;
}

export function formatCineSrcServerLabel(serverId: string | null | undefined): string {
  if (!serverId) return 'unavailable';
  const normalized = serverId.trim().toLowerCase();
  const matched = CINESRC_SERVER_CATALOG.find((s) => s.id === normalized);
  return matched ? matched.name : normalized;
}

function createStep(serverId: string, label: string): AnimeServerStepDiagnostic {
  return {
    serverId,
    label,
    status: 'pending',
    available: null,
    playbackConfirmed: false,
    durationMs: null,
    failureReason: null,
    selectedServerId: null,
    observedEvents: []
  };
}

export interface AnimeStageAdvanceResult {
  shouldAdvance: boolean;
  nextStage: AnimeCineSrcStage;
  reason?: string;
}

export class AnimeCineSrcSessionTracker {
  private sessionId: string;
  private tmdbId: number;
  private mediaType: 'movie' | 'tv';
  private seasonNumber?: number;
  private episodeNumber?: number;
  private animeFallbackActive: boolean;
  private initialServerAttempted: string;
  private activeStage: AnimeCineSrcStage;
  private waveResult: AnimeServerStepDiagnostic;
  private orbitResult: AnimeServerStepDiagnostic;
  private auroraResult: AnimeServerStepDiagnostic;
  private remainingResult: AnimeServerStepDiagnostic;
  private finalServerUsed = 'unavailable';
  private failureReasons: string[] = [];
  private loadingDurationMs: number | null = null;
  private playbackConfirmed = false;
  private userManuallyChangedServer = false;
  private manualServerPreference: string | null = null;
  private attemptedStages: AnimeCineSrcStage[] = [];

  private sessionStartedAtMs: number;
  private stageStartedAtMs: number;
  private stagePlaybackConfirmed = false;
  private stageMetadataReceived = false;
  private activeSourceId: string | null = null;

  constructor(params: {
    tmdbId: number;
    mediaType: 'movie' | 'tv';
    seasonNumber?: number;
    episodeNumber?: number;
    animeFallbackActive: boolean;
    manualServerId?: string | null;
  }) {
    const now = Date.now();
    this.sessionStartedAtMs = now;
    this.stageStartedAtMs = now;
    this.tmdbId = params.tmdbId;
    this.mediaType = params.mediaType;
    this.seasonNumber = params.seasonNumber;
    this.episodeNumber = params.episodeNumber;
    this.animeFallbackActive = params.animeFallbackActive;
    this.sessionId = `anime_pb_${params.mediaType}_${params.tmdbId}_${params.seasonNumber || 0}_${params.episodeNumber || 0}_${now}`;

    this.waveResult = createStep('wave', 'Wave');
    this.orbitResult = createStep('orbit', 'Orbit');
    this.auroraResult = createStep('aurora', 'Aurora');
    this.remainingResult = createStep('remaining', 'Remaining Servers');

    if (params.manualServerId && params.manualServerId.trim()) {
      const manual = params.manualServerId.trim().toLowerCase();
      this.activeStage = 'manual';
      this.initialServerAttempted = manual;
      this.manualServerPreference = manual;
      this.userManuallyChangedServer = true;
      this.attemptedStages = ['manual'];
    } else if (params.animeFallbackActive) {
      this.activeStage = 'wave';
      this.initialServerAttempted = 'wave';
      this.waveResult.status = 'attempting';
      this.attemptedStages = ['wave'];
    } else {
      this.activeStage = 'manual';
      this.initialServerAttempted = 'default';
      this.waveResult.status = 'skipped';
      this.orbitResult.status = 'skipped';
      this.auroraResult.status = 'skipped';
      this.remainingResult.status = 'skipped';
      this.attemptedStages = ['manual'];
    }
  }

  private getCurrentStep(): AnimeServerStepDiagnostic | null {
    switch (this.activeStage) {
      case 'wave':
        return this.waveResult;
      case 'orbit':
        return this.orbitResult;
      case 'aurora':
        return this.auroraResult;
      case 'remaining':
        return this.remainingResult;
      default:
        return null;
    }
  }

  private recordEvent(eventLabel: string): void {
    const step = this.getCurrentStep();
    if (step && !step.observedEvents.includes(eventLabel)) {
      step.observedEvents.push(eventLabel);
    }
  }

  private advanceStage(reason: string): AnimeStageAdvanceResult {
    if (!this.animeFallbackActive || this.activeStage === 'manual' || this.activeStage === 'exhausted') {
      return { shouldAdvance: false, nextStage: this.activeStage, reason };
    }
    if (this.stagePlaybackConfirmed) {
      return { shouldAdvance: false, nextStage: this.activeStage };
    }

    const nextStage = getNextAnimePriorityStage(this.activeStage);
    if (this.attemptedStages.includes(nextStage)) {
      this.activeStage = 'exhausted';
      return { shouldAdvance: false, nextStage: 'exhausted', reason };
    }

    this.activeStage = nextStage;
    this.attemptedStages.push(nextStage);
    this.stageStartedAtMs = Date.now();
    this.stagePlaybackConfirmed = false;
    this.stageMetadataReceived = false;
    this.activeSourceId = null;

    const nextStep = this.getCurrentStep();
    if (nextStep) {
      nextStep.status = 'attempting';
    }

    return {
      shouldAdvance: nextStage !== 'exhausted',
      nextStage,
      reason
    };
  }

  public handleReady(): void {
    this.recordEvent('cinesrc:ready');
  }

  public handleSourceUsed(rawSourceId: string): AnimeStageAdvanceResult {
    const sourceId = (rawSourceId || '').trim().toLowerCase();
    if (!sourceId) {
      return { shouldAdvance: false, nextStage: this.activeStage };
    }

    this.recordEvent(`cinesrc:sourceused:${sourceId}`);

    // If playback was already confirmed, any subsequent server change is user-driven inside CineSrc
    if (this.stagePlaybackConfirmed) {
      if (this.activeSourceId && this.activeSourceId !== sourceId) {
        this.userManuallyChangedServer = true;
        this.manualServerPreference = sourceId;
        this.finalServerUsed = sourceId;
        this.activeStage = 'manual';
      }
      this.activeSourceId = sourceId;
      return { shouldAdvance: false, nextStage: this.activeStage };
    }

    this.activeSourceId = sourceId;
    const step = this.getCurrentStep();

    if (!this.animeFallbackActive || this.activeStage === 'manual') {
      this.finalServerUsed = sourceId;
      return { shouldAdvance: false, nextStage: this.activeStage };
    }

    // Priority stage enforcement (Wave -> Orbit -> Aurora):
    // CineSrc only accepts one `lastserver` pin. If that server is unavailable inside CineSrc,
    // CineSrc falls back to its own global rank order (e.g. Nebula) instead of Orbit/Aurora.
    // Intercepting that mismatch before playback lets ULTRA+ advance strictly to Orbit -> Aurora -> Remaining.
    if (this.activeStage === 'wave' || this.activeStage === 'orbit' || this.activeStage === 'aurora') {
      if (sourceId === this.activeStage) {
        if (step) {
          step.available = true;
          step.selectedServerId = sourceId;
          if (step.status === 'attempting' || step.status === 'pending') {
            step.status = 'loaded_unconfirmed';
          }
        }
        this.finalServerUsed = sourceId;
        return { shouldAdvance: false, nextStage: this.activeStage };
      }

      const reason = `${formatCineSrcServerLabel(this.activeStage)} unavailable on CineSrc (embed skipped to ${formatCineSrcServerLabel(sourceId)})`;
      if (step) {
        step.available = false;
        step.status = 'unavailable';
        step.failureReason = reason;
        step.durationMs = Math.max(0, Date.now() - this.stageStartedAtMs);
      }
      if (!this.failureReasons.includes(reason)) {
        this.failureReasons.push(reason);
      }
      return this.advanceStage(reason);
    }

    if (this.activeStage === 'remaining') {
      if (step) {
        step.available = true;
        step.selectedServerId = sourceId;
        step.status = this.stageMetadataReceived ? 'metadata_ready' : 'loaded_unconfirmed';
      }
      this.finalServerUsed = sourceId;
      return { shouldAdvance: false, nextStage: this.activeStage };
    }

    return { shouldAdvance: false, nextStage: this.activeStage };
  }

  public handleLoadedMetadata(duration?: number): void {
    this.recordEvent(
      typeof duration === 'number' && Number.isFinite(duration) && duration > 0
        ? `cinesrc:loadedmetadata:${Math.round(duration)}s`
        : 'cinesrc:loadedmetadata'
    );
    this.stageMetadataReceived = true;
    const elapsedStage = Math.max(0, Date.now() - this.stageStartedAtMs);
    const step = this.getCurrentStep();
    if (step) {
      step.available = step.available ?? true;
      step.durationMs = step.durationMs ?? elapsedStage;
      if (!step.playbackConfirmed) {
        step.status = 'metadata_ready';
      }
    }
    if (this.loadingDurationMs === null) {
      this.loadingDurationMs = Math.max(0, Date.now() - this.sessionStartedAtMs);
    }
  }

  public handlePlay(): void {
    this.recordEvent('cinesrc:play');
    this.confirmActivePlayback();
  }

  public handleTimeUpdate(currentTime: number): void {
    if (!this.stagePlaybackConfirmed && Number.isFinite(currentTime) && currentTime > 0.1) {
      this.recordEvent('cinesrc:timeupdate');
      this.confirmActivePlayback();
    }
  }

  private confirmActivePlayback(): void {
    this.stagePlaybackConfirmed = true;
    this.playbackConfirmed = true;
    const now = Date.now();
    const stageElapsed = Math.max(0, now - this.stageStartedAtMs);
    const totalElapsed = Math.max(0, now - this.sessionStartedAtMs);
    this.loadingDurationMs = totalElapsed;

    const step = this.getCurrentStep();
    if (step) {
      step.available = true;
      step.playbackConfirmed = true;
      step.status = 'playing';
      step.durationMs = step.durationMs ?? stageElapsed;
      step.selectedServerId = step.selectedServerId || this.activeSourceId || step.serverId;
    }

    if (this.activeSourceId) {
      this.finalServerUsed = this.activeSourceId;
    } else if (
      this.activeStage === 'wave' ||
      this.activeStage === 'orbit' ||
      this.activeStage === 'aurora'
    ) {
      this.finalServerUsed = this.activeStage;
    } else if (this.activeStage === 'manual' && this.manualServerPreference) {
      this.finalServerUsed = this.manualServerPreference;
    }
  }

  public handleError(message: string): AnimeStageAdvanceResult {
    const cleanMsg = message?.trim() || 'Playback error reported by CineSrc';
    this.recordEvent('cinesrc:error');

    if (this.stagePlaybackConfirmed) {
      // Never switch away automatically from a server that is already playing successfully
      if (!this.failureReasons.includes(cleanMsg)) {
        this.failureReasons.push(cleanMsg);
      }
      return { shouldAdvance: false, nextStage: this.activeStage, reason: cleanMsg };
    }

    const stageLabel =
      this.activeStage === 'remaining'
        ? 'Remaining CineSrc servers'
        : formatCineSrcServerLabel(this.activeStage);
    const reason = `${stageLabel}: ${cleanMsg}`;

    const step = this.getCurrentStep();
    if (step) {
      step.available = false;
      step.playbackConfirmed = false;
      step.status = 'failed';
      step.failureReason = cleanMsg;
      step.durationMs = Math.max(0, Date.now() - this.stageStartedAtMs);
    }

    if (!this.failureReasons.includes(reason)) {
      this.failureReasons.push(reason);
    }

    return this.advanceStage(reason);
  }

  public handleTimeout(timeoutMs = CINESRC_STAGE_TIMEOUT_MS): AnimeStageAdvanceResult {
    if (!this.animeFallbackActive || this.activeStage === 'manual' || this.activeStage === 'exhausted') {
      return { shouldAdvance: false, nextStage: this.activeStage };
    }
    if (this.stagePlaybackConfirmed || this.stageMetadataReceived) {
      return { shouldAdvance: false, nextStage: this.activeStage };
    }

    const stageLabel =
      this.activeStage === 'remaining'
        ? 'Remaining CineSrc servers'
        : formatCineSrcServerLabel(this.activeStage);
    const reason = `${stageLabel} failed to load playable media within ${Math.round(timeoutMs / 1000)}s`;

    const step = this.getCurrentStep();
    if (step) {
      step.available = false;
      step.playbackConfirmed = false;
      step.status = 'failed';
      step.failureReason = reason;
      step.durationMs = Math.max(0, Date.now() - this.stageStartedAtMs);
    }

    if (!this.failureReasons.includes(reason)) {
      this.failureReasons.push(reason);
    }

    return this.advanceStage(reason);
  }

  public selectManualServer(serverId: string): void {
    const normalized = serverId.trim().toLowerCase();
    this.userManuallyChangedServer = true;
    this.manualServerPreference = normalized;
    this.activeStage = 'manual';
    this.stageStartedAtMs = Date.now();
    this.stagePlaybackConfirmed = false;
    this.stageMetadataReceived = false;
    this.activeSourceId = null;
    if (!this.attemptedStages.includes('manual')) {
      this.attemptedStages.push('manual');
    }
  }

  public getSnapshot(): AnimePlaybackSessionDiagnostics {
    return {
      sessionId: this.sessionId,
      tmdbId: this.tmdbId,
      mediaType: this.mediaType,
      seasonNumber: this.seasonNumber,
      episodeNumber: this.episodeNumber,
      animeFallbackActive: this.animeFallbackActive,
      initialServerAttempted: this.initialServerAttempted,
      activeStage: this.activeStage,
      waveResult: { ...this.waveResult, observedEvents: [...this.waveResult.observedEvents] },
      orbitResult: { ...this.orbitResult, observedEvents: [...this.orbitResult.observedEvents] },
      auroraResult: { ...this.auroraResult, observedEvents: [...this.auroraResult.observedEvents] },
      remainingResult: { ...this.remainingResult, observedEvents: [...this.remainingResult.observedEvents] },
      finalServerUsed: this.finalServerUsed,
      failureReasons: [...this.failureReasons],
      loadingDurationMs: this.loadingDurationMs,
      playbackConfirmed: this.playbackConfirmed,
      userManuallyChangedServer: this.userManuallyChangedServer,
      manualServerPreference: this.manualServerPreference,
      attemptedStages: [...this.attemptedStages]
    };
  }
}
