// ULTRA+ Admin Temporary Advertising Campaign & Ad Unit Manager
// Strictly gated to administrators inside AdminDashboardPage.

import React, { useEffect, useState, useMemo } from 'react';
import {
  Calendar,
  Eye,
  EyeOff,
  Megaphone,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Lock,
  Monitor,
  Smartphone,
  Tablet,
  Ban
} from 'lucide-react';
import { api, invalidateClientCache } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import {
  ComplianceResolutionRecord,
  INTENTIONALLY_AD_FREE_ROUTES,
  TEMPORARY_AD_ANNOUNCEMENT,
  TEMPORARY_AD_HOLIDAY_EXCLUSIONS,
  TEMPORARY_AD_PLACEMENTS,
  TEMPORARY_AD_SCHEDULE,
  TEMPORARY_AD_UNITS,
  TemporaryAdEvaluation,
  TemporaryAdUnitId,
  TemporaryAdUnitToggleMap,
  evaluateTemporaryAdCampaign,
  selectAdUnitForWidth,
  toUtcDateString
} from '../../config/temporaryAdCampaign';
import {
  invalidateTemporaryAdCampaignCache,
  openTemporaryAdAnnouncement,
  useTemporaryAdCampaign
} from '../../hooks/useTemporaryAdCampaign';
import { TemporaryAdSlot } from '../ads/TemporaryAdSlot';

const TEST_SCENARIO_DATES = [
  { date: '2026-12-21', label: 'Dec 21 — Test' },
  { date: '2026-12-22', label: 'Dec 22 — Rollout' },
  { date: '2026-12-24', label: 'Dec 24 — Pause' },
  { date: '2026-12-25', label: 'Dec 25 — Pause' },
  { date: '2026-12-26', label: 'Dec 26 — Pause' },
  { date: '2026-12-27', label: 'Dec 27 — Resume' },
  { date: '2026-12-31', label: 'Dec 31 — Pause' },
  { date: '2027-01-01', label: 'Jan 1 — Pause' },
  { date: '2027-01-02', label: 'Jan 2 — Resume' },
  { date: '2027-02-14', label: 'Feb 14 — Pause' },
  { date: '2027-02-15', label: 'Feb 15 — Resume' },
  { date: '2027-03-27', label: 'Mar 27 — End' }
] as const;

const SIMULATED_WIDTHS = [
  { width: 320, label: '320px (Ultra-narrow — hidden)' },
  { width: 375, label: '375px (Mobile — 320×50)' },
  { width: 640, label: '640px (Tablet — 300×250)' },
  { width: 1024, label: '1024px (Wide Desktop — 728×90)' }
] as const;

interface AdminCampaignResponse {
  evaluation: TemporaryAdEvaluation;
  config: {
    enabled: boolean;
    enabledUnits: TemporaryAdUnitToggleMap;
    allowLiveDuringInternalTest?: boolean;
    updatedAt: string;
    updatedBy: string;
    endedPermanentlyAt?: string;
    complianceSuspended?: boolean;
    complianceSuspensionReason?: string | null;
    complianceSuspendedAt?: string | null;
    complianceSuspendedBy?: string | null;
    lastComplianceResolution?: ComplianceResolutionRecord | null;
  };
  providerConfigurationRequired: boolean;
}

function formatUtcTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export const AdminAdsManager: React.FC = () => {
  const { showToast } = useToast();
  const { adminPreviewEnabled, setAdminPreviewEnabled } = useTemporaryAdCampaign();

  const [serverStatus, setServerStatus] = useState<AdminCampaignResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTogglingTestLive, setIsTogglingTestLive] = useState(false);
  const [updatingUnitId, setUpdatingUnitId] = useState<TemporaryAdUnitId | null>(null);
  const [isSuspending, setIsSuspending] = useState(false);
  const [isResuming, setIsResuming] = useState(false);

  // Compliance controls state
  const [suspensionReason, setSuspensionReason] = useState('');
  const [writtenPermissionConfirmed, setWrittenPermissionConfirmed] = useState(false);
  const [confirmationNote, setConfirmationNote] = useState('');
  const [enableImmediately, setEnableImmediately] = useState(false);

  // Static preview selector
  const [previewUnitId, setPreviewUnitId] = useState<TemporaryAdUnitId>('leaderboard_728x90');

  // Schedule & width simulator state
  const [simulatedDate, setSimulatedDate] = useState<string>(() => toUtcDateString(new Date()));
  const [simulatedWidth, setSimulatedWidth] = useState<number>(1024);
  const [simulateComplianceHold, setSimulateComplianceHold] = useState(false);

  const loadCampaignStatus = async () => {
    setIsLoading(true);
    try {
      invalidateClientCache('/api/admin/ads/campaign');
      const data = await api.getAdminAdCampaign();
      setServerStatus(data);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load temporary advertising campaign status', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadCampaignStatus();
  }, []);

  const handleToggleCampaign = async () => {
    if (!serverStatus || serverStatus.evaluation.isEnded || serverStatus.evaluation.complianceSuspended) {
      return;
    }
    const nextEnabled = !serverStatus.config.enabled;
    setIsSaving(true);
    try {
      const updated = await api.updateAdminAdCampaign(nextEnabled);
      setServerStatus(updated);
      invalidateClientCache('/api/admin/ads/campaign');
      invalidateTemporaryAdCampaignCache();
      showToast(
        nextEnabled
          ? 'Temporary advertising campaign enabled (subject to schedule & holiday rules).'
          : 'Temporary advertising campaign paused.',
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to update campaign state', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleUnit = async (unitId: TemporaryAdUnitId, nextEnabled: boolean) => {
    setUpdatingUnitId(unitId);
    try {
      const updated = await api.updateAdminAdUnit(unitId, nextEnabled);
      setServerStatus(updated);
      invalidateClientCache('/api/admin/ads/campaign');
      invalidateTemporaryAdCampaignCache();
      showToast(`Ad unit ${unitId} ${nextEnabled ? 'enabled' : 'disabled'}.`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to update ad unit setting', 'error');
    } finally {
      setUpdatingUnitId(null);
    }
  };

  const handleToggleInternalTestLive = async () => {
    if (!serverStatus || serverStatus.evaluation.complianceSuspended || serverStatus.evaluation.isEnded) {
      return;
    }
    const nextAllow = !serverStatus.evaluation.allowLiveDuringInternalTest;
    setIsTogglingTestLive(true);
    try {
      const updated = await api.setAdminAdInternalTestLive(nextAllow);
      setServerStatus(updated);
      invalidateClientCache('/api/admin/ads/campaign');
      invalidateTemporaryAdCampaignCache();
      showToast(
        nextAllow
          ? 'Live test serving enabled for December 21 (UTC). Toggle off anytime before tomorrow.'
          : 'Live test serving disabled for December 21 (back to static preview mode).',
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to update December 21 live test setting', 'error');
    } finally {
      setIsTogglingTestLive(false);
    }
  };

  const handleEmergencySuspend = async () => {
    const trimmed = suspensionReason.trim();
    if (trimmed.length < 5) {
      showToast('Enter a suspension reason (at least 5 characters) for the compliance record.', 'error');
      return;
    }
    setIsSuspending(true);
    try {
      const updated = await api.suspendAdminAdCampaignCompliance(trimmed);
      setServerStatus(updated);
      setSuspensionReason('');
      setWrittenPermissionConfirmed(false);
      setConfirmationNote('');
      setEnableImmediately(false);
      setAdminPreviewEnabled(false);
      invalidateClientCache('/api/admin/ads/campaign');
      invalidateTemporaryAdCampaignCache();
      showToast('Emergency compliance shutdown activated. All 3 ad units are disabled immediately.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to activate emergency compliance suspension', 'error');
    } finally {
      setIsSuspending(false);
    }
  };

  const handleAuthorizeResume = async () => {
    const trimmedNote = confirmationNote.trim();
    if (!writtenPermissionConfirmed || trimmedNote.length < 10) {
      showToast(
        'Confirm review resolution and provide a resolution note (at least 10 characters) before lifting the compliance hold.',
        'error'
      );
      return;
    }
    setIsResuming(true);
    try {
      const updated = await api.resumeAdminAdCampaignCompliance({
        writtenPermissionConfirmed,
        confirmationNote: trimmedNote,
        enableImmediately
      });
      setServerStatus(updated);
      setWrittenPermissionConfirmed(false);
      setConfirmationNote('');
      setEnableImmediately(false);
      invalidateClientCache('/api/admin/ads/campaign');
      invalidateTemporaryAdCampaignCache();
      showToast(
        enableImmediately
          ? 'Compliance hold lifted and campaign enabled (subject to schedule & holiday rules).'
          : 'Compliance hold lifted. Campaign remains paused until manually enabled.',
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to authorize lifting the compliance hold', 'error');
    } finally {
      setIsResuming(false);
    }
  };

  const liveEval = serverStatus?.evaluation;
  const isComplianceSuspended = Boolean(liveEval?.complianceSuspended);
  const isEnded = Boolean(liveEval?.isEnded);
  const enabledUnits: TemporaryAdUnitToggleMap = serverStatus?.evaluation.enabledUnits || {
    rect_300x250: true,
    mobile_320x50: true,
    leaderboard_728x90: true
  };

  const simulatedEvaluation = useMemo(() => {
    const complianceActive = simulateComplianceHold || Boolean(serverStatus?.evaluation.complianceSuspended);
    return evaluateTemporaryAdCampaign(
      `${simulatedDate}T12:00:00.000Z`,
      {
        enabled: simulateComplianceHold ? false : serverStatus ? serverStatus.config.enabled : true,
        enabledUnits,
        allowLiveDuringInternalTest: Boolean(serverStatus?.evaluation.allowLiveDuringInternalTest),
        providerConfigured: true,
        providerName: 'bancadeltempoidea.org',
        complianceSuspended: complianceActive,
        complianceSuspensionReason: complianceActive
          ? serverStatus?.evaluation.complianceSuspensionReason || 'Simulated compliance review hold'
          : null
      },
      { isAdmin: true, adminPreviewEnabled: adminPreviewEnabled && !complianceActive }
    );
  }, [simulatedDate, serverStatus, adminPreviewEnabled, simulateComplianceHold, enabledUnits]);

  const simulatedSelectedUnit = useMemo(
    () => selectAdUnitForWidth(simulatedWidth, 'home_between_rails', enabledUnits),
    [simulatedWidth, enabledUnits]
  );

  const phaseBadge = (phase?: string) => {
    switch (phase) {
      case 'compliance_suspended':
        return {
          label: 'Compliance Hold (Live Ads OFF)',
          cls: 'bg-rose-500/20 text-rose-200 border-rose-500/40'
        };
      case 'active':
        return { label: 'Active (Public Window)', cls: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30' };
      case 'internal_test':
        return { label: 'Internal Test Mode', cls: 'bg-amber-500/15 text-amber-200 border-amber-500/30' };
      case 'holiday_paused':
        return { label: 'Ad-Free Holiday Pause', cls: 'bg-sky-500/15 text-sky-200 border-sky-500/30' };
      case 'disabled_by_admin':
        return { label: 'Paused by Admin', cls: 'bg-slate-700/60 text-slate-200 border-slate-600' };
      case 'ended':
        return { label: 'Ended Automatically', cls: 'bg-rose-500/15 text-rose-200 border-rose-500/30' };
      default:
        return { label: 'Pre-Launch', cls: 'bg-slate-700/50 text-slate-200 border-slate-600' };
    }
  };

  const badge = phaseBadge(liveEval?.phase);

  return (
    <div className="space-y-6">
      {/* Header Controls Card */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-white">Temporary Advertising Campaign</h2>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.cls}`}>
                {isLoading ? 'Loading...' : badge.label}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300">
              Three isolated iframe ad units (300×250, 320×50, 728×90) behind centralized UTC scheduling and
              non-commercial compliance safeguards. Live ads start disabled until explicitly authorized.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadCampaignStatus}
              disabled={isLoading}
              className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              disabled={isComplianceSuspended || isEnded}
              onClick={() => setAdminPreviewEnabled(!adminPreviewEnabled)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
                adminPreviewEnabled && !isComplianceSuspended && !isEnded
                  ? 'bg-amber-500/20 border-amber-400/40 text-amber-200 hover:bg-amber-500/30'
                  : 'bg-slate-950 border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
            >
              {adminPreviewEnabled && !isComplianceSuspended && !isEnded ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
              <span>
                {adminPreviewEnabled && !isComplianceSuspended && !isEnded
                  ? 'Preview Overlay: ON'
                  : 'Preview Placements'}
              </span>
            </button>

            <button
              type="button"
              disabled={isLoading || isSaving || isEnded || isComplianceSuspended}
              onClick={handleToggleCampaign}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
                isComplianceSuspended
                  ? 'bg-slate-800 border border-slate-700 text-slate-400'
                  : serverStatus?.config.enabled
                    ? 'bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200'
                    : 'bg-white text-black hover:bg-neutral-200 border border-white'
              }`}
            >
              {isComplianceSuspended ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Locked (Compliance Hold)</span>
                </>
              ) : serverStatus?.config.enabled ? (
                <>
                  <PauseCircle className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Updating...' : 'Disable Campaign'}</span>
                </>
              ) : (
                <>
                  <PlayCircle className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Updating...' : 'Enable Campaign'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Temporary Dec 21 Live Test Override */}
        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <p className="font-bold text-white">
              Serve Live Ads During Dec 21 Test Window
            </p>
            <p className="text-slate-400">
              Temporarily serves the three sandboxed ad units on December 21 (UTC) ahead of the scheduled December 22 public rollout. Automatically superseded on December 22; still requires lifting the compliance hold and keeping the campaign enabled.
            </p>
          </div>
          <button
            type="button"
            disabled={isLoading || isTogglingTestLive || isComplianceSuspended || isEnded}
            onClick={handleToggleInternalTestLive}
            className={`px-4 py-2 rounded-xl text-xs font-bold border shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${
              liveEval?.allowLiveDuringInternalTest && !isComplianceSuspended
                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/40 text-emerald-200'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
          >
            {isTogglingTestLive
              ? 'Updating...'
              : liveEval?.allowLiveDuringInternalTest && !isComplianceSuspended
                ? 'Live Dec 21 Test: ON'
                : 'Enable Live Dec 21 Test'}
          </button>
        </div>

        {/* Schedule KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
            <span className="text-slate-400 font-semibold">Internal Test Date</span>
            <p className="text-base font-bold text-white font-mono">{TEMPORARY_AD_SCHEDULE.internalTestDate}</p>
            <span className="text-[11px] text-slate-400">UTC · Static layout testing</span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
            <span className="text-slate-400 font-semibold">Public Rollout</span>
            <p className="text-base font-bold text-white font-mono">{TEMPORARY_AD_SCHEDULE.publicStartDate}</p>
            <span className="text-[11px] text-slate-400">UTC · Requires authorization</span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
            <span className="text-slate-400 font-semibold">Automatic End Date</span>
            <p className="text-base font-bold text-white font-mono">{TEMPORARY_AD_SCHEDULE.endDate}</p>
            <span className="text-[11px] text-slate-400">UTC · Hard shutdown</span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
            <span className="text-slate-400 font-semibold">Today (UTC)</span>
            <p className="text-base font-bold text-white font-mono">{liveEval?.currentUtcDate || toUtcDateString()}</p>
            <span className="text-[11px] text-slate-400">
              {isComplianceSuspended
                ? 'Held until authorized'
                : liveEval?.nextEligibleDate
                  ? `Next eligible: ${liveEval.nextEligibleDate}`
                  : isEnded
                    ? 'Campaign ended'
                    : 'Paused'}
            </span>
          </div>
        </div>
      </div>

      {/* TMDB Compliance Safeguard & Emergency Kill Switch */}
      <div
        className={`p-6 rounded-2xl border space-y-5 ${
          isComplianceSuspended ? 'bg-rose-950/35 border-rose-500/50' : 'bg-slate-900/60 border-slate-800'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldAlert className={`w-4 h-4 ${isComplianceSuspended ? 'text-rose-300' : 'text-amber-300'}`} />
              <span>TMDB Compliance Safeguard &amp; Emergency Kill Switch</span>
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
              This integration does not claim TMDB approval. Live third-party ad requests are blocked on the server
              (<code className="font-mono">/api/ads/sandbox/:unitId</code> returns HTTP 204) whenever this hold is
              active, overriding all schedule dates, holiday exclusions, normal toggles, and preview overlays.
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 self-start ${
              isComplianceSuspended
                ? 'bg-rose-500/20 text-rose-200 border-rose-400/40'
                : 'bg-slate-950 text-slate-300 border-slate-700'
            }`}
          >
            {isComplianceSuspended ? 'HOLD ACTIVE' : 'STANDBY'}
          </span>
        </div>

        {isComplianceSuspended ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-500/40 space-y-2 text-xs">
              <p className="font-bold text-rose-200">
                All three ad units are disabled and blocked server-side. No automatic restart will occur.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-rose-100/90">
                <div>
                  <span className="text-rose-300/80 font-semibold">Suspended At:</span>{' '}
                  <span className="font-mono">{formatUtcTimestamp(liveEval?.complianceSuspendedAt)}</span>
                </div>
                <div>
                  <span className="text-rose-300/80 font-semibold">Set By:</span>{' '}
                  <span className="font-mono">{liveEval?.complianceSuspendedBy || '—'}</span>
                </div>
              </div>
              <div className="pt-1 text-rose-100">
                <span className="text-rose-300/80 font-semibold">Reason:</span>{' '}
                <span>{liveEval?.complianceSuspensionReason || 'No reason recorded.'}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
              <div className="space-y-0.5">
                <p className="font-bold text-white">Explicit Manual Authorization Required to Lift Hold</p>
                <p className="text-slate-400">
                  Complete required TMDB licensing and advertising checks before authorizing live script delivery.
                </p>
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer text-slate-200 select-none">
                <input
                  type="checkbox"
                  checked={writtenPermissionConfirmed}
                  onChange={(e) => setWrittenPermissionConfirmed(e.target.checked)}
                  disabled={isResuming || isEnded}
                  className="mt-0.5 accent-emerald-400"
                />
                <span>
                  I confirm licensing/compliance checks are complete and written clarification from TMDB has been
                  obtained where necessary.
                </span>
              </label>

              <div className="space-y-1">
                <label htmlFor="compliance-resolution-note" className="text-slate-300 font-semibold block">
                  Authorization Note (min 10 characters)
                </label>
                <textarea
                  id="compliance-resolution-note"
                  rows={2}
                  value={confirmationNote}
                  onChange={(e) => setConfirmationNote(e.target.value)}
                  disabled={isResuming || isEnded}
                  placeholder="Document review completion, correspondence ID, or authorization decision..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 outline-none focus:border-white disabled:opacity-50"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-slate-300 select-none">
                <input
                  type="checkbox"
                  checked={enableImmediately}
                  onChange={(e) => setEnableImmediately(e.target.checked)}
                  disabled={isResuming || isEnded}
                  className="accent-emerald-400"
                />
                <span>Also enable the campaign immediately (subject to schedule &amp; holiday rules).</span>
              </label>

              <button
                type="button"
                disabled={
                  isResuming || isEnded || !writtenPermissionConfirmed || confirmationNote.trim().length < 10
                }
                onClick={handleAuthorizeResume}
                className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{isResuming ? 'Authorizing...' : 'Authorize & Lift Compliance Hold'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
            <label htmlFor="compliance-suspend-reason" className="text-slate-200 font-semibold block">
              Emergency Shutdown Reason (min 5 characters — recorded in audit log)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="compliance-suspend-reason"
                type="text"
                value={suspensionReason}
                onChange={(e) => setSuspensionReason(e.target.value)}
                disabled={isSuspending}
                placeholder="e.g., TMDB inquiry received / precautionary licensing review"
                className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 outline-none focus:border-rose-400"
              />
              <button
                type="button"
                disabled={isSuspending || suspensionReason.trim().length < 5}
                onClick={handleEmergencySuspend}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-400/50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 transition-colors"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{isSuspending ? 'Suspending...' : 'Emergency Compliance Suspend'}</span>
              </button>
            </div>

            {liveEval?.lastComplianceResolution && (
              <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 text-[11px] text-slate-300 space-y-0.5">
                <p className="font-semibold text-slate-200">Last Compliance Hold Resolution</p>
                <p>
                  Lifted <span className="font-mono">{formatUtcTimestamp(liveEval.lastComplianceResolution.resolvedAt)}</span>{' '}
                  by <span className="font-mono">{liveEval.lastComplianceResolution.resolvedBy}</span>
                </p>
                <p className="text-slate-400">Note: {liveEval.lastComplianceResolution.confirmationNote}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Individual Ad Unit Controls (All 3 Exact Units) */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-white">Configured Advertising Units (3)</h3>
          <p className="text-xs text-slate-400">
            Each unit runs in its own opaque-origin sandboxed iframe (<code className="font-mono">sandbox="allow-scripts"</code>) with a per-request CSP nonce — no same-origin access, top-level navigation, or pop-ups. Providers requiring pop-ups or same-origin may limit creative delivery or click-throughs under strict isolation.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {TEMPORARY_AD_UNITS.map((unit) => {
            const isUnitEnabled = enabledUnits[unit.id] !== false;
            const UnitIcon =
              unit.id === 'leaderboard_728x90'
                ? Monitor
                : unit.id === 'rect_300x250'
                  ? Tablet
                  : Smartphone;

            return (
              <div
                key={unit.id}
                className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-4 text-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <UnitIcon className="w-4 h-4 text-slate-300 shrink-0" />
                      <span className="font-bold text-white truncate">{unit.label}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                        isUnitEnabled
                          ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {isUnitEnabled ? 'ON' : 'OFF'}
                    </span>
                  </div>

                  <p className="text-slate-400 leading-relaxed">{unit.recommendedContext}</p>

                  <div className="space-y-1 pt-1 font-mono text-[10px] text-slate-300 bg-slate-900/70 p-2.5 rounded-lg border border-slate-800/80 break-all">
                    <div>
                      <span className="text-slate-500">key:</span> {unit.key}
                    </div>
                    <div>
                      <span className="text-slate-500">size:</span> {unit.width}×{unit.height} ({unit.format})
                    </div>
                    <div>
                      <span className="text-slate-500">min container:</span> {unit.minContainerWidth}px
                    </div>
                    <div>
                      <span className="text-slate-500">src:</span> {unit.scriptUrl}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={updatingUnitId === unit.id}
                    onClick={() => handleToggleUnit(unit.id, !isUnitEnabled)}
                    className={`flex-1 py-2 rounded-lg text-[11px] font-bold border cursor-pointer disabled:opacity-50 transition-colors ${
                      isUnitEnabled
                        ? 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-400/30 text-rose-200'
                        : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/30 text-emerald-200'
                    }`}
                  >
                    {updatingUnitId === unit.id
                      ? 'Saving...'
                      : isUnitEnabled
                        ? 'Disable Unit'
                        : 'Enable Unit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewUnitId(unit.id)}
                    className={`px-3 py-2 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                      previewUnitId === unit.id
                        ? 'bg-white text-black border-white'
                        : 'bg-slate-900 text-slate-200 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    Preview
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Exact-Dimension Static Preview Pane (zero external scripts loaded) */}
        <div className="pt-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Exact-Dimension Static Preview (no external script executed)
            </span>
            <div className="flex gap-1.5">
              {TEMPORARY_AD_UNITS.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setPreviewUnitId(u.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                    previewUnitId === u.id
                      ? 'bg-white text-black border-white'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {u.shortLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800/80 bg-slate-950/60 p-3">
            <TemporaryAdSlot
              placement="home_between_rails"
              forceAdminPreview
              previewUnitId={previewUnitId}
              className="px-0 sm:px-0 md:px-0 my-0"
            />
          </div>
        </div>
      </div>

      {/* Placement Audit & Ad-Free Pages */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
          <h3 className="text-sm font-bold text-white">Approved Non-Playback Placements ({TEMPORARY_AD_PLACEMENTS.length})</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {TEMPORARY_AD_PLACEMENTS.map((p) => (
              <div key={p.id} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{p.label}</span>
                  <span className="font-mono text-[11px] text-slate-400">{p.route}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">{p.description}</p>
                <p className="text-[11px] text-slate-400 pt-0.5">{p.recommendedSize}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Ban className="w-4 h-4 text-slate-300" />
            <span>Intentionally Ad-Free</span>
          </h3>
          <ul className="space-y-1.5 text-xs text-slate-300">
            {INTENTIONALLY_AD_FREE_ROUTES.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="text-emerald-400 mt-0.5">•</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Holiday Exclusions & Official Announcement */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-300" />
            <span>Special Ad-Free Dates ({TEMPORARY_AD_HOLIDAY_EXCLUSIONS.length})</span>
          </h3>
          <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 overflow-hidden bg-slate-950">
            {TEMPORARY_AD_HOLIDAY_EXCLUSIONS.map((h) => {
              const isToday = liveEval?.currentUtcDate === h.date;
              return (
                <div key={h.date} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-white">{h.date}</span>
                    <span className="text-slate-300">{h.label}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      isToday
                        ? 'bg-sky-500/20 text-sky-200 border-sky-400/30'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {isToday ? 'Active Today' : 'Ads Disabled'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-slate-300" />
              <span>Official Announcement (Notification Center)</span>
            </h3>
            <p className="text-xs font-bold text-white">{TEMPORARY_AD_ANNOUNCEMENT.title}</p>
            <p className="text-xs text-slate-300 leading-relaxed">{TEMPORARY_AD_ANNOUNCEMENT.summary}</p>
            <p className="text-[11px] text-slate-400">
              Single global announcement (<code className="font-mono">{TEMPORARY_AD_ANNOUNCEMENT.id}</code>) covering
              Patreon transparency and precautionary TMDB non-commercial terms.
            </p>
          </div>

          <button
            type="button"
            onClick={openTemporaryAdAnnouncement}
            className="self-start px-4 py-2 rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-bold cursor-pointer transition-colors"
          >
            Preview Full Announcement
          </button>
        </div>
      </div>

      {/* Schedule & Responsive Selection Tester */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-slate-300" />
              <span>Schedule &amp; Responsive Selection Tester (Read-Only)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Simulate UTC date, compliance hold, and container width without modifying live settings.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={simulateComplianceHold}
                onChange={(e) => setSimulateComplianceHold(e.target.checked)}
                className="accent-rose-500"
              />
              <span>Simulate hold</span>
            </label>
            <select
              value={simulatedWidth}
              onChange={(e) => setSimulatedWidth(Number(e.target.value))}
              aria-label="Simulated container width"
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white outline-none focus:border-white"
            >
              {SIMULATED_WIDTHS.map((w) => (
                <option key={w.width} value={w.width}>
                  {w.label}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={simulatedDate}
              onChange={(e) => setSimulatedDate(e.target.value)}
              aria-label="Simulated UTC date"
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-white outline-none focus:border-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TEST_SCENARIO_DATES.map((scenario) => (
            <button
              key={scenario.date}
              type="button"
              onClick={() => setSimulatedDate(scenario.date)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                simulatedDate === scenario.date
                  ? 'bg-white text-black border-white'
                  : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
              }`}
            >
              {scenario.label}
            </button>
          ))}
        </div>

        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-bold text-white">{simulatedEvaluation.currentUtcDate} (UTC)</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${phaseBadge(simulatedEvaluation.phase).cls}`}>
                {phaseBadge(simulatedEvaluation.phase).label}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-900 text-slate-300 border border-slate-700">
                Unit @ {simulatedWidth}px: {simulatedSelectedUnit ? simulatedSelectedUnit.shortLabel : 'None (hidden)'}
              </span>
            </div>
            <p className="text-slate-300">{simulatedEvaluation.reason}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0 font-semibold">
            {simulatedEvaluation.canServeLiveUnits && simulatedSelectedUnit ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
                Live unit eligible
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <XCircle className="w-4 h-4" />
                Ads OFF
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
