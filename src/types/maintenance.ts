// ULTRA+ Internal Maintenance & Diagnostics Data Types
// Strictly internal diagnostic and configuration structures

export type DiagnosticSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type DiagnosticErrorType =
  | 'JS_RUNTIME'
  | 'API_NETWORK'
  | 'ROUTE_NOT_FOUND'
  | 'COMPONENT_CRASH'
  | 'IMAGE_FAILURE'
  | 'TMDB_ERROR'
  | 'PROVIDER_INIT'
  | 'RECOMMENDATION_FAILURE'
  | 'WATCH_PARTY_ERROR'
  | 'AUTH_ERROR'
  | 'NOTIFICATION_ERROR'
  | 'UI_RENDER_ERROR'
  | 'CONFIG_UPDATE_ERROR';

export type DiagnosticRecoveryResult =
  | 'RECOVERED'
  | 'FALLBACK_APPLIED'
  | 'ISOLATED'
  | 'ROLLED_BACK'
  | 'IGNORED'
  | 'FAILED';

export type SystemInternalStatus = 'healthy' | 'degraded' | 'recovering' | 'maintenance' | 'error';

export interface DiagnosticRecord {
  id: string;
  timestamp: string;
  errorType: DiagnosticErrorType;
  route: string;
  component?: string;
  requestId?: string;
  severity: DiagnosticSeverity;
  recoveryAttempt?: string;
  recoveryResult: DiagnosticRecoveryResult;
  details?: string;
}

export interface InternalFeatureFlags {
  enableFero: boolean;
  enableWatchParty: boolean;
  enablePersonalization: boolean;
  enableProviderSelector: boolean;
  enableTrailerPreviews: boolean;
  enableNewHomepage: boolean;
  enableExperimentalAnimations: boolean;
  enableImdbSync: boolean;
  enableKidsMode: boolean;
  enableHoverPreviews: boolean;
  enableAutoRecovery: boolean;
  [key: string]: boolean;
}

export interface InternalAppConfig {
  appVersion: string;
  configVersion: number;
  schemaVersion: number;
  recommendationModelVersion: string;
  featureFlagsVersion: number;
  featureFlags: InternalFeatureFlags;
  updatedAt: string;
  hash?: string;
}

export interface InternalHealthSnapshot {
  status: SystemInternalStatus;
  lastChecked: string;
  activeDiagnosticsCount: number;
  criticalCount: number;
  recoveredCount: number;
  services: {
    tmdb: { status: 'operational' | 'degraded' | 'down'; latencyMs: number };
    playback: { status: 'operational' | 'degraded' | 'down'; latencyMs: number };
    database: { status: 'operational' | 'degraded' | 'down'; latencyMs: number };
    aiAssistant: { status: 'operational' | 'degraded' | 'not_configured'; latencyMs: number };
  };
}
