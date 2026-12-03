// ULTRA+ Server-Side Playback, 4K Quality Classification & Auto-FS Config Store
// Persists in-memory + syncs to Supabase when service role / configured client is available

import { supabaseAdmin, isServerSupabaseConfigured } from './supabaseServer';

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

const INITIAL_SEEDED_RECORDS: MovieQualityRecord[] = [
  // Reported 4K on Cinezo (User-reported preliminary observations)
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
    notes: 'User-reported 4K stream available on Cinezo.',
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
    notes: 'User-reported 4K stream available on Cinezo.',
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
    notes: 'User-reported 4K stream available on Cinezo.',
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
    notes: 'User-reported 4K stream available on Cinezo.',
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
    notes: 'User-reported 4K stream available on Cinezo.',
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
    notes: 'User-reported 4K stream available on Cinezo.',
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
    notes: 'User-reported 4K stream available on Cinezo.',
    servers: [{ serverName: 'Cinezo Primary', status: 'available', supports4K: true, maxResolution: '2160p', lastCheckedAt: '2026-04-01T00:00:00.000Z' }],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  },
  // Tested without 4K on Cinezo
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
        notes: 'Alternate Cinezo server playable without 4K'
      }
    ],
    lastVerifiedAt: '2026-04-01T00:00:00.000Z'
  }
];

const INITIAL_PROVIDER_CONFIGS: ProviderConfigRecord[] = [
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

class PlaybackConfigStore {
  private qualityMap = new Map<string, MovieQualityRecord>();
  private providerConfigs = new Map<string, ProviderConfigRecord>();
  private platformSettings: PlatformPlaybackSettings = {
    autoFsEnabled: true,
    autoFsDefaultForNewUsers: true,
    primaryMovieProvider: 'cinezo',
    secondaryMovieProvider: 'cinesrc',
    defaultTvProvider: 'cinesrc',
    updatedAt: new Date().toISOString()
  };

  constructor() {
    for (const r of INITIAL_SEEDED_RECORDS) {
      this.qualityMap.set(`${r.providerId}_${r.tmdbId}`, r);
    }
    for (const p of INITIAL_PROVIDER_CONFIGS) {
      this.providerConfigs.set(p.providerId, p);
    }
  }

  getFullConfig() {
    return {
      settings: { ...this.platformSettings },
      providers: Array.from(this.providerConfigs.values()).sort((a, b) => a.priority - b.priority),
      qualityRecords: Array.from(this.qualityMap.values())
    };
  }

  async syncFromSupabase(): Promise<void> {
    if (!isServerSupabaseConfigured) return;
    try {
      const [settingsRes, providersRes, qualityRes] = await Promise.all([
        supabaseAdmin.from('platform_playback_settings').select('*').eq('id', 'global').maybeSingle(),
        supabaseAdmin.from('provider_configs').select('*').order('priority', { ascending: true }),
        supabaseAdmin.from('movie_quality_classifications').select('*')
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

      if (!providersRes.error && Array.isArray(providersRes.data) && providersRes.data.length > 0) {
        for (const p of providersRes.data) {
          this.providerConfigs.set(p.provider_id, {
            providerId: p.provider_id,
            name: p.name,
            priority: Number(p.priority || 1),
            tier: p.tier === 'primary' ? 'primary' : 'alternative',
            enabled: Boolean(p.enabled),
            sandboxEnabled: Boolean(p.sandbox_enabled),
            baseUrl: p.base_url,
            notes: p.notes || undefined,
            updatedAt: p.updated_at || new Date().toISOString()
          });
        }
      }

      if (!qualityRes.error && Array.isArray(qualityRes.data) && qualityRes.data.length > 0) {
        for (const q of qualityRes.data) {
          const rec: MovieQualityRecord = {
            id: q.id,
            tmdbId: Number(q.tmdb_id),
            title: q.title || `TMDB #${q.tmdb_id}`,
            providerId: q.provider_id || 'cinezo',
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
          this.qualityMap.set(`${rec.providerId}_${rec.tmdbId}`, rec);
        }
      }
    } catch {
      // Non-fatal fallback to in-memory seed
    }
  }

  async updatePlatformSettings(
    partial: Partial<PlatformPlaybackSettings>,
    adminEmail?: string
  ): Promise<PlatformPlaybackSettings> {
    this.platformSettings = {
      ...this.platformSettings,
      ...partial,
      updatedBy: adminEmail || this.platformSettings.updatedBy,
      updatedAt: new Date().toISOString()
    };

    if (isServerSupabaseConfigured) {
      try {
        await supabaseAdmin.from('platform_playback_settings').upsert({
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
        // Non-fatal
      }
    }

    return { ...this.platformSettings };
  }

  async updateProviderConfig(
    providerId: string,
    partial: Partial<ProviderConfigRecord>
  ): Promise<ProviderConfigRecord | null> {
    const existing = this.providerConfigs.get(providerId);
    if (!existing) return null;

    const updated: ProviderConfigRecord = {
      ...existing,
      ...partial,
      providerId,
      updatedAt: new Date().toISOString()
    };
    this.providerConfigs.set(providerId, updated);

    if (isServerSupabaseConfigured) {
      try {
        await supabaseAdmin.from('provider_configs').upsert({
          provider_id: updated.providerId,
          name: updated.name,
          priority: updated.priority,
          tier: updated.tier,
          enabled: updated.enabled,
          sandbox_enabled: updated.sandboxEnabled,
          base_url: updated.baseUrl,
          notes: updated.notes || null,
          updated_at: updated.updatedAt
        });
      } catch {
        // Non-fatal
      }
    }

    return updated;
  }

  async upsertQualityRecord(record: Omit<MovieQualityRecord, 'id'> & { id?: string }): Promise<MovieQualityRecord> {
    const providerId = (record.providerId || 'cinezo').toLowerCase();
    const key = `${providerId}_${record.tmdbId}`;
    const fullRecord: MovieQualityRecord = {
      ...record,
      id: record.id || key,
      providerId,
      lastVerifiedAt: record.lastVerifiedAt || new Date().toISOString(),
      servers: Array.isArray(record.servers) ? record.servers : []
    };
    this.qualityMap.set(key, fullRecord);

    if (isServerSupabaseConfigured) {
      try {
        await supabaseAdmin.from('movie_quality_classifications').upsert({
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
        // Non-fatal
      }
    }

    return fullRecord;
  }

  async deleteQualityRecord(tmdbId: number, providerId = 'cinezo'): Promise<boolean> {
    const key = `${providerId.toLowerCase()}_${tmdbId}`;
    const existed = this.qualityMap.delete(key);

    if (isServerSupabaseConfigured) {
      try {
        await supabaseAdmin
          .from('movie_quality_classifications')
          .delete()
          .match({ tmdb_id: tmdbId, provider_id: providerId.toLowerCase() });
      } catch {
        // Non-fatal
      }
    }

    return existed;
  }
}

export const playbackConfigStore = new PlaybackConfigStore();
