// ULTRA+ Provider-Aware 4K Quality Classification & Platform Playback Config Service
// Strictly tracks movie 4K availability per provider (Cinezo vs CineSRC) and per server,
// never applies movie 4K records to TV shows/episodes, and never fabricates cross-origin telemetry.

import { supabase, isSupabaseConfigured } from '../../lib/supabase';

export type QualityStatus =
  | '4k_available'
  | '4k_verified'
  | 'not_4k'
  | 'unverified'
  | 'temporarily_unavailable'
  | 'stale_verification';

export type VerificationSource =
  | 'user_reported'
  | 'admin_verified'
  | 'system_seeded'
  | 'playback_observation';

export type ServerAvailabilityStatus =
  | 'available'
  | 'temporarily_unavailable'
  | 'not_available';

export interface ServerQualityEntry {
  serverName: string;
  status: ServerAvailabilityStatus;
  supports4K: boolean;
  maxResolution?: string;
  lastCheckedAt?: string;
  notes?: string;
}

export interface MovieQualityRecord {
  id: string;
  tmdbId: number;
  title: string;
  providerId: string;
  status: QualityStatus;
  maxResolution: string;
  verificationSource: VerificationSource;
  playbackSuccess: boolean;
  isUserReported: boolean;
  notes?: string;
  servers: ServerQualityEntry[];
  lastVerifiedAt: string;
  updatedBy?: string;
}

export interface ProviderConfigRecord {
  providerId: string;
  name: string;
  priority: number;
  tier: 'primary' | 'alternative';
  enabled: boolean;
  sandboxEnabled: boolean;
  baseUrl: string;
  notes?: string;
  updatedAt: string;
}

export interface PlatformPlaybackSettings {
  autoFsEnabled: boolean;
  autoFsDefaultForNewUsers: boolean;
  primaryMovieProvider: string;
  secondaryMovieProvider: string;
  defaultTvProvider: string;
  updatedBy?: string;
  updatedAt: string;
}

const QUALITY_STORAGE_KEY = 'ultra_movie_quality_records_v1';
const SETTINGS_STORAGE_KEY = 'ultra_platform_playback_settings_v1';
const PROVIDER_CONFIG_STORAGE_KEY = 'ultra_provider_configs_v1';

// Preliminary Cinezo user-reported observations (admin-modifiable, never transferred to CineSRC or TV)
export const SEEDED_CINEZO_QUALITY_RECORDS: MovieQualityRecord[] = [
  // Reported 4K
  {
    id: 'cinezo_693134',
    tmdbId: 693134,
    title: 'Dune: Part Two',
    providerId: 'cinezo',
    status: '4k_available',
    maxResolution: '2160p (4K UHD)',
    verificationSource: 'user_reported',
    playbackSuccess: true,
    isUserReported: true,
    notes: 'User-reported 4K playback on Cinezo.',
    servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: '2026-04-01T00:00:00.000Z' }],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  },
  {
    id: 'cinezo_872585',
    tmdbId: 872585,
    title: 'Oppenheimer',
    providerId: 'cinezo',
    status: '4k_available',
    maxResolution: '2160p (4K UHD)',
    verificationSource: 'user_reported',
    playbackSuccess: true,
    isUserReported: true,
    notes: 'User-reported 4K playback on Cinezo.',
    servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: '2026-04-01T00:00:00.000Z' }],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  },
  {
    id: 'cinezo_533535',
    tmdbId: 533535,
    title: 'Deadpool & Wolverine',
    providerId: 'cinezo',
    status: '4k_available',
    maxResolution: '2160p (4K UHD)',
    verificationSource: 'user_reported',
    playbackSuccess: true,
    isUserReported: true,
    notes: 'User-reported 4K playback on Cinezo.',
    servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: '2026-04-01T00:00:00.000Z' }],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  },
  {
    id: 'cinezo_414906',
    tmdbId: 414906,
    title: 'The Batman',
    providerId: 'cinezo',
    status: '4k_available',
    maxResolution: '2160p (4K UHD)',
    verificationSource: 'user_reported',
    playbackSuccess: true,
    isUserReported: true,
    notes: 'User-reported 4K playback on Cinezo.',
    servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: '2026-04-01T00:00:00.000Z' }],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  },
  {
    id: 'cinezo_447365',
    tmdbId: 447365,
    title: 'Guardians of the Galaxy Vol. 3',
    providerId: 'cinezo',
    status: '4k_available',
    maxResolution: '2160p (4K UHD)',
    verificationSource: 'user_reported',
    playbackSuccess: true,
    isUserReported: true,
    notes: 'User-reported 4K playback on Cinezo.',
    servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: '2026-04-01T00:00:00.000Z' }],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  },
  {
    id: 'cinezo_940721',
    tmdbId: 940721,
    title: 'Godzilla Minus One',
    providerId: 'cinezo',
    status: '4k_available',
    maxResolution: '2160p (4K UHD)',
    verificationSource: 'user_reported',
    playbackSuccess: true,
    isUserReported: true,
    notes: 'User-reported 4K playback on Cinezo.',
    servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: '2026-04-01T00:00:00.000Z' }],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  },
  {
    id: 'cinezo_157336',
    tmdbId: 157336,
    title: 'Interstellar',
    providerId: 'cinezo',
    status: '4k_available',
    maxResolution: '2160p (4K UHD)',
    verificationSource: 'user_reported',
    playbackSuccess: true,
    isUserReported: true,
    notes: 'User-reported 4K playback on Cinezo.',
    servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: '2026-04-01T00:00:00.000Z' }],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  },
  // Tested without 4K
  {
    id: 'cinezo_76600',
    tmdbId: 76600,
    title: 'Avatar: The Way of Water',
    providerId: 'cinezo',
    status: 'not_4k',
    maxResolution: '1080p',
    verificationSource: 'user_reported',
    playbackSuccess: true,
    isUserReported: true,
    notes: 'Tested on Cinezo; 4K stream not available.',
    servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: false, maxResolution: '1080p', lastCheckedAt: '2026-04-01T00:00:00.000Z' }],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  },
  {
    id: 'cinezo_361743',
    tmdbId: 361743,
    title: 'Top Gun: Maverick',
    providerId: 'cinezo',
    status: 'not_4k',
    maxResolution: '1080p',
    verificationSource: 'user_reported',
    playbackSuccess: true,
    isUserReported: true,
    notes: 'Tested on Cinezo; 4K stream not available.',
    servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: false, maxResolution: '1080p', lastCheckedAt: '2026-04-01T00:00:00.000Z' }],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  },
  {
    id: 'cinezo_569094',
    tmdbId: 569094,
    title: 'Spider-Man: Across the Spider-Verse',
    providerId: 'cinezo',
    status: 'not_4k',
    maxResolution: '1080p',
    verificationSource: 'user_reported',
    playbackSuccess: true,
    isUserReported: true,
    notes: 'Tested on Cinezo; 4K stream not available.',
    servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: false, maxResolution: '1080p', lastCheckedAt: '2026-04-01T00:00:00.000Z' }],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  },
  {
    id: 'cinezo_603692',
    tmdbId: 603692,
    title: 'John Wick: Chapter 4',
    providerId: 'cinezo',
    status: 'not_4k',
    maxResolution: '1080p',
    verificationSource: 'user_reported',
    playbackSuccess: true,
    isUserReported: true,
    notes: 'Tested on Cinezo; 4K stream not available.',
    servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: false, maxResolution: '1080p', lastCheckedAt: '2026-04-01T00:00:00.000Z' }],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  },
  // Server-specific case: Barbie (346698)
  {
    id: 'cinezo_346698',
    tmdbId: 346698,
    title: 'Barbie',
    providerId: 'cinezo',
    status: 'temporarily_unavailable',
    maxResolution: '1080p (Alternate Server)',
    verificationSource: 'user_reported',
    playbackSuccess: true,
    isUserReported: true,
    notes: 'Initial Cinezo server temporarily unavailable; alternate Cinezo server works without 4K.',
    servers: [
      {
        serverName: 'Cinezo Initial Server',
        status: 'temporarily_unavailable',
        supports4K: false,
        lastCheckedAt: '2026-04-01T00:00:00.000Z',
        notes: 'Initial Cinezo server temporarily unavailable'
      },
      {
        serverName: 'Cinezo Alternate Server',
        status: 'available',
        supports4K: false,
        maxResolution: '1080p',
        lastCheckedAt: '2026-04-01T00:00:00.000Z',
        notes: 'Alternate Cinezo server works without 4K'
      }
    ],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  }
];

export const DEFAULT_PLATFORM_PLAYBACK_SETTINGS: PlatformPlaybackSettings = {
  autoFsEnabled: true,
  autoFsDefaultForNewUsers: true,
  primaryMovieProvider: 'cinezo',
  secondaryMovieProvider: 'cinesrc',
  defaultTvProvider: 'cinesrc',
  updatedAt: new Date().toISOString()
};

export const DEFAULT_PROVIDER_CONFIGS: ProviderConfigRecord[] = [
  {
    providerId: 'cinezo',
    name: 'Cinezo',
    priority: 1,
    tier: 'primary',
    enabled: true,
    sandboxEnabled: true,
    baseUrl: 'https://player.cinezo.live',
    notes: 'Primary 4K-capable movie provider (sandboxed iframe).',
    updatedAt: new Date().toISOString()
  },
  {
    providerId: 'cinesrc',
    name: 'Cinesrc',
    priority: 2,
    tier: 'alternative',
    enabled: true,
    sandboxEnabled: true,
    baseUrl: 'https://cinesrc.st',
    notes: 'Secondary alternative movie provider & default TV provider.',
    updatedAt: new Date().toISOString()
  },
  {
    providerId: 'vidzen',
    name: 'VidZen',
    priority: 3,
    tier: 'alternative',
    enabled: true,
    sandboxEnabled: true,
    baseUrl: 'https://vidzen.fun',
    notes: 'Alternative fallback provider.',
    updatedAt: new Date().toISOString()
  }
];

class QualityClassificationService {
  private recordsMap = new Map<string, MovieQualityRecord>();
  private platformSettings: PlatformPlaybackSettings = { ...DEFAULT_PLATFORM_PLAYBACK_SETTINGS };
  private providerConfigs: ProviderConfigRecord[] = [...DEFAULT_PROVIDER_CONFIGS];
  private listeners = new Set<() => void>();
  private isHydrating = false;
  private hasHydratedRemote = false;
  private sseSource: EventSource | null = null;
  private syncedPriorityIds = new Set<number>();

  constructor() {
    this.loadLocal();
    this.initRealtimePriorityStream();
  }

  private initRealtimePriorityStream(): void {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
    if (this.sseSource) return;

    try {
      const es = new EventSource('/api/community-4k/events');
      this.sseSource = es;

      es.addEventListener('init', (evt: MessageEvent) => {
        try {
          const payload = JSON.parse(evt.data);
          let changed = false;

          if (Array.isArray(payload?.cinesrc4kMovieIds)) {
            const activeSet = new Set<number>(payload.cinesrc4kMovieIds.map((n: unknown) => Number(n)));
            for (const tmdbId of activeSet) {
              if (!Number.isInteger(tmdbId) || tmdbId <= 0) continue;
              const key = `cinesrc_${tmdbId}`;
              if (!this.recordsMap.has(key)) {
                this.recordsMap.set(key, {
                  id: key,
                  tmdbId,
                  title: `TMDB #${tmdbId}`,
                  providerId: 'cinesrc',
                  status: '4k_available',
                  maxResolution: '2160p (4K UHD)',
                  verificationSource: 'user_reported',
                  playbackSuccess: true,
                  isUserReported: true,
                  notes: 'CineSRC supports 4K for this movie (Primary override).',
                  servers: [{ serverName: 'CineSRC Primary (4K)', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: new Date().toISOString() }],
                  lastVerifiedAt: new Date().toISOString()
                });
                changed = true;
              }
            }
          }

          if (Array.isArray(payload?.cinezo4kMovieIds)) {
            const activeSet = new Set<number>(payload.cinezo4kMovieIds.map((n: unknown) => Number(n)));
            for (const tmdbId of activeSet) {
              if (!Number.isInteger(tmdbId) || tmdbId <= 0) continue;
              const key = `cinezo_${tmdbId}`;
              if (!this.recordsMap.has(key)) {
                this.recordsMap.set(key, {
                  id: key,
                  tmdbId,
                  title: `TMDB #${tmdbId}`,
                  providerId: 'cinezo',
                  status: '4k_available',
                  maxResolution: '2160p (4K UHD)',
                  verificationSource: 'user_reported',
                  playbackSuccess: true,
                  isUserReported: true,
                  notes: 'Cinezo 4K available.',
                  servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: new Date().toISOString() }],
                  lastVerifiedAt: new Date().toISOString()
                });
                changed = true;
              }
            }
          }

          if (changed) {
            this.persistLocal();
            this.notify();
          }
        } catch {
          // ignore malformed event
        }
      });

      es.addEventListener('provider-priority-update', (evt: MessageEvent) => {
        try {
          const payload = JSON.parse(evt.data);
          const tmdbId = Number(payload?.tmdbId);
          if (!Number.isInteger(tmdbId) || tmdbId <= 0) return;

          this.applyRealtimeFlags(
            tmdbId,
            Boolean(payload.cinesrcSupports4k),
            Boolean(payload.cinezoSupports4k),
            payload.title
          );
        } catch {
          // ignore
        }
      });
    } catch {
      // EventSource unsupported or failed
    }
  }

  private applyRealtimeFlags(
    tmdbId: number,
    cinesrcSupports4k: boolean,
    cinezoSupports4k: boolean,
    title?: string
  ): void {
    const nowIso = new Date().toISOString();
    const cinesrcKey = `cinesrc_${tmdbId}`;
    const cinezoKey = `cinezo_${tmdbId}`;
    let changed = false;

    if (cinesrcSupports4k) {
      const existing = this.recordsMap.get(cinesrcKey);
      if (!existing || (existing.status !== '4k_available' && existing.status !== '4k_verified')) {
        this.recordsMap.set(cinesrcKey, {
          id: cinesrcKey,
          tmdbId,
          title: title || existing?.title || `TMDB #${tmdbId}`,
          providerId: 'cinesrc',
          status: '4k_available',
          maxResolution: '2160p (4K UHD)',
          verificationSource: 'user_reported',
          playbackSuccess: true,
          isUserReported: true,
          notes: 'Promoted to primary for this movie in real time via CineSRC 4K.',
          servers: [{ serverName: 'CineSRC Primary (4K)', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: nowIso }],
          lastVerifiedAt: nowIso
        });
        changed = true;
      }
    } else if (this.recordsMap.has(cinesrcKey)) {
      this.recordsMap.delete(cinesrcKey);
      changed = true;
    }

    if (cinezoSupports4k) {
      const existing = this.recordsMap.get(cinezoKey);
      if (!existing || (existing.status !== '4k_available' && existing.status !== '4k_verified')) {
        this.recordsMap.set(cinezoKey, {
          id: cinezoKey,
          tmdbId,
          title: title || existing?.title || `TMDB #${tmdbId}`,
          providerId: 'cinezo',
          status: '4k_available',
          maxResolution: '2160p (4K UHD)',
          verificationSource: 'user_reported',
          playbackSuccess: true,
          isUserReported: true,
          notes: 'Cinezo 4K confirmed.',
          servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: nowIso }],
          lastVerifiedAt: nowIso
        });
        changed = true;
      }
    }

    if (changed) {
      this.persistLocal();
      this.notify();
    }
  }

  private loadLocal(): void {
    for (const r of SEEDED_CINEZO_QUALITY_RECORDS) {
      this.recordsMap.set(`${r.providerId}_${r.tmdbId}`, r);
    }

    if (typeof window === 'undefined') return;
    try {
      const storedRecords = localStorage.getItem(QUALITY_STORAGE_KEY);
      if (storedRecords) {
        const parsed = JSON.parse(storedRecords);
        if (Array.isArray(parsed)) {
          for (const rec of parsed) {
            if (rec && rec.tmdbId && rec.providerId) {
              this.recordsMap.set(`${String(rec.providerId).toLowerCase()}_${Number(rec.tmdbId)}`, rec);
            }
          }
        }
      }
      const storedSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (storedSettings) {
        this.platformSettings = { ...DEFAULT_PLATFORM_PLAYBACK_SETTINGS, ...JSON.parse(storedSettings) };
      }
      const storedProviders = localStorage.getItem(PROVIDER_CONFIG_STORAGE_KEY);
      if (storedProviders) {
        const parsed = JSON.parse(storedProviders);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.providerConfigs = parsed.map((p) =>
            p?.providerId === 'cinezo'
              ? { ...p, sandboxEnabled: true, notes: 'Primary 4K-capable movie provider (sandboxed iframe).' }
              : p
          );
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  private persistTimer: any = null;

  private persistLocal(): void {
    if (typeof window === 'undefined') return;
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      try {
        localStorage.setItem(QUALITY_STORAGE_KEY, JSON.stringify(Array.from(this.recordsMap.values())));
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.platformSettings));
        localStorage.setItem(PROVIDER_CONFIG_STORAGE_KEY, JSON.stringify(this.providerConfigs));
      } catch {
        // ignore
      }
    }, 600);
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // ignore
      }
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async syncRemote(force = false): Promise<void> {
    if (this.isHydrating || (this.hasHydratedRemote && !force)) return;
    this.isHydrating = true;
    try {
      // 1. Try Express API first
      const res = await fetch('/api/playback/config');
      if (res.ok) {
        const json = await res.json();
        const data = json?.data;
        if (data) {
          if (data.settings) {
            this.platformSettings = { ...DEFAULT_PLATFORM_PLAYBACK_SETTINGS, ...data.settings };
          }
          if (Array.isArray(data.providers) && data.providers.length > 0) {
            this.providerConfigs = data.providers;
          }
          if (Array.isArray(data.qualityRecords)) {
            for (const rec of data.qualityRecords) {
              if (rec && rec.tmdbId && rec.providerId) {
                this.recordsMap.set(`${String(rec.providerId).toLowerCase()}_${Number(rec.tmdbId)}`, rec);
              }
            }
          }
          this.hasHydratedRemote = true;
          this.persistLocal();
          this.notify();
          return;
        }
      }

      // 2. Fallback to Supabase direct read if configured
      if (isSupabaseConfigured) {
        const [settingsRes, qualityRes] = await Promise.all([
          supabase.from('platform_playback_settings').select('*').eq('id', 'global').maybeSingle(),
          supabase.from('movie_quality_classifications').select('*')
        ]);

        if (!settingsRes.error && settingsRes.data) {
          this.platformSettings = {
            autoFsEnabled: Boolean(settingsRes.data.auto_fs_enabled),
            autoFsDefaultForNewUsers: Boolean(settingsRes.data.auto_fs_default_for_new_users),
            primaryMovieProvider: settingsRes.data.primary_movie_provider || 'cinezo',
            secondaryMovieProvider: settingsRes.data.secondary_movie_provider || 'cinesrc',
            defaultTvProvider: settingsRes.data.default_tv_provider || 'cinesrc',
            updatedBy: settingsRes.data.updated_by || undefined,
            updatedAt: settingsRes.data.updated_at || new Date().toISOString()
          };
        }

        if (!qualityRes.error && Array.isArray(qualityRes.data)) {
          for (const q of qualityRes.data) {
            const rec: MovieQualityRecord = {
              id: q.id,
              tmdbId: Number(q.tmdb_id),
              title: q.title || `TMDB #${q.tmdb_id}`,
              providerId: (q.provider_id || 'cinezo').toLowerCase(),
              status: q.status,
              maxResolution: q.max_resolution || 'Unknown',
              verificationSource: q.verification_source || 'user_reported',
              playbackSuccess: Boolean(q.playback_success),
              isUserReported: Boolean(q.is_user_reported),
              notes: q.notes || undefined,
              servers: Array.isArray(q.servers) ? q.servers : [],
              lastVerifiedAt: q.last_verified_at || new Date().toISOString(),
              updatedBy: q.updated_by || undefined
            };
            this.recordsMap.set(`${rec.providerId}_${rec.tmdbId}`, rec);
          }
        }
        this.hasHydratedRemote = true;
        this.persistLocal();
        this.notify();
      }
    } catch {
      // non-fatal
    } finally {
      this.isHydrating = false;
    }
  }

  async syncMoviePriority(tmdbId: number | string | null | undefined, force = false): Promise<'cinezo' | 'cinesrc'> {
    const numId = Number(tmdbId);
    if (!Number.isInteger(numId) || numId <= 0) return 'cinezo';
    if (!force && this.syncedPriorityIds.has(numId)) {
      return this.getEffectiveMoviePrimaryProvider(numId);
    }

    try {
      const res = await fetch(`/api/community-4k/provider-priority/${numId}`);
      if (res.ok) {
        const json = await res.json();
        const data = json?.data;
        if (data) {
          this.syncedPriorityIds.add(numId);
          this.applyRealtimeFlags(
            numId,
            Boolean(data.cinesrcSupports4k),
            Boolean(data.cinezoSupports4k),
            data.summary?.title
          );
          return data.primaryProvider === 'cinesrc' ? 'cinesrc' : 'cinezo';
        }
      }
    } catch {
      // fall back to local classification state
    }
    return this.getEffectiveMoviePrimaryProvider(numId);
  }

  applyCommunityReportChange(
    tmdbId: number,
    cinesrcSupports4k: boolean,
    cinezoSupports4k: boolean,
    title?: string
  ): void {
    this.syncedPriorityIds.add(tmdbId);
    this.applyRealtimeFlags(tmdbId, cinesrcSupports4k, cinezoSupports4k, title);
  }

  getPlatformSettings(): PlatformPlaybackSettings {
    return { ...this.platformSettings };
  }

  getProviderConfigs(): ProviderConfigRecord[] {
    return [...this.providerConfigs].sort((a, b) => a.priority - b.priority);
  }

  getDefaultMovieProvider(): string {
    const primary = this.platformSettings.primaryMovieProvider || 'cinezo';
    const primaryCfg = this.providerConfigs.find((p) => p.providerId === primary);
    if (primaryCfg && !primaryCfg.enabled) {
      return this.platformSettings.secondaryMovieProvider || 'cinesrc';
    }
    return primary;
  }

  getDefaultTVProvider(): string {
    return this.platformSettings.defaultTvProvider || 'cinesrc';
  }

  /**
   * Returns 'cinesrc' ONLY for movies where CineSRC has confirmed 4K support,
   * otherwise defaults to 'cinezo' (Cinezo remains the primary movie provider).
   */
  getEffectiveMoviePrimaryProvider(tmdbId: number | string | null | undefined): 'cinezo' | 'cinesrc' {
    if (this.isMovie4KEligible(tmdbId, 'movie', 'cinesrc')) {
      return 'cinesrc';
    }
    return this.getDefaultMovieProvider() === 'cinesrc' ? 'cinesrc' : 'cinezo';
  }

  /**
   * Content-type + per-movie provider priority resolver:
   * - TV shows exclusively use CineSRC as primary (Cinezo stays selectable).
   * - Movies use Cinezo as primary UNLESS CineSRC is 4K-positive for that specific movie.
   */
  getEffectiveProviderForContent(
    type: 'movie' | 'tv',
    tmdbId?: number | string | null
  ): string {
    if (type === 'tv') {
      return this.getDefaultTVProvider();
    }
    return this.getEffectiveMoviePrimaryProvider(tmdbId);
  }

  getAllRecords(providerId?: string): MovieQualityRecord[] {
    const list = Array.from(this.recordsMap.values());
    if (!providerId) return list;
    const normalized = providerId.toLowerCase();
    return list.filter((r) => r.providerId === normalized);
  }

  getMovieQualityRecord(
    tmdbId: number | string | null | undefined,
    type: 'movie' | 'tv' = 'movie',
    providerId = 'cinezo'
  ): MovieQualityRecord | null {
    // CRITICAL: Never apply movie 4K records to TV shows or episodes
    if (type !== 'movie') return null;
    const numId = Number(tmdbId);
    if (!Number.isInteger(numId) || numId <= 0) return null;
    const normalizedProvider = (providerId || 'cinezo').toLowerCase();
    return this.recordsMap.get(`${normalizedProvider}_${numId}`) || null;
  }

  /**
   * Returns true ONLY if the content is a movie with a 4K Available or 4K Verified
   * classification on the specified provider (Cinezo or CineSRC independently).
   */
  isMovie4KEligible(
    tmdbId: number | string | null | undefined,
    type: 'movie' | 'tv' = 'movie',
    providerId = 'cinezo'
  ): boolean {
    if (type !== 'movie') return false;
    const normalizedProvider = (providerId || 'cinezo').toLowerCase();
    const rec = this.getMovieQualityRecord(tmdbId, 'movie', normalizedProvider);
    return Boolean(rec && (rec.status === '4k_available' || rec.status === '4k_verified'));
  }

  /**
   * Returns true if the movie has 4K availability/verification on either Cinezo OR CineSRC.
   */
  isMovieAny4KEligible(
    tmdbId: number | string | null | undefined,
    type: 'movie' | 'tv' = 'movie'
  ): boolean {
    if (type !== 'movie') return false;
    return (
      this.isMovie4KEligible(tmdbId, 'movie', 'cinezo') ||
      this.isMovie4KEligible(tmdbId, 'movie', 'cinesrc')
    );
  }

  getVerified4KMovieIds(providerId = 'cinezo'): number[] {
    const normalized = providerId.toLowerCase();
    return Array.from(this.recordsMap.values())
      .filter((r) => r.providerId === normalized && (r.status === '4k_available' || r.status === '4k_verified'))
      .map((r) => r.tmdbId);
  }

  getStatusLabel(status: QualityStatus): string {
    switch (status) {
      case '4k_verified':
        return '4K Playback Verified';
      case '4k_available':
        return '4K Available';
      case 'not_4k':
        return 'Not Available in 4K';
      case 'temporarily_unavailable':
        return 'Temporarily Unavailable (Server-Specific)';
      case 'stale_verification':
        return 'Stale Verification (Recheck)';
      default:
        return 'Unverified';
    }
  }

  async savePlatformSettings(
    partial: Partial<PlatformPlaybackSettings>,
    adminEmail?: string
  ): Promise<PlatformPlaybackSettings> {
    this.platformSettings = {
      ...this.platformSettings,
      ...partial,
      updatedBy: adminEmail || this.platformSettings.updatedBy,
      updatedAt: new Date().toISOString()
    };
    this.persistLocal();
    this.notify();

    if (adminEmail) {
      try {
        await fetch('/api/admin/playback/config', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminEmail}`
          },
          body: JSON.stringify({ settings: this.platformSettings, adminEmail })
        });
      } catch {
        // non-fatal
      }
    }

    if (isSupabaseConfigured) {
      try {
        await supabase.from('platform_playback_settings').upsert({
          id: 'global',
          auto_fs_enabled: this.platformSettings.autoFsEnabled,
          auto_fs_default_for_new_users: this.platformSettings.autoFsDefaultForNewUsers,
          primary_movie_provider: this.platformSettings.primaryMovieProvider,
          secondary_movie_provider: this.platformSettings.secondaryMovieProvider,
          default_tv_provider: this.platformSettings.defaultTvProvider,
          updated_by: this.platformSettings.updatedBy || null,
          updated_at: this.platformSettings.updatedAt
        });
      } catch {
        // non-fatal
      }
    }

    return { ...this.platformSettings };
  }

  async saveProviderConfig(
    providerId: string,
    partial: Partial<ProviderConfigRecord>,
    adminEmail?: string
  ): Promise<ProviderConfigRecord[]> {
    this.providerConfigs = this.providerConfigs.map((cfg) =>
      cfg.providerId === providerId
        ? { ...cfg, ...partial, updatedAt: new Date().toISOString() }
        : cfg
    );
    this.persistLocal();
    this.notify();

    if (adminEmail) {
      try {
        await fetch('/api/admin/playback/config', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminEmail}`
          },
          body: JSON.stringify({ providerUpdate: { providerId, ...partial }, adminEmail })
        });
      } catch {
        // non-fatal
      }
    }

    return this.getProviderConfigs();
  }

  async upsertQualityRecord(
    record: Omit<MovieQualityRecord, 'id'> & { id?: string },
    adminEmail?: string
  ): Promise<MovieQualityRecord> {
    const providerId = (record.providerId || 'cinezo').toLowerCase();
    const key = `${providerId}_${record.tmdbId}`;
    const fullRecord: MovieQualityRecord = {
      ...record,
      id: record.id || key,
      providerId,
      lastVerifiedAt: record.lastVerifiedAt || new Date().toISOString(),
      servers: Array.isArray(record.servers) ? record.servers : [],
      updatedBy: adminEmail || record.updatedBy
    };

    this.recordsMap.set(key, fullRecord);
    this.persistLocal();
    this.notify();

    if (adminEmail) {
      try {
        await fetch(`/api/admin/playback/quality/${fullRecord.tmdbId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminEmail}`
          },
          body: JSON.stringify({ record: fullRecord, adminEmail })
        });
      } catch {
        // non-fatal
      }
    }

    if (isSupabaseConfigured) {
      try {
        await supabase.from('movie_quality_classifications').upsert({
          id: fullRecord.id,
          tmdb_id: fullRecord.tmdbId,
          title: fullRecord.title,
          provider_id: fullRecord.providerId,
          status: fullRecord.status,
          max_resolution: fullRecord.maxResolution,
          verification_source: fullRecord.verificationSource,
          playback_success: fullRecord.playbackSuccess,
          is_user_reported: fullRecord.isUserReported,
          notes: fullRecord.notes || null,
          servers: fullRecord.servers,
          last_verified_at: fullRecord.lastVerifiedAt,
          updated_by: fullRecord.updatedBy || null,
          updated_at: new Date().toISOString()
        });
      } catch {
        // non-fatal
      }
    }

    return fullRecord;
  }

  async deleteQualityRecord(
    tmdbId: number,
    providerId = 'cinezo',
    adminEmail?: string
  ): Promise<void> {
    const normalizedProvider = providerId.toLowerCase();
    this.recordsMap.delete(`${normalizedProvider}_${tmdbId}`);
    this.persistLocal();
    this.notify();

    if (adminEmail) {
      try {
        await fetch(`/api/admin/playback/quality/${tmdbId}?providerId=${encodeURIComponent(normalizedProvider)}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${adminEmail}`
          }
        });
      } catch {
        // non-fatal
      }
    }

    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('movie_quality_classifications')
          .delete()
          .match({ tmdb_id: tmdbId, provider_id: normalizedProvider });
      } catch {
        // non-fatal
      }
    }
  }
}

export const qualityClassificationService = new QualityClassificationService();
