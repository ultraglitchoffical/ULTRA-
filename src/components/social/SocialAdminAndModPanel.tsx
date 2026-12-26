// ULTRA+ Social — Human Moderation Queue & Admin Release Control Center
// Strictly human-operated (NO AI moderator). Every action requires server-verified role & audit reason.

import React, { useCallback, useEffect, useState } from 'react';
import { Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  SocialAuditLog,
  SocialBetaTester,
  SocialFeedbackSummary,
  SocialModerationActionType,
  SocialReleaseConfig,
  SocialReleaseState,
  SocialReport
} from '../../types/social';
import { socialApi } from '../../services/socialApi';
import { useTheme } from '../../context/ThemeContext';

const RELEASE_STATES: SocialReleaseState[] = ['planned', 'beta', 'approved', 'scheduled', 'live', 'delayed', 'paused', 'cancelled'];

interface SocialAdminAndModPanelProps {
  mode: 'moderation' | 'admin';
  onConfigChanged?: () => void;
}

export const SocialAdminAndModPanel: React.FC<SocialAdminAndModPanelProps> = ({ mode, onConfigChanged }) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const cardCls = isLight ? 'bg-white border border-black/10 text-black' : 'bg-[#0C0F15] border border-white/10 text-white';
  const mutedCls = isLight ? 'text-black/60' : 'text-zinc-400';
  const inputCls = isLight
    ? 'rounded-xl px-3 py-2 text-xs border bg-neutral-50 border-black/15 text-black'
    : 'rounded-xl px-3 py-2 text-xs border bg-[#141821] border-white/15 text-white';

  const [reports, setReports] = useState<SocialReport[]>([]);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Admin state
  const [config, setConfig] = useState<SocialReleaseConfig | null>(null);
  const [effectiveState, setEffectiveState] = useState<string>('');
  const [testers, setTesters] = useState<SocialBetaTester[]>([]);
  const [feedback, setFeedback] = useState<SocialFeedbackSummary | null>(null);
  const [auditLogs, setAuditLogs] = useState<SocialAuditLog[]>([]);
  const [testerUserId, setTesterUserId] = useState('');
  const [testerRole, setTesterRole] = useState<'tester' | 'moderator' | 'admin'>('tester');

  const load = useCallback(async () => {
    setError(null);
    try {
      if (mode === 'moderation') {
        setReports(await socialApi.getModerationReports());
      } else {
        const overview = await socialApi.getAdminOverview();
        setConfig(overview.config);
        setEffectiveState(overview.effectiveState);
        setTesters(overview.testers);
        setFeedback(overview.feedback);
        setAuditLogs(overview.auditLogs);
      }
    } catch (err: any) {
      setError(err?.message || 'Access denied or unavailable.');
    }
  }, [mode]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleModAction = async (report: SocialReport, actionType: SocialModerationActionType) => {
    const r = reason.trim() || `Human review action (${actionType}) on report ${report.id.slice(0, 8)}`;
    try {
      await socialApi.takeModerationAction({
        reportId: report.id,
        targetType: report.targetType,
        targetId: report.targetId,
        actionType,
        reason: r
      });
      setReason('');
      setNotice(`Action "${actionType}" logged.`);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Moderation action failed.');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setError(null);
    setNotice(null);
    try {
      const res = await socialApi.updateAdminConfig(config, reason.trim() || 'Admin release update');
      setConfig(res.config);
      setEffectiveState(res.effectiveState);
      setReason('');
      setNotice(`Release configuration saved (effective state: ${res.effectiveState}).`);
      onConfigChanged?.();
      await load();
    } catch (err: any) {
      setError(err?.message || 'Unable to update release configuration.');
    }
  };

  const handleAddTester = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testerUserId.trim()) return;
    try {
      await socialApi.upsertBetaTester({ userId: testerUserId.trim(), role: testerRole, status: 'active' });
      setTesterUserId('');
      setNotice('Beta tester updated.');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Unable to update beta tester.');
    }
  };

  if (mode === 'moderation') {
    return (
      <div className={`rounded-2xl p-6 space-y-4 ${cardCls}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" />
            <h3 className="text-sm font-semibold">Human Moderation Queue</h3>
          </div>
          <button type="button" onClick={() => load()} aria-label="Refresh moderation queue" className="p-2 rounded-lg hover:bg-white/10 cursor-pointer">
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
        <p className={`text-xs ${mutedCls}`}>
          Every report is reviewed by human moderators. There is no automated AI moderator.
        </p>

        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Optional review reason for audit log..."
          className={`w-full ${inputCls}`}
        />

        {error && <p className="text-xs text-rose-400">{error}</p>}
        {notice && <p className="text-xs text-emerald-400">{notice}</p>}

        {reports.length === 0 ? (
          <p className={`text-xs ${mutedCls}`}>No reports in queue.</p>
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <div key={r.id} className={`rounded-xl p-4 border space-y-2 ${isLight ? 'border-black/10' : 'border-white/10'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold uppercase tracking-wider">{r.category.replace(/_/g, ' ')} · {r.targetType}</span>
                  <span className={mutedCls}>{r.status} · {new Date(r.createdAt).toLocaleDateString()}</span>
                </div>
                {r.details && <p className="text-xs">{r.details}</p>}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button type="button" onClick={() => handleModAction(r, 'remove_content')} className="px-3 py-1.5 rounded-lg text-xs border border-rose-500/40 text-rose-400 cursor-pointer">Remove</button>
                  <button type="button" onClick={() => handleModAction(r, 'warn')} className="px-3 py-1.5 rounded-lg text-xs border border-white/15 cursor-pointer">Warn</button>
                  <button type="button" onClick={() => handleModAction(r, 'escalate')} className="px-3 py-1.5 rounded-lg text-xs border border-white/15 cursor-pointer">Escalate</button>
                  <button type="button" onClick={() => handleModAction(r, 'dismiss_report')} className="px-3 py-1.5 rounded-lg text-xs border border-white/15 cursor-pointer">Dismiss</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && <p className="text-xs text-rose-400">{error}</p>}
      {notice && <p className="text-xs text-emerald-400">{notice}</p>}

      {config && (
        <form onSubmit={handleSaveConfig} className={`rounded-2xl p-6 space-y-4 ${cardCls}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4" />
              <h3 className="text-sm font-semibold">Release Governance & Scheduled Launch</h3>
            </div>
            <span className={`text-xs ${mutedCls}`}>Effective: {effectiveState}</span>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <label className="space-y-1.5">
              <span className="font-semibold">Release state</span>
              <select value={config.releaseState} onChange={(e) => setConfig({ ...config, releaseState: e.target.value as SocialReleaseState })} className={`w-full ${inputCls}`}>
                {RELEASE_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="font-semibold">Scheduled UTC launch</span>
              <input
                value={config.scheduledLaunchAt}
                onChange={(e) => setConfig({ ...config, scheduledLaunchAt: e.target.value })}
                className={`w-full tabular-nums ${inputCls}`}
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-semibold">Delay / decision reason</span>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Logged to audit history"
                className={`w-full ${inputCls}`}
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={config.launchApproved} onChange={(e) => setConfig({ ...config, launchApproved: e.target.checked })} className="w-4 h-4 accent-white" />
              <span>Launch approved (required to go live)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={config.socialEnabled} onChange={(e) => setConfig({ ...config, socialEnabled: e.target.checked })} className="w-4 h-4 accent-white" />
              <span>Social enabled</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={config.betaEnabled} onChange={(e) => setConfig({ ...config, betaEnabled: e.target.checked })} className="w-4 h-4 accent-white" />
              <span>Beta access enabled</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={config.maintenanceMode} onChange={(e) => setConfig({ ...config, maintenanceMode: e.target.checked })} className="w-4 h-4 accent-white" />
              <span>Emergency pause / maintenance</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={config.feedbackOpen} onChange={(e) => setConfig({ ...config, feedbackOpen: e.target.checked })} className="w-4 h-4 accent-white" />
              <span>Community voting open</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={config.feedbackPublicResults} onChange={(e) => setConfig({ ...config, feedbackPublicResults: e.target.checked })} className="w-4 h-4 accent-white" />
              <span>Show vote totals publicly</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <button type="submit" className={`px-5 min-h-[42px] rounded-xl text-xs font-semibold cursor-pointer ${isLight ? 'bg-black text-white' : 'bg-white text-black'}`}>
              Save Release Configuration
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await socialApi.runAdminCleanup();
                setNotice(`Cleaned ${res.deletedStories} expired Stories and ${res.deletedSignals} stale call signals.`);
              }}
              className="px-4 min-h-[42px] rounded-xl text-xs border border-white/15 cursor-pointer"
            >
              Run Expired Story Cleanup
            </button>
          </div>
        </form>
      )}

      {feedback && feedback.totalsVisible && (
        <section className={`rounded-2xl p-5 ${cardCls}`}>
          <h4 className="text-sm font-semibold mb-2">Community Feedback Summary</h4>
          <p className={`text-xs tabular-nums ${mutedCls}`}>
            Like: {feedback.likeCount} ({feedback.likePercent}%) · Not Like: {feedback.notLikeCount} ({feedback.notLikePercent}%) · Total: {feedback.totalCount} · Signal: {feedback.recommendation}
          </p>
        </section>
      )}

      <section className={`rounded-2xl p-5 space-y-3 ${cardCls}`}>
        <h4 className="text-sm font-semibold">Beta Testers & Moderators ({testers.length})</h4>
        <form onSubmit={handleAddTester} className="flex flex-wrap gap-2">
          <input value={testerUserId} onChange={(e) => setTesterUserId(e.target.value)} placeholder="Supabase auth user UUID" className={`flex-1 min-w-[200px] ${inputCls}`} />
          <select value={testerRole} onChange={(e) => setTesterRole(e.target.value as any)} className={inputCls}>
            <option value="tester">tester</option>
            <option value="moderator">moderator</option>
            <option value="admin">admin</option>
          </select>
          <button type="submit" className={`px-4 min-h-[38px] rounded-xl text-xs font-semibold cursor-pointer ${isLight ? 'bg-black text-white' : 'bg-white text-black'}`}>Grant</button>
        </form>
      </section>

      <section className={`rounded-2xl p-5 space-y-2 ${cardCls}`}>
        <h4 className="text-sm font-semibold">Recent Audit Logs</h4>
        {auditLogs.length === 0 ? (
          <p className={`text-xs ${mutedCls}`}>No audit entries yet.</p>
        ) : (
          <div className="divide-y divide-white/10 text-xs">
            {auditLogs.slice(0, 15).map((a) => (
              <div key={a.id} className="py-2 flex flex-wrap justify-between gap-2">
                <span><span className="font-semibold">{a.action}</span> — {a.reason || a.targetType}</span>
                <span className={`tabular-nums ${mutedCls}`}>{new Date(a.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
