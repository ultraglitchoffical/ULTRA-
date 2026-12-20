// ULTRA+ Anime Detection & CineSrc Wave Prioritisation Type Definitions

export type AnimeClassificationStatus = 'anime' | 'non_anime' | 'uncertain';

export type AnimeConfidence = 'high' | 'medium' | 'low';

export interface AnimeSignalsUsed {
  tmdbId: number | null;
  mediaType: 'movie' | 'tv';
  originalLanguage: string | null;
  genreIds: number[];
  genreNames: string[];
  hasAnimationGenre: boolean;
  originCountries: string[];
  productionCountries: string[];
  productionCompanies: string[];
  keywords: string[];
  titleMatched?: string;
  positiveScore: number;
  negativeScore: number;
}

export interface AnimeManualOverride {
  tmdbId: number;
  type: 'movie' | 'tv';
  classification: AnimeClassificationStatus;
  note?: string;
  updatedAt: string;
}

export interface AnimeDetectionResult {
  tmdbId: number | null;
  type: 'movie' | 'tv';
  classification: AnimeClassificationStatus;
  confidence: AnimeConfidence;
  score: number;
  reasons: string[];
  signalsUsed: AnimeSignalsUsed;
  wavePrioritisationPermitted: boolean;
  isManualOverride: boolean;
  overrideNote?: string;
  evaluatedAt: string;
  fromCache?: boolean;
}

export type AnimeCineSrcPriorityServer = 'wave' | 'orbit' | 'aurora';

export type AnimeCineSrcStage = 'wave' | 'orbit' | 'aurora' | 'remaining' | 'manual' | 'exhausted';

export type AnimeServerAttemptStatus =
  | 'pending'
  | 'attempting'
  | 'unavailable'
  | 'loaded_unconfirmed'
  | 'metadata_ready'
  | 'playing'
  | 'failed'
  | 'skipped';

export interface AnimeServerStepDiagnostic {
  serverId: string;
  label: string;
  status: AnimeServerAttemptStatus;
  available: boolean | null;
  playbackConfirmed: boolean;
  durationMs: number | null;
  failureReason: string | null;
  selectedServerId?: string | null;
  observedEvents: string[];
}

export interface AnimePlaybackSessionDiagnostics {
  sessionId: string;
  tmdbId: number;
  mediaType: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  animeFallbackActive: boolean;
  initialServerAttempted: string;
  activeStage: AnimeCineSrcStage;
  waveResult: AnimeServerStepDiagnostic;
  orbitResult: AnimeServerStepDiagnostic;
  auroraResult: AnimeServerStepDiagnostic;
  remainingResult: AnimeServerStepDiagnostic;
  finalServerUsed: string;
  failureReasons: string[];
  loadingDurationMs: number | null;
  playbackConfirmed: boolean;
  userManuallyChangedServer: boolean;
  manualServerPreference: string | null;
  attemptedStages: AnimeCineSrcStage[];
}

export type AnimeDiagnosticLoadStatus = 'idle' | 'loading' | 'loaded' | 'ready' | 'error';

export type AnimeDiagnosticPlaybackStatus = 'untested' | 'playing' | 'paused' | 'ended' | 'error' | 'unavailable';

export interface AnimeDiagnosticEntry {
  key: string;
  label: string;
  category: 'anime_tv' | 'anime_movie' | 'ordinary_movie' | 'ordinary_tv' | 'western_animation' | 'uncertain_control';
  tmdbId: number;
  mediaType: 'movie' | 'tv';
  seasonNumber?: number;
  episodeNumber?: number;
  title: string;
  detection: AnimeDetectionResult | null;
  wavePrioritisationEnabled: boolean;
  embedUrl: string | null;
  selectedCineSrcServer: string;
  playerLoadingStatus: AnimeDiagnosticLoadStatus;
  playbackStatus: AnimeDiagnosticPlaybackStatus;
  error: string | null;
  loadingDurationMs: number | null;
  observedEvents: string[];
  sessionDiagnostics?: AnimePlaybackSessionDiagnostics | null;
}
