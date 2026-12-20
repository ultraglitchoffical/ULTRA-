// ULTRA+ Admin Playback, Providers, 4K Quality & Auto-FS Configuration Manager

import React, { useState, useEffect, useMemo } from 'react';
import {
  PlaySquare,
  Server,
  Sparkles,
  Maximize2,
  Search,
  Plus,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Trash2,
  Edit3,
  Save,
  X,
  ArrowUp,
  ArrowDown,
  Shield,
  ShieldOff,
  Film,
  Activity
} from 'lucide-react';
import {
  qualityClassificationService,
  MovieQualityRecord,
  QualityStatus,
  VerificationSource,
  ServerQualityEntry,
  ServerAvailabilityStatus,
  ProviderConfigRecord,
  PlatformPlaybackSettings
} from '../../services/playback/qualityClassificationService';
import { api } from '../../services/api';
import { ContentItem } from '../../types/index';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { autoDiagnostics } from '../../services/maintenance/autoDiagnostics';

type QualityFilterPill = 'all' | '4k' | 'not_4k' | 'attention' | 'user_reported';

export const AdminPlaybackManager: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const adminEmail = user?.email || '';

  const [records, setRecords] = useState<MovieQualityRecord[]>(() =>
    qualityClassificationService.getAllRecords()
  );
  const [providerConfigs, setProviderConfigs] = useState<ProviderConfigRecord[]>(() =>
    qualityClassificationService.getProviderConfigs()
  );
  const [platformSettings, setPlatformSettings] = useState<PlatformPlaybackSettings>(() =>
    qualityClassificationService.getPlatformSettings()
  );
  const [isSyncing, setIsSyncing] = useState(false);

  // Filters & TMDB Live Search
  const [recordSearch, setRecordSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<QualityFilterPill>('all');
  const [tmdbQuery, setTmdbQuery] = useState('');
  const [tmdbResults, setTmdbResults] = useState<ContentItem[]>([]);
  const [isSearchingTmdb, setIsSearchingTmdb] = useState(false);

  // Editor modal state
  const [editingRecord, setEditingRecord] = useState<MovieQualityRecord | null>(null);
  const [isSavingRecord, setIsSavingRecord] = useState(false);

  // Diagnostics provider filter
  const [diagProviderFilter, setDiagProviderFilter] = useState<string>('all');

  const refreshLocalState = () => {
    setRecords(qualityClassificationService.getAllRecords());
    setProviderConfigs(qualityClassificationService.getProviderConfigs());
    setPlatformSettings(qualityClassificationService.getPlatformSettings());
  };

  useEffect(() => {
    refreshLocalState();
    const unsub = qualityClassificationService.subscribe(refreshLocalState);
    void qualityClassificationService.syncRemote(true);
    return () => {
      unsub();
    };
  }, []);

  // Debounced TMDB Movie Search to classify new titles
  useEffect(() => {
    const trimmed = tmdbQuery.trim();
    if (trimmed.length < 2) {
      setTmdbResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearchingTmdb(true);
      try {
        const res = await api.searchMulti(trimmed, 1);
        setTmdbResults((res || []).filter((item) => item.type === 'movie').slice(0, 8));
      } catch {
        setTmdbResults([]);
      } finally {
        setIsSearchingTmdb(false);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [tmdbQuery]);

  const handleForceSync = async () => {
    setIsSyncing(true);
    try {
      await qualityClassificationService.syncRemote(true);
      refreshLocalState();
      showToast('Playback configuration & 4K records synchronized', 'success');
    } catch {
      showToast('Failed to refresh remote playback configuration', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  // Auto-FS & Default Providers Update
  const handleUpdateSettings = async (partial: Partial<PlatformPlaybackSettings>, msg: string) => {
    try {
      await qualityClassificationService.savePlatformSettings(partial, adminEmail);
      showToast(msg, 'success');
    } catch {
      showToast('Failed to update platform playback settings', 'error');
    }
  };

  // Provider Config Toggle / Priority Update
  const handleToggleProviderEnabled = async (cfg: ProviderConfigRecord) => {
    try {
      await qualityClassificationService.saveProviderConfig(
        cfg.providerId,
        { enabled: !cfg.enabled },
        adminEmail
      );
      showToast(`${cfg.name} ${!cfg.enabled ? 'enabled' : 'disabled'}`, 'info');
    } catch {
      showToast('Failed to update provider status', 'error');
    }
  };

  const handleShiftPriority = async (cfg: ProviderConfigRecord, delta: -1 | 1) => {
    const sorted = [...providerConfigs].sort((a, b) => a.priority - b.priority);
    const idx = sorted.findIndex((p) => p.providerId === cfg.providerId);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return;
    const neighbor = sorted[targetIdx];
    try {
      await Promise.all([
        qualityClassificationService.saveProviderConfig(
          cfg.providerId,
          { priority: neighbor.priority, tier: neighbor.priority === 1 ? 'primary' : 'alternative' },
          adminEmail
        ),
        qualityClassificationService.saveProviderConfig(
          neighbor.providerId,
          { priority: cfg.priority, tier: cfg.priority === 1 ? 'primary' : 'alternative' },
          adminEmail
        )
      ]);
      showToast(`Updated provider priority order`, 'success');
    } catch {
      showToast('Failed to reorder providers', 'error');
    }
  };

  // Quick 4K Quality Actions
  const handleQuickStatus = async (rec: MovieQualityRecord, nextStatus: QualityStatus) => {
    const nextRes =
      nextStatus === '4k_verified' || nextStatus === '4k_available'
        ? '2160p (4K UHD)'
        : nextStatus === 'not_4k'
        ? '1080p'
        : rec.maxResolution;

    await qualityClassificationService.upsertQualityRecord(
      {
        ...rec,
        status: nextStatus,
        maxResolution: nextRes,
        verificationSource: 'admin_verified',
        isUserReported: nextStatus === '4k_verified' ? false : rec.isUserReported,
        lastVerifiedAt: new Date().toISOString()
      },
      adminEmail
    );
    showToast(`${rec.title}: marked as ${qualityClassificationService.getStatusLabel(nextStatus)}`, 'success');
  };

  const handleDeleteRecord = async (rec: MovieQualityRecord) => {
    await qualityClassificationService.deleteQualityRecord(rec.tmdbId, rec.providerId, adminEmail);
    showToast(`Removed 4K classification record for ${rec.title}`, 'info');
  };

  const handleStartNewFromTmdb = (movie: ContentItem) => {
    const existing = qualityClassificationService.getMovieQualityRecord(movie.id, 'movie', 'cinezo');
    if (existing) {
      setEditingRecord({ ...existing, servers: [...(existing.servers || [])] });
    } else {
      setEditingRecord({
        id: `cinezo_${movie.id}`,
        tmdbId: movie.id,
        title: movie.title,
        providerId: 'cinezo',
        status: '4k_verified',
        maxResolution: '2160p (4K UHD)',
        verificationSource: 'admin_verified',
        playbackSuccess: true,
        isUserReported: false,
        notes: '',
        servers: [
          {
            serverName: 'Cinezo Primary',
            status: 'available',
            supports4K: true,
            maxResolution: '2160p',
            lastCheckedAt: new Date().toISOString()
          }
        ],
        lastVerifiedAt: new Date().toISOString()
      });
    }
    setTmdbQuery('');
    setTmdbResults([]);
  };

  const handleSaveEditor = async () => {
    if (!editingRecord) return;
    setIsSavingRecord(true);
    try {
      await qualityClassificationService.upsertQualityRecord(
        {
          ...editingRecord,
          lastVerifiedAt: new Date().toISOString()
        },
        adminEmail
      );
      showToast(`Saved quality record for ${editingRecord.title}`, 'success');
      setEditingRecord(null);
    } catch {
      showToast('Failed to save quality classification record', 'error');
    } finally {
      setIsSavingRecord(false);
    }
  };

  const filteredRecords = useMemo(() => {
    const q = recordSearch.trim().toLowerCase();
    return records
      .filter((r) => {
        if (q) {
          const matchesTitle = r.title.toLowerCase().includes(q);
          const matchesId = String(r.tmdbId).includes(q);
          const matchesProvider = r.providerId.toLowerCase().includes(q);
          if (!matchesTitle && !matchesId && !matchesProvider) return false;
        }
        if (statusFilter === '4k') {
          return r.status === '4k_available' || r.status === '4k_verified';
        }
        if (statusFilter === 'not_4k') {
          return r.status === 'not_4k';
        }
        if (statusFilter === 'attention') {
          return r.status === 'temporarily_unavailable' || r.status === 'stale_verification' || r.status === 'unverified';
        }
        if (statusFilter === 'user_reported') {
          return r.isUserReported;
        }
        return true;
      })
      .sort((a, b) => new Date(b.lastVerifiedAt).getTime() - new Date(a.lastVerifiedAt).getTime());
  }, [records, recordSearch, statusFilter]);

  const diagnosticsList = useMemo(() => {
    const all = autoDiagnostics.getDiagnostics();
    if (diagProviderFilter === 'all') return all.slice().reverse().slice(0, 15);
    return all
      .filter((d) =>
        `${d.component || ''} ${d.details || ''} ${d.errorType || ''}`
          .toLowerCase()
          .includes(diagProviderFilter.toLowerCase())
      )
      .reverse()
      .slice(0, 15);
  }, [diagProviderFilter]);

  const getStatusBadgeStyle = (status: QualityStatus) => {
    switch (status) {
      case '4k_verified':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
      case '4k_available':
        return 'bg-amber-500/20 text-amber-200 border-amber-400/40';
      case 'not_4k':
        return 'bg-slate-700/60 text-slate-200 border-slate-600';
      case 'temporarily_unavailable':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
      case 'stale_verification':
        return 'bg-orange-500/20 text-orange-300 border-orange-500/40';
      default:
        return 'bg-slate-800 text-slate-400 border-slate-700';
    }
  };

  return (
    <div className="space-y-8">
      {/* Header Bar */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
            <PlaySquare className="w-5 h-5 text-[var(--accent)]" />
            <span>Playback Architecture, Cinezo 4K &amp; Auto-FS Control</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Manage provider priority (Cinezo Primary / CineSRC Alternative), Auto-FS global defaults, and provider-aware 4K movie verification records.
          </p>
        </div>

        <button
          onClick={handleForceSync}
          disabled={isSyncing}
          className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>Sync Config</span>
        </button>
      </div>

      {/* SECTION 1: Auto-FS Global Configuration & Provider Defaults */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
              <Maximize2 className="w-4 h-4 text-[var(--accent)]" />
              <span>Automatic Fullscreen (Auto-FS) Configuration</span>
            </h3>
            <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold border ${
              platformSettings.autoFsEnabled
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
            }`}>
              {platformSettings.autoFsEnabled ? 'Globally Enabled' : 'Globally Disabled'}
            </span>
          </div>

          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-white">Enable Auto-FS Feature Globally</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Allows playback to automatically open in the full-viewport Auto-FS overlay across ULTRA+.
                </p>
              </div>
              <button
                onClick={() =>
                  handleUpdateSettings(
                    { autoFsEnabled: !platformSettings.autoFsEnabled },
                    `Auto-FS globally ${!platformSettings.autoFsEnabled ? 'enabled' : 'disabled'}`
                  )
                }
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all shrink-0 ${
                  platformSettings.autoFsEnabled
                    ? 'bg-emerald-500 text-black'
                    : 'bg-slate-800 text-slate-300 border border-slate-700'
                }`}
              >
                {platformSettings.autoFsEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-white">Default Auto-FS for New / Unconfigured Users</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Sets the initial Auto-FS preference for guests and new profiles. Existing users&apos; saved preferences are never overwritten.
                </p>
              </div>
              <button
                onClick={() =>
                  handleUpdateSettings(
                    { autoFsDefaultForNewUsers: !platformSettings.autoFsDefaultForNewUsers },
                    `New-user Auto-FS default set to ${!platformSettings.autoFsDefaultForNewUsers ? 'ON' : 'OFF'}`
                  )
                }
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all shrink-0 ${
                  platformSettings.autoFsDefaultForNewUsers
                    ? 'bg-white text-black'
                    : 'bg-slate-800 text-slate-300 border border-slate-700'
                }`}
              >
                {platformSettings.autoFsDefaultForNewUsers ? 'Default ON' : 'Default OFF'}
              </button>
            </div>
          </div>
        </div>

        {/* SECTION 2: Playback & Provider Priority */}
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
              <Server className="w-4 h-4 text-[var(--accent)]" />
              <span>Provider Priority &amp; Sandbox Policy</span>
            </h3>
            <span className="text-[11px] text-slate-400 font-mono">
              TV Default: {platformSettings.defaultTvProvider.toUpperCase()}
            </span>
          </div>

          <div className="space-y-2.5">
            {providerConfigs.map((cfg, idx) => (
              <div
                key={cfg.providerId}
                className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-3 flex-wrap"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-white/10 text-white">
                      #{cfg.priority}
                    </span>
                    <span className="text-sm font-bold text-white">{cfg.name}</span>
                    <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border ${
                      cfg.tier === 'primary'
                        ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}>
                      {cfg.tier}
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded border font-mono flex items-center gap-1 ${
                      cfg.sandboxEnabled
                        ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                        : 'bg-sky-500/10 text-sky-300 border-sky-500/30'
                    }`}>
                      {cfg.sandboxEnabled ? <Shield className="w-3 h-3" /> : <ShieldOff className="w-3 h-3" />}
                      {cfg.sandboxEnabled ? 'Sandboxed' : 'Unsandboxed'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate max-w-md">{cfg.notes || cfg.baseUrl}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleShiftPriority(cfg, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 cursor-pointer"
                    title="Move priority up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleShiftPriority(cfg, 1)}
                    disabled={idx === providerConfigs.length - 1}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 cursor-pointer"
                    title="Move priority down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleToggleProviderEnabled(cfg)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      cfg.enabled
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    }`}
                  >
                    {cfg.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION 3: 4K Quality Management (Cinezo Provider-Aware) */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>4K Quality Classifications (Cinezo Movies Only)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Seeded observations are admin-modifiable. Classifications never apply to TV series or transfer from Cinezo to CineSRC.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-300 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
            {records.length} Classified Movies
          </span>
        </div>

        {/* Add / Classify New Movie via Live TMDB Search */}
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
          <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block">
            Classify or Add TMDB Movie (Cinezo)
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={tmdbQuery}
              onChange={(e) => setTmdbQuery(e.target.value)}
              placeholder="Search TMDB movies to add or update 4K classification (e.g. Blade Runner 2049)..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:border-[var(--accent)] outline-none"
            />
          </div>

          {isSearchingTmdb && (
            <p className="text-xs text-slate-400 animate-pulse">Searching TMDB catalog...</p>
          )}

          {tmdbResults.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
              {tmdbResults.map((m) => (
                <button
                  key={m.id}
                  onClick={() => handleStartNewFromTmdb(m)}
                  className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-left flex items-center gap-3 cursor-pointer transition-all"
                >
                  <div className="w-10 h-14 rounded-lg bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                    {m.posterPath ? (
                      <img src={m.posterPath} alt={m.title} className="w-full h-full object-cover" />
                    ) : (
                      <Film className="w-4 h-4 text-slate-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">{m.title}</p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      TMDB #{m.id} {m.year ? `• ${m.year}` : ''}
                    </p>
                    <span className="inline-flex items-center gap-1 text-[10px] text-amber-300 font-bold mt-1">
                      <Plus className="w-3 h-3" /> Classify Movie
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Filter Existing Records */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={recordSearch}
              onChange={(e) => setRecordSearch(e.target.value)}
              placeholder="Filter classified records by title or TMDB ID..."
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 outline-none focus:border-slate-600"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'all', label: 'All' },
              { id: '4k', label: '4K Available / Verified' },
              { id: 'not_4k', label: 'Not 4K' },
              { id: 'attention', label: 'Needs Recheck / Server Issue' },
              { id: 'user_reported', label: 'User-Reported' }
            ].map((pill) => (
              <button
                key={pill.id}
                onClick={() => setStatusFilter(pill.id as QualityFilterPill)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  statusFilter === pill.id
                    ? 'bg-white text-black'
                    : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* Classified Records List */}
        <div className="space-y-3">
          {filteredRecords.map((rec) => (
            <div
              key={rec.id}
              className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-extrabold text-white">{rec.title}</span>
                    <span className="text-[11px] font-mono text-slate-400 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                      TMDB #{rec.tmdbId}
                    </span>
                    <span className="text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded bg-white/10 text-white">
                      {rec.providerId}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusBadgeStyle(rec.status)}`}>
                      {qualityClassificationService.getStatusLabel(rec.status)}
                    </span>
                    {rec.isUserReported && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-semibold">
                        User-Reported
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-400">
                    Resolution: <strong className="text-slate-200">{rec.maxResolution}</strong> • Source:{' '}
                    <span className="font-mono">{rec.verificationSource}</span> • Updated:{' '}
                    {new Date(rec.lastVerifiedAt).toLocaleDateString()}
                  </p>
                  {rec.notes && <p className="text-xs text-slate-300 italic">{rec.notes}</p>}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  <button
                    onClick={() => handleQuickStatus(rec, '4k_verified')}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    title="Confirm 4K Verified"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Verify 4K</span>
                  </button>
                  <button
                    onClick={() => handleQuickStatus(rec, 'not_4k')}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    title="Mark Not 4K"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Not 4K</span>
                  </button>
                  <button
                    onClick={() => handleQuickStatus(rec, 'stale_verification')}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    title="Flag for recheck"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Recheck</span>
                  </button>
                  <button
                    onClick={() => setEditingRecord({ ...rec, servers: [...(rec.servers || [])] })}
                    className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    title="Edit record & server breakdown"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    onClick={() => handleDeleteRecord(rec)}
                    className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 cursor-pointer"
                    title="Remove record"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Per-server breakdown */}
              {rec.servers && rec.servers.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-800/80">
                  {rec.servers.map((srv, sIdx) => (
                    <div
                      key={`${rec.id}_srv_${sIdx}`}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] flex items-center gap-2"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        srv.status === 'available'
                          ? 'bg-emerald-400'
                          : srv.status === 'temporarily_unavailable'
                          ? 'bg-amber-400'
                          : 'bg-rose-400'
                      }`} />
                      <span className="font-semibold text-white">{srv.serverName}</span>
                      <span className="text-slate-400">
                        {srv.status === 'temporarily_unavailable'
                          ? 'Temp Unavailable'
                          : srv.supports4K
                          ? '4K OK'
                          : srv.maxResolution || 'No 4K'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 4: Provider-Filtered Playback Diagnostics */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--accent)]" />
            <span>Provider Playback Diagnostics</span>
          </h3>
          <div className="flex items-center gap-1.5">
            {['all', 'cinezo', 'cinesrc', 'vidzen'].map((p) => (
              <button
                key={p}
                onClick={() => setDiagProviderFilter(p)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase cursor-pointer ${
                  diagProviderFilter === p
                    ? 'bg-white text-black'
                    : 'bg-slate-950 text-slate-400 border border-slate-800'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {diagnosticsList.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            No diagnostic events recorded for {diagProviderFilter === 'all' ? 'any provider' : diagProviderFilter.toUpperCase()}.
          </p>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {diagnosticsList.map((d) => (
              <div
                key={d.id}
                className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-bold text-white">{d.errorType}</span>
                  {d.details && <p className="text-[11px] text-slate-400 font-mono truncate">{d.details}</p>}
                </div>
                <span className="text-[10px] font-mono text-slate-500 shrink-0">
                  {new Date(d.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Inline Editor Modal for 4K Classification & Per-Server Status */}
      {editingRecord && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Quality Record"
          data-tv-modal="true"
          className="fixed inset-0 z-[1000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-base font-extrabold text-white">
                  Edit Quality Record: {editingRecord.title}
                </h4>
                <p className="text-xs text-slate-400 font-mono">
                  TMDB #{editingRecord.tmdbId} • Provider: {editingRecord.providerId.toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                data-tv-modal-close="true"
                aria-label="Close quality editor"
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="font-bold text-slate-300 block mb-1.5">Classification Status</label>
                <select
                  value={editingRecord.status}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, status: e.target.value as QualityStatus })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white outline-none"
                >
                  <option value="4k_verified">4K Playback Verified</option>
                  <option value="4k_available">4K Available (User-Reported)</option>
                  <option value="not_4k">Not Available in 4K</option>
                  <option value="temporarily_unavailable">Temporarily Unavailable (Server-Specific)</option>
                  <option value="stale_verification">Stale Verification (Needs Recheck)</option>
                  <option value="unverified">Unverified</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-300 block mb-1.5">Max Resolution Label</label>
                <input
                  type="text"
                  value={editingRecord.maxResolution}
                  onChange={(e) =>
                    setEditingRecord({ ...editingRecord, maxResolution: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white outline-none"
                />
              </div>

              <div>
                <label className="font-bold text-slate-300 block mb-1.5">Verification Source</label>
                <select
                  value={editingRecord.verificationSource}
                  onChange={(e) =>
                    setEditingRecord({
                      ...editingRecord,
                      verificationSource: e.target.value as VerificationSource
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white outline-none"
                >
                  <option value="admin_verified">Admin Verified</option>
                  <option value="user_reported">User Reported</option>
                  <option value="playback_observation">Playback Observation</option>
                  <option value="system_seeded">System Seeded</option>
                </select>
              </div>

              <div className="flex items-center gap-4 pt-5">
                <label className="flex items-center gap-2 text-slate-200 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingRecord.playbackSuccess}
                    onChange={(e) =>
                      setEditingRecord({ ...editingRecord, playbackSuccess: e.target.checked })
                    }
                  />
                  <span>Playback Succeeded</span>
                </label>
                <label className="flex items-center gap-2 text-slate-200 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingRecord.isUserReported}
                    onChange={(e) =>
                      setEditingRecord({ ...editingRecord, isUserReported: e.target.checked })
                    }
                  />
                  <span>User-Reported</span>
                </label>
              </div>
            </div>

            <div className="text-xs">
              <label className="font-bold text-slate-300 block mb-1.5">Verification / Server Notes</label>
              <textarea
                rows={2}
                value={editingRecord.notes || ''}
                onChange={(e) => setEditingRecord({ ...editingRecord, notes: e.target.value })}
                placeholder="e.g. Initial Cinezo server temporarily unavailable; alternate Cinezo server works without 4K."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white outline-none"
              />
            </div>

            {/* Per-Server Availability Editor */}
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-300 uppercase tracking-wider">
                  Server-Specific Availability ({editingRecord.servers.length})
                </span>
                <button
                  onClick={() =>
                    setEditingRecord({
                      ...editingRecord,
                      servers: [
                        ...editingRecord.servers,
                        {
                          serverName: `Cinezo Server ${editingRecord.servers.length + 1}`,
                          status: 'available',
                          supports4K: false,
                          maxResolution: '1080p',
                          lastCheckedAt: new Date().toISOString()
                        }
                      ]
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Server
                </button>
              </div>

              {editingRecord.servers.map((srv, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2 items-center"
                >
                  <input
                    type="text"
                    value={srv.serverName}
                    onChange={(e) => {
                      const next = [...editingRecord.servers];
                      next[idx] = { ...srv, serverName: e.target.value };
                      setEditingRecord({ ...editingRecord, servers: next });
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                  />
                  <select
                    value={srv.status}
                    onChange={(e) => {
                      const next = [...editingRecord.servers];
                      next[idx] = { ...srv, status: e.target.value as ServerAvailabilityStatus };
                      setEditingRecord({ ...editingRecord, servers: next });
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                  >
                    <option value="available">Available</option>
                    <option value="temporarily_unavailable">Temp Unavailable</option>
                    <option value="not_available">Not Available</option>
                  </select>
                  <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={srv.supports4K}
                      onChange={(e) => {
                        const next = [...editingRecord.servers];
                        next[idx] = { ...srv, supports4K: e.target.checked };
                        setEditingRecord({ ...editingRecord, servers: next });
                      }}
                    />
                    <span>Supports 4K</span>
                  </label>
                  <button
                    onClick={() => {
                      const next = editingRecord.servers.filter((_, i) => i !== idx);
                      setEditingRecord({ ...editingRecord, servers: next });
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 font-bold justify-self-end cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                onClick={() => setEditingRecord(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEditor}
                disabled={isSavingRecord}
                className="px-5 py-2 rounded-xl bg-white hover:bg-slate-200 text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingRecord ? 'Saving...' : 'Save Classification'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
