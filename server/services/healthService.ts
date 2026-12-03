// ULTRA+ Real-Time Health & Telemetry Service

import { tmdbService } from './tmdbService';
import { playbackService } from './playbackService';
import { serverCache } from '../cache/memoryCache';
import { SystemHealthReport } from '../../src/types/index';

const serverStartTime = Date.now();
let totalApiRequests = 0;

export function incrementRequestCount(): void {
  totalApiRequests++;
}

export async function getSystemHealthReport(): Promise<SystemHealthReport> {
  const [tmdbHealth, playbackHealth] = await Promise.all([
    tmdbService.checkHealth(),
    playbackService.checkHealth()
  ]);

  const uptimeSeconds = Math.floor((Date.now() - serverStartTime) / 1000);
  const cacheStats = serverCache.getStats();

  return {
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    services: {
      tmdb: {
        name: 'The Movie Database (TMDB)',
        status: tmdbHealth.status,
        latencyMs: tmdbHealth.latencyMs,
        lastChecked: new Date().toISOString(),
        message: tmdbHealth.message
      },
      vidcore: {
        name: 'VidCore Playback Gateway',
        status: playbackHealth.status,
        latencyMs: playbackHealth.latencyMs,
        lastChecked: new Date().toISOString(),
        message: playbackHealth.message
      },
      database: {
        name: 'ULTRASTREAM In-Memory Repository',
        status: 'operational',
        latencyMs: 1,
        lastChecked: new Date().toISOString(),
        message: 'Synchronized memory state engine operational.'
      },
      server: {
        name: 'Node.js Application Gateway',
        status: 'operational',
        latencyMs: 1,
        lastChecked: new Date().toISOString(),
        message: `Running on Node.js ${process.version}`
      }
    },
    metrics: {
      cacheEntries: cacheStats.entriesCount,
      cacheHitRatePercent: cacheStats.hitRatePercent,
      activeSessions: 1,
      totalRequests: totalApiRequests,
      uptimeSeconds
    },
    featureFlags: {
      enableAiDiscovery: Boolean(process.env.GEMINI_API_KEY),
      enableMultiProfiles: true,
      enableKidsMode: true,
      enableHoverPreviews: true,
      enableVidCorePlayer: true,
      enableDemoCatalogFallback: true
    }
  };
}
