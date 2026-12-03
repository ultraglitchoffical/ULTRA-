// ULTRA+ Real-Time Stream Diagnostics & Failover Service
// Tracks provider health, adblock verification, and automated failovers to VidFast

export interface StreamDiagnosticLog {
  id: string;
  timestamp: number;
  provider: string;
  level: 'info' | 'warn' | 'error' | 'success';
  category: 'connection' | 'adblock' | 'failover' | 'system';
  title: string;
  message: string;
  details?: Record<string, any>;
}

class StreamDiagnosticsService {
  private logs: StreamDiagnosticLog[] = [];
  private listeners: Set<(logs: StreamDiagnosticLog[]) => void> = new Set();
  private maxLogs = 50;

  constructor() {
    this.addLog({
      provider: 'vidfast',
      level: 'info',
      category: 'system',
      title: 'Stream Health Watchdog Active',
      message: 'Monitoring primary provider VidFast with automated failover policies.'
    });
  }

  public addLog(entry: Omit<StreamDiagnosticLog, 'id' | 'timestamp'>): StreamDiagnosticLog {
    const log: StreamDiagnosticLog = {
      id: `diag_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: Date.now(),
      ...entry
    };

    this.logs.unshift(log);
    if (this.logs.length > this.maxLogs) {
      this.logs = this.logs.slice(0, this.maxLogs);
    }

    this.notify();
    return log;
  }

  public getLogs(): StreamDiagnosticLog[] {
    return [...this.logs];
  }

  public clearLogs(): void {
    this.logs = [];
    this.notify();
  }

  public subscribe(callback: (logs: StreamDiagnosticLog[]) => void): () => void {
    this.listeners.add(callback);
    callback(this.getLogs());
    return () => {
      this.listeners.delete(callback);
    };
  }

  private notify() {
    const current = this.getLogs();
    this.listeners.forEach(cb => {
      try {
        cb(current);
      } catch (err) {
        console.error('[StreamDiagnostics] Listener error:', err);
      }
    });
  }
}

export const streamDiagnosticsService = new StreamDiagnosticsService();
