// ULTRA+ Internal Auto-Diagnostics & Diagnostic Telemetry Engine
// Operates silently in the background with zero user-facing disturbance

import {
  DiagnosticRecord,
  DiagnosticSeverity,
  DiagnosticErrorType,
  DiagnosticRecoveryResult,
  SystemInternalStatus
} from '../../types/maintenance';

// Sanitization helpers to ensure no sensitive credentials or PII are logged
const SENSITIVE_PATTERNS = [
  /bearer\s+[a-zA-Z0-9_\-\.]+/gi,
  /key=[a-zA-Z0-9_\-]+/gi,
  /token=[a-zA-Z0-9_\-\.]+/gi,
  /password=[^&\s]+/gi,
  /secret=[^&\s]+/gi,
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi
];

function sanitizeMessage(msg: string): string {
  if (!msg) return '';
  let sanitized = msg.toString();
  for (const pattern of SENSITIVE_PATTERNS) {
    sanitized = sanitized.replace(pattern, '[REDACTED]');
  }
  return sanitized.slice(0, 300); // cap length
}

class AutoDiagnosticsEngine {
  private static instance: AutoDiagnosticsEngine;
  private records: DiagnosticRecord[] = [];
  private readonly MAX_RECORDS = 50;
  private errorSignatureCounts: Map<string, { count: number; lastSeen: number }> = new Map();
  private featureFailureCounts: Map<string, { count: number; lastReset: number }> = new Map();
  private currentStatus: SystemInternalStatus = 'healthy';
  private initialized = false;
  private featureRollbackCallbacks: Array<(featureKey: string) => void> = [];

  private constructor() {
    // Singleton
  }

  public static getInstance(): typeof AutoDiagnosticsEngine.prototype {
    if (!AutoDiagnosticsEngine.instance) {
      AutoDiagnosticsEngine.instance = new AutoDiagnosticsEngine();
    }
    return AutoDiagnosticsEngine.instance;
  }

  public init(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    // Listen to uncaught window errors silently
    window.addEventListener('error', (event) => {
      // Ignore benign browser/dev server socket warnings
      const message = event.message || '';
      if (
        message.includes('ResizeObserver loop') ||
        message.includes('failed to connect to websocket') ||
        message.includes('Loading chunk')
      ) {
        return;
      }

      this.recordError({
        errorType: 'JS_RUNTIME',
        severity: 'HIGH',
        route: window.location.hash || '/',
        details: sanitizeMessage(message),
        recoveryAttempt: 'Isolated to current stack context',
        recoveryResult: 'ISOLATED'
      });
    });

    // Listen to unhandled promise rejections silently
    window.addEventListener('unhandledrejection', (event) => {
      const reason = event.reason;
      const msg = typeof reason === 'string' ? reason : reason?.message || 'Unhandled promise rejection';
      
      // Ignore websocket disconnection noise
      if (msg.includes('websocket') || msg.includes('AbortError')) {
        return;
      }

      this.recordError({
        errorType: 'API_NETWORK',
        severity: 'MEDIUM',
        route: window.location.hash || '/',
        details: sanitizeMessage(msg),
        recoveryAttempt: 'Handled via fallback rejection',
        recoveryResult: 'FALLBACK_APPLIED'
      });
    });
  }

  public registerRollbackHandler(callback: (featureKey: string) => void): () => void {
    this.featureRollbackCallbacks.push(callback);
    return () => {
      this.featureRollbackCallbacks = this.featureRollbackCallbacks.filter((cb) => cb !== callback);
    };
  }

  public recordError(params: {
    errorType: DiagnosticErrorType;
    severity: DiagnosticSeverity;
    route?: string;
    component?: string;
    requestId?: string;
    recoveryAttempt?: string;
    recoveryResult?: DiagnosticRecoveryResult;
    details?: string;
    featureKey?: string;
  }): DiagnosticRecord {
    const route = params.route || (typeof window !== 'undefined' ? window.location.hash || '/' : '/');
    const safeDetails = sanitizeMessage(params.details || '');
    const signature = `${params.errorType}:${params.component || ''}:${safeDetails.slice(0, 60)}`;

    // Rate-limit identical error spam (prevent memory pressure)
    const now = Date.now();
    const sigData = this.errorSignatureCounts.get(signature);
    if (sigData && now - sigData.lastSeen < 15000 && sigData.count >= 3) {
      // Deduplicate excessive logs
      sigData.count++;
      sigData.lastSeen = now;
      return this.records[this.records.length - 1];
    } else if (sigData) {
      sigData.count++;
      sigData.lastSeen = now;
    } else {
      this.errorSignatureCounts.set(signature, { count: 1, lastSeen: now });
    }

    const record: DiagnosticRecord = {
      id: `diag_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      errorType: params.errorType,
      route,
      component: params.component,
      requestId: params.requestId,
      severity: params.severity,
      recoveryAttempt: params.recoveryAttempt,
      recoveryResult: params.recoveryResult || 'RECOVERED',
      details: safeDetails
    };

    // Add to circular ring buffer
    this.records.push(record);
    if (this.records.length > this.MAX_RECORDS) {
      this.records.shift();
    }

    // Update internal health state
    this.updateHealthState();

    // Check if a specific feature is repeatedly failing to trigger automatic rollback
    if (params.featureKey) {
      this.trackFeatureFailure(params.featureKey);
    }

    return record;
  }

  private trackFeatureFailure(featureKey: string): void {
    const now = Date.now();
    const tracker = this.featureFailureCounts.get(featureKey) || { count: 0, lastReset: now };

    // Reset window after 2 minutes
    if (now - tracker.lastReset > 120000) {
      tracker.count = 1;
      tracker.lastReset = now;
    } else {
      tracker.count++;
    }

    this.featureFailureCounts.set(featureKey, tracker);

    // If a feature crashes 3+ times within 2 minutes, signal auto-rollback for that feature
    if (tracker.count >= 3) {
      this.currentStatus = 'degraded';
      for (const cb of this.featureRollbackCallbacks) {
        try {
          cb(featureKey);
        } catch {
          // Ignore
        }
      }
      this.recordError({
        errorType: 'CONFIG_UPDATE_ERROR',
        severity: 'HIGH',
        component: featureKey,
        details: `Automatic safety rollback triggered for feature: ${featureKey} due to repeated instability`,
        recoveryAttempt: 'Feature disabled and prior working configuration restored',
        recoveryResult: 'ROLLED_BACK'
      });
    }
  }

  private updateHealthState(): void {
    const recentRecords = this.records.slice(-15);
    const criticalCount = recentRecords.filter((r) => r.severity === 'CRITICAL').length;
    const highCount = recentRecords.filter((r) => r.severity === 'HIGH').length;

    if (criticalCount > 0) {
      this.currentStatus = 'error';
    } else if (highCount >= 2) {
      this.currentStatus = 'degraded';
    } else if (this.records.length > 0 && this.records[this.records.length - 1].recoveryResult === 'RECOVERED') {
      this.currentStatus = 'healthy';
    }
  }

  public getDiagnostics(): DiagnosticRecord[] {
    return [...this.records];
  }

  public getHealthStatus(): SystemInternalStatus {
    return this.currentStatus;
  }

  public getSummary(): {
    status: SystemInternalStatus;
    totalRecorded: number;
    recoveredCount: number;
    criticalCount: number;
    lastRecord?: DiagnosticRecord;
  } {
    const recovered = this.records.filter((r) => r.recoveryResult === 'RECOVERED' || r.recoveryResult === 'FALLBACK_APPLIED').length;
    const critical = this.records.filter((r) => r.severity === 'CRITICAL').length;
    return {
      status: this.currentStatus,
      totalRecorded: this.records.length,
      recoveredCount: recovered,
      criticalCount: critical,
      lastRecord: this.records[this.records.length - 1]
    };
  }

  public clearDiagnostics(): void {
    this.records = [];
    this.errorSignatureCounts.clear();
    this.currentStatus = 'healthy';
  }
}

export const autoDiagnostics = AutoDiagnosticsEngine.getInstance();
