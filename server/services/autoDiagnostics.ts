// ULTRA+ Server Internal Auto-Diagnostics
// Ring-buffered, sanitized, zero-leak telemetry

export interface ServerDiagnosticRecord {
  id: string;
  timestamp: string;
  errorType: string;
  route: string;
  component?: string;
  requestId?: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  recoveryAttempt?: string;
  recoveryResult: 'RECOVERED' | 'FALLBACK_APPLIED' | 'ISOLATED' | 'ROLLED_BACK' | 'IGNORED' | 'FAILED';
  details?: string;
}

const SENSITIVE_PATTERNS = [
  /bearer\s+[a-zA-Z0-9_\-\.]+/gi,
  /key=[a-zA-Z0-9_\-]+/gi,
  /token=[a-zA-Z0-9_\-\.]+/gi,
  /password=[^&\s]+/gi,
  /secret=[^&\s]+/gi,
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi
];

function sanitize(str: string): string {
  if (!str) return '';
  let clean = String(str);
  for (const pat of SENSITIVE_PATTERNS) {
    clean = clean.replace(pat, '[REDACTED]');
  }
  return clean.slice(0, 300);
}

class ServerAutoDiagnostics {
  private static instance: ServerAutoDiagnostics;
  private records: ServerDiagnosticRecord[] = [];
  private readonly MAX_RECORDS = 100;
  private errorSignatureCounts: Map<string, { count: number; lastSeen: number }> = new Map();

  private constructor() {}

  public static getInstance(): ServerAutoDiagnostics {
    if (!ServerAutoDiagnostics.instance) {
      ServerAutoDiagnostics.instance = new ServerAutoDiagnostics();
    }
    return ServerAutoDiagnostics.instance;
  }

  public record(params: Partial<ServerDiagnosticRecord>): ServerDiagnosticRecord {
    const safeDetails = sanitize(params.details || '');
    const sig = `${params.errorType || 'SERVER_ERROR'}:${params.route || '/'}:${safeDetails.slice(0, 50)}`;
    const now = Date.now();

    const sigData = this.errorSignatureCounts.get(sig);
    if (sigData && now - sigData.lastSeen < 15000 && sigData.count >= 3) {
      sigData.count++;
      sigData.lastSeen = now;
      return this.records[this.records.length - 1];
    } else if (sigData) {
      sigData.count++;
      sigData.lastSeen = now;
    } else {
      this.errorSignatureCounts.set(sig, { count: 1, lastSeen: now });
    }

    const record: ServerDiagnosticRecord = {
      id: `srv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      errorType: params.errorType || 'SERVER_ERROR',
      route: params.route || '/',
      component: params.component,
      requestId: params.requestId,
      severity: params.severity || 'MEDIUM',
      recoveryAttempt: params.recoveryAttempt,
      recoveryResult: params.recoveryResult || 'RECOVERED',
      details: safeDetails
    };

    this.records.push(record);
    if (this.records.length > this.MAX_RECORDS) {
      this.records.shift();
    }

    return record;
  }

  public getRecords(): ServerDiagnosticRecord[] {
    return [...this.records];
  }

  public clear(): void {
    this.records = [];
    this.errorSignatureCounts.clear();
  }
}

export const serverAutoDiagnostics = ServerAutoDiagnostics.getInstance();
