// ULTRA+ Dev-Only Performance Diagnostics Monitor
// Captures Core Web Vitals & runtime diagnostics via native PerformanceObserver in development only.
// Exposes read-only snapshot at window.__ULTRA_PERF__.getReport() with zero UI clutter or external calls.

export interface PerformanceDiagnosticReport {
  timestamp: string;
  lcpMs: number | null;
  cls: number;
  maxEventDurationMs: number | null;
  longTaskCount: number;
  totalLongTaskDurationMs: number;
  maxLongTaskMs: number;
  memoryMB: {
    usedJSHeapMB: number;
    totalJSHeapMB: number;
    heapLimitMB: number;
  } | null;
  domNodes: number;
}

let initialized = false;
let lcpMs: number | null = null;
let cls = 0;
let maxEventDurationMs: number | null = null;
let longTaskCount = 0;
let totalLongTaskDurationMs = 0;
let maxLongTaskMs = 0;

function readMemorySnapshot(): PerformanceDiagnosticReport['memoryMB'] {
  if (typeof performance === 'undefined') return null;
  const mem = (performance as unknown as {
    memory?: {
      usedJSHeapSize: number;
      totalJSHeapSize: number;
      jsHeapSizeLimit: number;
    };
  }).memory;
  if (!mem) return null;
  return {
    usedJSHeapMB: Number((mem.usedJSHeapSize / (1024 * 1024)).toFixed(2)),
    totalJSHeapMB: Number((mem.totalJSHeapSize / (1024 * 1024)).toFixed(2)),
    heapLimitMB: Number((mem.jsHeapSizeLimit / (1024 * 1024)).toFixed(2))
  };
}

export function getPerformanceDiagnosticReport(): PerformanceDiagnosticReport {
  return {
    timestamp: new Date().toISOString(),
    lcpMs: lcpMs !== null ? Number(lcpMs.toFixed(1)) : null,
    cls: Number(cls.toFixed(4)),
    maxEventDurationMs: maxEventDurationMs !== null ? Number(maxEventDurationMs.toFixed(1)) : null,
    longTaskCount,
    totalLongTaskDurationMs: Number(totalLongTaskDurationMs.toFixed(1)),
    maxLongTaskMs: Number(maxLongTaskMs.toFixed(1)),
    memoryMB: readMemorySnapshot(),
    domNodes: typeof document !== 'undefined' ? document.getElementsByTagName('*').length : 0
  };
}

export function resetPerformanceDiagnostics(): void {
  lcpMs = null;
  cls = 0;
  maxEventDurationMs = null;
  longTaskCount = 0;
  totalLongTaskDurationMs = 0;
  maxLongTaskMs = 0;
}

export function initPerformanceMonitor(): void {
  if (!import.meta.env.DEV || initialized || typeof window === 'undefined') {
    return;
  }
  initialized = true;

  if (typeof PerformanceObserver !== 'undefined') {
    const supported = PerformanceObserver.supportedEntryTypes || [];

    if (supported.includes('largest-contentful-paint')) {
      try {
        const lcpObserver = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last) {
            lcpMs = last.startTime;
          }
        });
        lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
      } catch {
        // ignore unsupported observer options
      }
    }

    if (supported.includes('layout-shift')) {
      try {
        const clsObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>) {
            if (!entry.hadRecentInput && typeof entry.value === 'number') {
              cls += entry.value;
            }
          }
        });
        clsObserver.observe({ type: 'layout-shift', buffered: true });
      } catch {
        // ignore unsupported observer options
      }
    }

    if (supported.includes('longtask')) {
      try {
        const longTaskObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            longTaskCount += 1;
            totalLongTaskDurationMs += entry.duration;
            if (entry.duration > maxLongTaskMs) {
              maxLongTaskMs = entry.duration;
            }
          }
        });
        longTaskObserver.observe({ type: 'longtask', buffered: true });
      } catch {
        // ignore unsupported observer options
      }
    }

    if (supported.includes('event')) {
      try {
        const eventObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (maxEventDurationMs === null || entry.duration > maxEventDurationMs) {
              maxEventDurationMs = entry.duration;
            }
          }
        });
        eventObserver.observe({ type: 'event', buffered: true, durationThreshold: 40 } as PerformanceObserverInit);
      } catch {
        // ignore unsupported observer options
      }
    }
  }

  (window as unknown as {
    __ULTRA_PERF__?: {
      getReport: typeof getPerformanceDiagnosticReport;
      reset: typeof resetPerformanceDiagnostics;
    };
  }).__ULTRA_PERF__ = {
    getReport: getPerformanceDiagnosticReport,
    reset: resetPerformanceDiagnostics
  };
}
