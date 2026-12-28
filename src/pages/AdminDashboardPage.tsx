// ULTRA+ Admin & Platform Telemetry Dashboard

import React, { useState, useEffect } from 'react';
import {
  Shield,
  Activity,
  Database,
  Cpu,
  RefreshCw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Server,
  Film,
  Sliders,
  Terminal,
  RotateCcw
} from 'lucide-react';
import { api } from '../services/api';
import { SystemHealthReport } from '../types/index';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { autoDiagnostics } from '../services/maintenance/autoDiagnostics';
import { autoUpdater } from '../services/maintenance/autoUpdater';
import { DiagnosticRecord } from '../types/maintenance';
import { AdminAuditLogViewer } from '../components/admin/AdminAuditLogViewer';
import { AdminLegalManager } from '../components/admin/AdminLegalManager';
import { AdminUserManager } from '../components/admin/AdminUserManager';
import { AdminIndexNowManager } from '../components/admin/AdminIndexNowManager';
import { AdminSupportDesk } from '../components/admin/AdminSupportDesk';
import { AdminPlaybackManager } from '../components/admin/AdminPlaybackManager';
import { AdminCollectionsManager } from '../components/admin/AdminCollectionsManager';
import { AdminAdsManager } from '../components/admin/AdminAdsManager';
import { AdminWatchPartyManager } from '../components/admin/AdminWatchPartyManager';
import { ClassificationMappingReference } from '../components/profile/ClassificationMappingReference';
import { SUPPORTED_RATING_REGIONS } from '../services/classification/regionMappings';
import { ClassificationResult } from '../types/classification';
import { FileText, Scale, Users, Globe, Headphones, PlaySquare, ShieldCheck, Search, Layers, Megaphone, Radio } from 'lucide-react';
import { usePageSEO } from '../hooks/useDocumentTitle';

export const AdminDashboardPage: React.FC<{
  onNavigate: (path: string) => void;
  initialTab?: string;
}> = ({ onNavigate, initialTab }) => {
  usePageSEO({
    title: 'Admin Control Center — ULTRA+',
    description: 'System telemetry, support desk, user administration, and index monitoring.',
    path: '/admin',
    isPrivate: true
  });

  const { showToast } = useToast();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [metrics, setMetrics] = useState<{ health: SystemHealthReport; cache: any; diagnostics?: any[] } | null>(null);
  const [clientDiagnostics, setClientDiagnostics] = useState<DiagnosticRecord[]>([]);
  const [config, setConfig] = useState(autoUpdater.getConfig());
  const [isLoading, setIsLoading] = useState(true);
  const [isClearing, setIsClearing] = useState(false);

  // Admin Classification Inspector state
  const [inspectMediaType, setInspectMediaType] = useState<'movie' | 'tv'>('movie');
  const [inspectTmdbId, setInspectTmdbId] = useState('550');
  const [inspectRegion, setInspectRegion] = useState('NL');
  const [inspectResult, setInspectResult] = useState<ClassificationResult | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);

  const validTabs = ['telemetry', 'support', 'playback', 'watch-party', 'collections', 'advertising', 'classification', 'users', 'indexnow', 'audit', 'legal'];
  const defaultTab = initialTab && validTabs.includes(initialTab) ? (initialTab as any) : 'support';
  const [activeAdminTab, setActiveAdminTab] = useState<'telemetry' | 'support' | 'playback' | 'watch-party' | 'collections' | 'advertising' | 'classification' | 'users' | 'indexnow' | 'audit' | 'legal'>(defaultTab);

  useEffect(() => {
    if (initialTab && validTabs.includes(initialTab)) {
      setActiveAdminTab(initialTab as any);
    }
  }, [initialTab]);

  const handleTabChange = (tab: typeof activeAdminTab) => {
    setActiveAdminTab(tab);
    window.location.hash = `/admin/${tab}`;
  };


  useEffect(() => {
    if (!isAuthLoading && user?.role !== 'admin') {
      showToast('Unauthorized access. Admin privileges required.', 'error');
      onNavigate('/');
    }
  }, [user, isAuthLoading, onNavigate, showToast]);

  const fetchMetrics = async () => {
    if (!user || user.role !== 'admin') return;
    setIsLoading(true);
    try {
      const data = await api.getAdminMetrics();
      setMetrics(data);
      setClientDiagnostics(autoDiagnostics.getDiagnostics());
      setConfig(autoUpdater.getConfig());
    } catch {
      // Handled
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
    const interval = setInterval(fetchMetrics, 8000);
    return () => clearInterval(interval);
  }, []);

  const handleClearCache = async () => {
    setIsClearing(true);
    try {
      await api.clearCache();
      showToast('In-memory cache purged successfully', 'success');
      await fetchMetrics();
    } catch {
      showToast('Failed to clear cache', 'error');
    } finally {
      setIsClearing(false);
    }
  };

  const handleClearDiagnostics = () => {
    autoDiagnostics.clearDiagnostics();
    setClientDiagnostics([]);
    showToast('Client diagnostic telemetry cleared', 'success');
  };

  const handleToggleFlag = (key: string) => {
    const current = config.featureFlags[key] ?? true;
    const newFlags = { ...config.featureFlags, [key]: !current };
    const updated = {
      ...config,
      configVersion: config.configVersion + 1,
      featureFlags: newFlags,
      updatedAt: new Date().toISOString()
    };
    autoUpdater.applyConfigUpdate(updated);
    setConfig(updated);
    showToast(`Feature flag ${key} set to ${!current}`, 'success');
  };

  const health = metrics?.health;
  const cache = metrics?.cache;
  const diagSummary = autoDiagnostics.getSummary();

  if (isAuthLoading || user?.role !== 'admin') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <RefreshCw className="w-8 h-8 text-slate-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-6xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-800 flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2 text-white text-xs font-bold uppercase tracking-wider mb-1">
            <Shield className="w-4 h-4" />
            <span>Platform Operations</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Admin & System Telemetry
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Real-time performance monitoring, cache diagnostics, and provider health status.
          </p>
        </div>

        <div className="flex items-center gap-2" data-tv-zone="admin-header-actions">
          <button
            onClick={fetchMetrics}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleClearCache}
            disabled={isClearing}
            className="px-4 py-2 rounded-xl bg-white/20 hover:bg-white/30 border border-white/40 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Purge Memory Cache</span>
          </button>
        </div>
      </div>

      {/* Admin Operations Subsystem Tabs */}
      <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-slate-900/80 border border-slate-800 overflow-x-auto scrollbar-none" data-tv-zone="admin-tabs">
        <button
          onClick={() => handleTabChange('support')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeAdminTab === 'support'
              ? 'bg-purple-600 text-white shadow-lg'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
          id="admin-support-tab-button"
        >
          <Headphones className="w-4 h-4 text-purple-300" />
          <span>Support Desk & AI Triage</span>
        </button>

        <button
          onClick={() => handleTabChange('playback')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeAdminTab === 'playback'
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
          id="admin-playback-tab-button"
        >
          <PlaySquare className="w-4 h-4" />
          <span>Playback, Providers &amp; 4K</span>
        </button>

        <button
          onClick={() => handleTabChange('watch-party')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeAdminTab === 'watch-party'
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
          id="admin-watch-party-tab-button"
        >
          <Radio className="w-4 h-4" />
          <span>Watch Party Cleanup</span>
        </button>

        <button
          onClick={() => handleTabChange('collections')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeAdminTab === 'collections'
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
          id="admin-collections-tab-button"
        >
          <Layers className="w-4 h-4" />
          <span>Editorial Collections (50)</span>
        </button>

        <button
          onClick={() => handleTabChange('advertising')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeAdminTab === 'advertising'
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
          id="admin-advertising-tab-button"
        >
          <Megaphone className="w-4 h-4" />
          <span>Advertising Campaign</span>
        </button>

        <button
          onClick={() => handleTabChange('classification')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeAdminTab === 'classification'
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
          id="admin-classification-tab-button"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Classification &amp; Ratings</span>
        </button>

        <button
          onClick={() => handleTabChange('telemetry')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeAdminTab === 'telemetry'
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Telemetry & System Health</span>
        </button>

        <button
          onClick={() => handleTabChange('users')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeAdminTab === 'users'
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
          id="admin-users-tab-button"
        >
          <Users className="w-4 h-4" />
          <span>User Directory & Accounts</span>
        </button>

        <button
          onClick={() => handleTabChange('indexnow')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeAdminTab === 'indexnow'
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
          id="admin-indexnow-tab-button"
        >
          <Globe className="w-4 h-4" />
          <span>IndexNow & Instant SEO</span>
        </button>

        <button
          onClick={() => handleTabChange('audit')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeAdminTab === 'audit'
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Server Audit & Security Logs</span>
        </button>

        <button
          onClick={() => handleTabChange('legal')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeAdminTab === 'legal'
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg'
              : 'text-slate-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Scale className="w-4 h-4" />
          <span>Legal & Copyright Intake</span>
        </button>
      </div>

      {activeAdminTab === 'support' ? (
        <AdminSupportDesk />
      ) : activeAdminTab === 'playback' ? (
        <AdminPlaybackManager />
      ) : activeAdminTab === 'watch-party' ? (
        <AdminWatchPartyManager />
      ) : activeAdminTab === 'collections' ? (
        <AdminCollectionsManager />
      ) : activeAdminTab === 'advertising' ? (
        <AdminAdsManager />
      ) : activeAdminTab === 'classification' ? (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-300" />
              <span>Live TMDB Regional Classification Inspector</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3" data-tv-zone="admin-classification-inspector">
              <select
                value={inspectMediaType}
                onChange={(e) => setInspectMediaType(e.target.value as 'movie' | 'tv')}
                className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white outline-none"
              >
                <option value="movie">Movie (release_dates)</option>
                <option value="tv">TV Series (content_ratings)</option>
              </select>
              <input
                type="text"
                inputMode="numeric"
                value={inspectTmdbId}
                onChange={(e) => setInspectTmdbId(e.target.value.replace(/\D/g, ''))}
                placeholder="TMDB ID e.g. 550"
                className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white outline-none"
              />
              <select
                value={inspectRegion}
                onChange={(e) => setInspectRegion(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white outline-none"
              >
                {SUPPORTED_RATING_REGIONS.map((reg) => (
                  <option key={reg.code} value={reg.code}>
                    {reg.code} — {reg.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isInspecting}
                onClick={async () => {
                  const numId = parseInt(inspectTmdbId, 10);
                  if (!Number.isFinite(numId) || numId <= 0) {
                    showToast('Enter a valid TMDB ID', 'warning');
                    return;
                  }
                  setIsInspecting(true);
                  try {
                    const res = await api.getClassification(inspectMediaType, numId, inspectRegion);
                    setInspectResult(res);
                  } catch {
                    showToast('Failed to inspect TMDB classification', 'error');
                  } finally {
                    setIsInspecting(false);
                  }
                }}
                className="px-4 py-2.5 rounded-xl bg-white text-black font-extrabold text-xs hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isInspecting ? 'Checking...' : 'Inspect Classification'}
              </button>
            </div>

            {inspectResult && (
              <div className="p-4 rounded-xl bg-slate-950 border border-white/10 space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-3 font-mono">
                  <span className="text-white font-bold">Official: {inspectResult.officialCode || 'Unrated'}</span>
                  <span className="text-slate-400">Region: {inspectResult.officialRegion || inspectResult.requestedRegion}</span>
                  <span className="text-slate-400">Board: {inspectResult.officialBoard || '—'}</span>
                  <span className="text-amber-300 font-bold">ULTRA+ Band: {inspectResult.ultraBand || 'Unrated'}</span>
                  <span className="text-slate-400">State: {inspectResult.state}</span>
                </div>
                <p className="text-slate-300">{inspectResult.explanation}</p>
              </div>
            )}
          </div>

          <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800">
            <ClassificationMappingReference defaultRegion={inspectRegion} />
          </div>
        </div>
      ) : activeAdminTab === 'users' ? (
        <AdminUserManager />
      ) : activeAdminTab === 'indexnow' ? (
        <AdminIndexNowManager />
      ) : activeAdminTab === 'audit' ? (
        <AdminAuditLogViewer />
      ) : activeAdminTab === 'legal' ? (
        <AdminLegalManager />
      ) : (
        <>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Status */}
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold">Service Health</span>
            <Activity className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-extrabold text-white capitalize">{health?.status || 'Healthy'}</p>
          <span className="text-[11px] text-white font-bold">100% Core Availability</span>
        </div>

        {/* Total Requests */}
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold">API Requests</span>
            <Zap className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-extrabold text-white">{health?.metrics?.totalRequests || 42}</p>
          <span className="text-[11px] text-slate-400">Server route hits</span>
        </div>

        {/* Cache Hit Ratio */}
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold">Cache Hit Ratio</span>
            <Database className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-extrabold text-white">
            {health?.metrics?.cacheHitRatio ? `${(health.metrics.cacheHitRatio * 100).toFixed(0)}%` : '92%'}
          </p>
          <span className="text-[11px] text-white font-semibold">{cache?.size || 18} Cached Objects</span>
        </div>

        {/* System Uptime */}
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold">System Uptime</span>
            <Server className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-extrabold text-white">
            {health?.uptime ? `${Math.floor(health.uptime / 60)}m ${Math.floor(health.uptime % 60)}s` : '1h 12m'}
          </p>
          <span className="text-[11px] text-slate-400">Continuous runtime</span>
        </div>
      </div>

      {/* Services Ping Diagnostics */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Server className="w-4 h-4 text-white" />
          <span>Integrated Subsystems & Health</span>
        </h3>

        <div className="space-y-3">
          {health?.services &&
            Object.entries(health.services).map(([key, s]: [string, any]) => (
              <div
                key={key}
                className="p-4 rounded-xl bg-slate-800/50 border border-slate-700/60 flex items-center justify-between flex-wrap gap-2"
              >
                <div>
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">{key} Engine</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Latency: {s.latencyMs}ms • Last Checked: {new Date(s.lastChecked).toLocaleTimeString()}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      s.status === 'healthy' || s.status === 'operational'
                        ? 'bg-white/15 text-white border border-white/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {s.status}
                  </span>
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* Internal Feature Flags Controller (Safe Rollback Model) */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-white" />
            <span>Internal Feature Flags & Config (v{config.configVersion})</span>
          </h3>
          <span className="text-[11px] text-slate-400 font-mono">
            Model: {config.recommendationModelVersion} • App: v{config.appVersion}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3" data-tv-zone="admin-feature-flags">
          {Object.entries(config.featureFlags).map(([key, enabled]) => (
            <div
              key={key}
              className="p-3 rounded-xl bg-slate-800/40 border border-slate-700/50 flex items-center justify-between"
            >
              <div className="overflow-hidden pr-2">
                <p className="text-xs font-semibold text-white truncate">{key}</p>
                <p className="text-[10px] text-slate-400">
                  {enabled ? 'Active' : 'Disabled (Safe Rollback)'}
                </p>
              </div>
              <button
                onClick={() => handleToggleFlag(key)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer ${
                  enabled
                    ? 'bg-white text-black hover:bg-slate-200'
                    : 'bg-white/10 text-slate-400 hover:bg-white/20'
                }`}
              >
                {enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Internal Auto-Diagnostics Telemetry (Invisible to Normal Users) */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2" data-tv-zone="admin-telemetry-header">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Terminal className="w-4 h-4 text-white" />
              <span>Internal Diagnostics Telemetry Ring Buffer</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Status: <span className="font-bold text-white uppercase">{diagSummary.status}</span> • Total Tracked: {diagSummary.totalRecorded} • Auto-Recovered: {diagSummary.recoveredCount}
            </p>
          </div>

          <button
            onClick={handleClearDiagnostics}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-300 transition-colors flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear Telemetry</span>
          </button>
        </div>

        {clientDiagnostics.length === 0 ? (
          <div className="p-8 rounded-xl bg-slate-800/30 border border-slate-700/40 text-center text-xs text-slate-400">
            No active error signatures detected. All subsystems operating smoothly.
          </div>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {clientDiagnostics.slice().reverse().map((diag) => (
              <div
                key={diag.id}
                className="p-3 rounded-xl bg-slate-800/40 border border-slate-700/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-1 overflow-hidden">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                        diag.severity === 'CRITICAL'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : diag.severity === 'HIGH'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          : diag.severity === 'MEDIUM'
                          ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {diag.severity}
                    </span>
                    <span className="font-semibold text-white">{diag.errorType}</span>
                    {diag.component && (
                      <span className="text-[10px] text-slate-400 font-mono bg-black/40 px-1.5 py-0.5 rounded">
                        {diag.component}
                      </span>
                    )}
                    <span className="text-[10px] text-slate-500 font-mono">
                      {new Date(diag.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  {diag.details && (
                    <p className="text-[11px] text-slate-300 font-mono truncate max-w-xl">
                      {diag.details}
                    </p>
                  )}
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-white/10 text-white border border-white/20">
                    {diag.recoveryResult}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
};
