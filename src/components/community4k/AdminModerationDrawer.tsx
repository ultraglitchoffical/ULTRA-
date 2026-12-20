import React, { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  History,
  RotateCcw,
  Shield,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { community4kService } from '../../services/community4kService';
import {
  Community4kModerationOverview,
  Community4kReport,
  Community4kReportStatus
} from '../../types/community4k';

interface AdminModerationDrawerProps {
  onClose: () => void;
  onDataChanged: () => void;
}

type ModerationTab = 'flags' | 'reports' | 'suspensions' | 'logs';

const STATUS_CHOICES: Community4kReportStatus[] = [
  '4K Playback Verified',
  '4K Available',
  'No 4K Available',
  'Playback Error',
  'Not Tested'
];

export const AdminModerationDrawer: React.FC<AdminModerationDrawerProps> = ({
  onClose,
  onDataChanged
}) => {
  const { themeMode } = useTheme();
  const { showToast } = useToast();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const [tab, setTab] = useState<ModerationTab>('flags');
  const [overview, setOverview] = useState<Community4kModerationOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Inline Override Editor
  const [editingReport, setEditingReport] = useState<Community4kReport | null>(null);
  const [overrideStatus, setOverrideStatus] = useState<Community4kReportStatus>('4K Playback Verified');
  const [overrideResolution, setOverrideResolution] = useState('2160p (4K)');
  const [overrideNotes, setOverrideNotes] = useState('');

  // Quick Suspend State
  const [suspendReason, setSuspendReason] = useState('');

  const loadOverview = async () => {
    setLoading(true);
    try {
      const data = await community4kService.getModerationOverview();
      setOverview(data);
    } catch (err: any) {
      showToast(err?.message || 'Unable to load moderation console.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  const handleResolveFlag = async (flagId: string, decision: 'resolved' | 'dismissed', removeTargetReport: boolean) => {
    setBusyId(flagId);
    try {
      await community4kService.resolveFlag(flagId, decision, removeTargetReport);
      showToast(
        removeTargetReport ? 'Flag resolved and target report removed.' : `Flag marked ${decision}.`,
        'success'
      );
      await loadOverview();
      onDataChanged();
    } catch (err: any) {
      showToast(err?.message || 'Failed resolving flag.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleModerateReport = async (reportId: string, action: 'remove' | 'restore') => {
    setBusyId(reportId);
    try {
      await community4kService.moderateReport(reportId, { action });
      showToast(action === 'remove' ? 'Report removed.' : 'Report restored.', 'info');
      await loadOverview();
      onDataChanged();
    } catch (err: any) {
      showToast(err?.message || 'Moderation action failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReport) return;
    setBusyId(editingReport.id);
    try {
      await community4kService.moderateReport(editingReport.id, {
        action: 'override',
        status: overrideStatus,
        observedResolution: overrideResolution,
        notes: overrideNotes,
        playbackVerified: overrideStatus === '4K Playback Verified'
      });
      showToast(`Moderator override saved for "${editingReport.title}".`, 'success');
      setEditingReport(null);
      await loadOverview();
      onDataChanged();
    } catch (err: any) {
      showToast(err?.message || 'Failed saving override.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSuspendAuthor = async (report: Community4kReport) => {
    const reason = suspendReason.trim() || 'Repeated inaccurate or spam 4K submissions';
    setBusyId(report.userId);
    try {
      await community4kService.suspendUser(report.userId, report.userEmail, reason);
      showToast(`Suspended reporting access for ${report.userEmail}.`, 'info');
      setSuspendReason('');
      await loadOverview();
    } catch (err: any) {
      showToast(err?.message || 'Unable to suspend account.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnsuspend = async (userId: string) => {
    setBusyId(userId);
    try {
      await community4kService.unsuspendUser(userId);
      showToast('Account reporting privileges restored.', 'success');
      await loadOverview();
    } catch (err: any) {
      showToast(err?.message || 'Unable to unsuspend account.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openFlagsCount = overview?.flags.filter((f) => f.status === 'open').length || 0;
  const activeSuspensions = overview?.suspensions.filter((s) => s.active) || [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      data-tv-modal="true"
      aria-label="Community 4K Moderation Console"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-3xl h-full border-l flex flex-col overflow-hidden shadow-2xl ${
          isLight
            ? 'bg-white border-black/15 text-black'
            : 'bg-[#090C12] border-white/15 text-white'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-4 shrink-0 ${
            isLight ? 'border-black/10' : 'border-white/10'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5" />
            <div>
              <h2 className="text-base font-bold">Community 4K Moderation Console</h2>
              <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                Review flagged submissions, override summaries, manage account suspensions, and audit changes.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            data-tv-modal-close="true"
            className={`w-10 h-10 rounded-lg border inline-flex items-center justify-center cursor-pointer ${
              isLight ? 'border-black/15 hover:bg-black/5' : 'border-white/15 hover:bg-white/10'
            }`}
            aria-label="Close moderation console"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          className={`px-5 py-2.5 border-b flex items-center gap-2 overflow-x-auto shrink-0 ${
            isLight ? 'border-black/10 bg-neutral-50' : 'border-white/10 bg-[#0D111A]'
          }`}
        >
          {[
            { id: 'flags' as ModerationTab, label: `Flagged Queue (${openFlagsCount})` },
            { id: 'reports' as ModerationTab, label: `All Reports (${overview?.reports.length ?? 0})` },
            { id: 'suspensions' as ModerationTab, label: `Suspensions (${activeSuspensions.length})` },
            { id: 'logs' as ModerationTab, label: `Audit & History (${overview?.moderationLogs.length ?? 0})` }
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tab === item.id
                  ? isLight
                    ? 'bg-black text-white'
                    : 'bg-white text-black'
                  : isLight
                  ? 'text-neutral-700 hover:bg-black/5'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`h-24 rounded-xl animate-pulse ${
                    isLight ? 'bg-neutral-100' : 'bg-white/5'
                  }`}
                />
              ))}
            </div>
          ) : !overview ? null : tab === 'flags' ? (
            overview.flags.length === 0 ? (
              <p className={`text-sm ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                No community flags have been filed.
              </p>
            ) : (
              <div className="space-y-3">
                {overview.flags.map((flag) => (
                  <div
                    key={flag.id}
                    className={`rounded-xl border p-4 space-y-2 ${
                      isLight ? 'border-black/10 bg-neutral-50' : 'border-white/10 bg-[#0E121B]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold">
                        {flag.reason} · TMDB #{flag.tmdbId}
                      </span>
                      <span className="uppercase font-mono text-[11px] tabular-nums">
                        {flag.status} · {new Date(flag.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                      Flagged by {flag.flaggedByEmail} {flag.details ? `— "${flag.details}"` : ''}
                    </p>
                    {flag.status === 'open' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busyId === flag.id}
                          onClick={() => void handleResolveFlag(flag.id, 'resolved', true)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 cursor-pointer"
                        >
                          Remove Report &amp; Resolve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === flag.id}
                          onClick={() => void handleResolveFlag(flag.id, 'dismissed', false)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                            isLight ? 'border-black/15 hover:bg-black/5' : 'border-white/15 hover:bg-white/10'
                          }`}
                        >
                          Dismiss Flag
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )
          ) : tab === 'reports' ? (
            <div className="space-y-3">
              {editingReport && (
                <form
                  onSubmit={handleSaveOverride}
                  className={`rounded-xl border p-4 space-y-3 ${
                    isLight ? 'border-black/20 bg-neutral-50' : 'border-white/25 bg-[#121723]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        Override &ldquo;{editingReport.title}&rdquo; ({editingReport.provider.toUpperCase()})
                      </span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingReport(null)}
                      className="text-xs underline cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={overrideStatus}
                      onChange={(e) => setOverrideStatus(e.target.value as Community4kReportStatus)}
                      className={`px-3 py-2 rounded-lg border text-xs ${
                        isLight ? 'bg-white border-black/15' : 'bg-[#090B11] border-white/15'
                      }`}
                    >
                      {STATUS_CHOICES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={overrideResolution}
                      onChange={(e) => setOverrideResolution(e.target.value)}
                      placeholder="Observed resolution"
                      className={`px-3 py-2 rounded-lg border text-xs ${
                        isLight ? 'bg-white border-black/15' : 'bg-[#090B11] border-white/15'
                      }`}
                    />
                  </div>
                  <input
                    type="text"
                    value={overrideNotes}
                    onChange={(e) => setOverrideNotes(e.target.value)}
                    placeholder="Moderator note"
                    className={`w-full px-3 py-2 rounded-lg border text-xs ${
                      isLight ? 'bg-white border-black/15' : 'bg-[#090B11] border-white/15'
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={busyId === editingReport.id}
                    className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                      isLight ? 'bg-black text-white' : 'bg-white text-black'
                    }`}
                  >
                    Save Moderator Override
                  </button>
                </form>
              )}

              {overview.reports.length === 0 ? (
                <p className={`text-sm ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                  No community reports submitted yet.
                </p>
              ) : (
                overview.reports.map((report) => (
                  <div
                    key={report.id}
                    className={`rounded-xl border p-4 space-y-2 ${
                      isLight ? 'border-black/10 bg-white' : 'border-white/10 bg-[#0E121B]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold">
                        {report.title} ({report.releaseYear || 'TBA'}) · {report.provider.toUpperCase()} · {report.status}
                      </span>
                      <span className="font-mono text-[11px] uppercase">
                        {report.moderationStatus}
                      </span>
                    </div>
                    <p className={`text-xs ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                      By {report.userDisplayName} ({report.userEmail}) · {report.observedResolution}
                      {report.serverName ? ` · ${report.serverName}` : ''}
                    </p>
                    {report.notes && <p className="text-xs opacity-90">{report.notes}</p>}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingReport(report);
                          setOverrideStatus(report.status);
                          setOverrideResolution(report.observedResolution);
                          setOverrideNotes(report.notes);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          isLight ? 'border-black/15 hover:bg-black/5' : 'border-white/15 hover:bg-white/10'
                        }`}
                      >
                        Override / Correct
                      </button>

                      {report.moderationStatus !== 'removed' ? (
                        <button
                          type="button"
                          disabled={busyId === report.id}
                          onClick={() => void handleModerateReport(report.id, 'remove')}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-500/40 text-rose-400 text-xs font-semibold inline-flex items-center gap-1 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === report.id}
                          onClick={() => void handleModerateReport(report.id, 'restore')}
                          className="px-2.5 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-400 text-xs font-semibold inline-flex items-center gap-1 hover:bg-emerald-500/10 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busyId === report.userId}
                        onClick={() => void handleSuspendAuthor(report)}
                        className="px-2.5 py-1.5 rounded-lg border border-amber-500/40 text-amber-400 text-xs font-semibold inline-flex items-center gap-1 hover:bg-amber-500/10 cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Suspend Reporter</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : tab === 'suspensions' ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold block">
                  Default Suspension Reason (used when clicking &ldquo;Suspend Reporter&rdquo;)
                </label>
                <input
                  type="text"
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Repeated inaccurate or spam 4K submissions"
                  className={`w-full px-3 py-2 rounded-lg border text-xs ${
                    isLight ? 'bg-white border-black/15' : 'bg-[#090B11] border-white/15'
                  }`}
                />
              </div>

              {activeSuspensions.length === 0 ? (
                <p className={`text-sm ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                  No active reporting suspensions.
                </p>
              ) : (
                activeSuspensions.map((s) => (
                  <div
                    key={s.userId}
                    className={`rounded-xl border p-4 flex items-center justify-between gap-3 ${
                      isLight ? 'border-black/10 bg-neutral-50' : 'border-white/10 bg-[#0E121B]'
                    }`}
                  >
                    <div className="space-y-0.5 text-xs">
                      <p className="font-bold">{s.userEmail}</p>
                      <p className={isLight ? 'text-neutral-600' : 'text-slate-400'}>
                        {s.reason} · Suspended by {s.suspendedByEmail}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === s.userId}
                      onClick={() => void handleUnsuspend(s.userId)}
                      className="px-3 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-400 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Restore Access</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Moderation Audit Logs
                </h3>
                {overview.moderationLogs.length === 0 ? (
                  <p className="text-xs opacity-70">No moderation actions recorded yet.</p>
                ) : (
                  overview.moderationLogs.map((log) => (
                    <div
                      key={log.id}
                      className={`rounded-lg border p-3 text-xs space-y-1 ${
                        isLight ? 'border-black/10 bg-neutral-50' : 'border-white/10 bg-[#0E121B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{log.action}</span>
                        <span className="tabular-nums opacity-70">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="opacity-85">{log.details}</p>
                      <p className="text-[11px] opacity-65">Admin: {log.adminEmail}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider opacity-75 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  <span>Recent Community Report History</span>
                </h3>
                {overview.history.slice(0, 25).map((h) => (
                  <div
                    key={h.id}
                    className={`rounded-lg border p-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                      isLight ? 'border-black/10' : 'border-white/10'
                    }`}
                  >
                    <span>
                      {h.action} · TMDB #{h.tmdbId} ({h.provider}) · {h.previousStatus || 'None'} → {h.newStatus}
                    </span>
                    <span className="tabular-nums opacity-65">
                      {h.actorEmail} · {new Date(h.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
