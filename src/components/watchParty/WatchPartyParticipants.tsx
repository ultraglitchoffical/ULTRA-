// ULTRA+ Watch Party Participants Roster (1,000-Viewer Ready with Search, Pagination & Confirmations)

import React, { useState, useMemo } from 'react';
import {
  Shield,
  MicOff,
  Mic,
  UserX,
  Check,
  X,
  Crown,
  Flag,
  Search,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { WatchPartyParticipant } from '../../types/watchParty';
import { watchPartyService } from '../../services/watchPartyService';
import { useToast } from '../../context/ToastContext';
import { WatchPartyAvatar } from '../ui/WatchPartyAvatar';

interface WatchPartyParticipantsProps {
  partyId: string;
  currentUserId: string;
  isHost: boolean;
  participants: WatchPartyParticipant[];
  waitingRoom?: WatchPartyParticipant[];
  maxParticipants?: number;
}

const ROSTER_PAGE_SIZE = 50;

export const WatchPartyParticipants: React.FC<WatchPartyParticipantsProps> = ({
  partyId,
  currentUserId,
  isHost,
  participants,
  waitingRoom = [],
  maxParticipants = 12
}) => {
  const { showToast } = useToast();
  const [reportingTarget, setReportingTarget] = useState<WatchPartyParticipant | null>(null);
  const [reportReason, setReportReason] = useState('Harassment or disruptive behavior');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    type: 'kick' | 'transfer';
    target: WatchPartyParticipant;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q ? participants.filter((p) => (p.name || '').toLowerCase().includes(q)) : participants;
    return [...list].sort((a, b) => {
      if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
      if (Boolean(a.isCoHost) !== Boolean(b.isCoHost)) return a.isCoHost ? -1 : 1;
      if (a.id === currentUserId) return -1;
      if (b.id === currentUserId) return 1;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [participants, searchQuery, currentUserId]);

  const totalPages = Math.max(1, Math.ceil(filteredParticipants.length / ROSTER_PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleParticipants = filteredParticipants.slice(
    safePage * ROSTER_PAGE_SIZE,
    (safePage + 1) * ROSTER_PAGE_SIZE
  );

  const handleConfirmPendingAction = async () => {
    if (!isHost || !pendingAction || actionBusy) return;
    setActionBusy(true);
    try {
      if (pendingAction.type === 'kick') {
        const ok = await watchPartyService.kickParticipant(partyId, pendingAction.target.id);
        if (ok) {
          showToast(`Removed ${pendingAction.target.name} from the room.`, 'info');
        } else {
          showToast(`Could not remove ${pendingAction.target.name}.`, 'error');
        }
      } else {
        const ok = await watchPartyService.transferHost(partyId, pendingAction.target.id);
        if (ok) {
          showToast(`Transferred host role to ${pendingAction.target.name}.`, 'success');
        } else {
          showToast(`Could not transfer host role to ${pendingAction.target.name}.`, 'error');
        }
      }
      setPendingAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleMicLimit = async (p: WatchPartyParticipant) => {
    if (!isHost) return;
    const nextAllowed = !(p.micAllowedByHost !== false);
    const ok = await watchPartyService.muteParticipant(partyId, p.id, nextAllowed);
    if (ok) {
      showToast(nextAllowed ? `Restored microphone for ${p.name}.` : `Muted microphone for ${p.name}.`, 'info');
    } else {
      showToast(`Could not update microphone permission for ${p.name}.`, 'error');
    }
  };

  const handleAdmit = async (p: WatchPartyParticipant) => {
    if (!isHost) return;
    const ok = await watchPartyService.admitParticipant(partyId, p.id);
    if (ok) {
      showToast(`Admitted ${p.name}.`, 'success');
    } else {
      showToast(`Could not admit ${p.name}.`, 'error');
    }
  };

  const handleReject = async (p: WatchPartyParticipant) => {
    if (!isHost) return;
    const ok = await watchPartyService.rejectParticipant(partyId, p.id);
    if (ok) {
      showToast(`Declined ${p.name}.`, 'info');
    } else {
      showToast(`Could not decline ${p.name}.`, 'error');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingTarget || !reportReason.trim()) return;
    setReportSubmitting(true);
    try {
      await watchPartyService.submitReport(partyId, {
        reportedParticipantId: reportingTarget.id,
        reason: reportReason.trim(),
        category: 'participant'
      });
      showToast(`Report submitted for ${reportingTarget.name}.`, 'success');
      setReportingTarget(null);
    } catch (err: any) {
      showToast(err?.message || 'Unable to submit report.', 'error');
    } finally {
      setReportSubmitting(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#080A0F] p-3.5 sm:p-4 space-y-3">
      {/* Waiting Room */}
      {isHost && waitingRoom.length > 0 && (
        <div
          data-tv-zone="wp-participants-waiting"
          className="p-3 rounded-xl bg-amber-500/[0.08] border border-amber-500/25 space-y-2.5 shrink-0"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
            <Shield className="w-3.5 h-3.5" />
            <span>Waiting Room · {waitingRoom.length}</span>
          </div>

          <div className="space-y-2 max-h-40 overflow-y-auto">
            {waitingRoom.map((p) => (
              <div
                key={p.id}
                className="p-2.5 rounded-lg bg-[#0B0D12] border border-white/[0.08] flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <WatchPartyAvatar name={p.name || 'Viewer'} avatar={p.avatar} seed={p.id} size="xs" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">{p.name || 'Viewer'}</p>
                    <p className="text-[11px] text-slate-500">{p.isGuest ? 'Guest' : 'ULTRA+ Member'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAdmit(p)}
                    className="px-2.5 py-1.5 rounded-lg bg-white text-black hover:bg-neutral-200 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Admit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReject(p)}
                    className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 cursor-pointer"
                    title="Decline"
                    aria-label={`Decline ${p.name}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Confirmation Banner for Kick / Transfer Host */}
      {pendingAction && (
        <div
          data-tv-zone="wp-participants-confirm"
          className="p-3.5 rounded-xl bg-[#11141C] border border-white/[0.16] space-y-2.5 shrink-0"
        >
          <p className="text-xs text-white leading-relaxed">
            {pendingAction.type === 'kick' ? (
              <>
                Remove <strong>{pendingAction.target.name}</strong> from this Watch Party?
              </>
            ) : (
              <>
                Transfer host control to <strong>{pendingAction.target.name}</strong>? You will become a regular viewer.
              </>
            )}
          </p>
          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => setPendingAction(null)}
              className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleConfirmPendingAction}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                pendingAction.type === 'kick'
                  ? 'bg-rose-500 hover:bg-rose-400 text-white'
                  : 'bg-white hover:bg-neutral-200 text-black'
              }`}
            >
              {actionBusy
                ? 'Working...'
                : pendingAction.type === 'kick'
                ? 'Remove Viewer'
                : 'Transfer Host'}
            </button>
          </div>
        </div>
      )}

      {/* Inline Report Form */}
      {reportingTarget && (
        <form
          data-tv-zone="wp-participants-report"
          onSubmit={handleSubmitReport}
          className="p-3.5 rounded-xl bg-rose-500/[0.08] border border-rose-500/25 space-y-2.5 shrink-0"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-rose-200 truncate">Report {reportingTarget.name || 'Viewer'}</p>
            <button
              type="button"
              onClick={() => setReportingTarget(null)}
              aria-label="Close report form"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <select
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            className="w-full py-2 px-3 rounded-lg bg-black/70 border border-white/[0.12] text-xs text-white focus:outline-none"
          >
            <option value="Harassment or disruptive behavior">Harassment or disruptive behavior</option>
            <option value="Spam or unwanted links">Spam or unwanted links</option>
            <option value="Inappropriate audio or video">Inappropriate audio or video</option>
            <option value="Other violation">Other violation</option>
          </select>
          <button
            type="submit"
            disabled={reportSubmitting}
            className="w-full py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {reportSubmitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </form>
      )}

      {/* Roster Header & Search */}
      <div className="space-y-2.5 border-b border-white/[0.08] pb-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-slate-200 tabular-nums">
            Viewers · {participants.length.toLocaleString()} / {Math.max(maxParticipants, participants.length).toLocaleString()}
          </h4>
          {isHost && <span className="text-[11px] text-slate-500">Host controls active</span>}
        </div>
        {participants.length > 6 && (
          <div data-tv-zone="wp-participants-search" className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Find viewer..."
              className="w-full min-h-[36px] pl-9 pr-3 rounded-xl bg-black/60 border border-white/[0.1] text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-white/30"
            />
          </div>
        )}
      </div>

      {/* Roster List */}
      <div data-tv-zone="wp-participants-list" className="flex-1 min-h-0 overflow-y-auto space-y-1 custom-scrollbar">
        {visibleParticipants.map((p) => {
          const safeName = p.name || 'Viewer';
          const isSelf = p.id === currentUserId;
          const micAllowed = p.micAllowedByHost !== false;
          return (
            <div
              key={p.id}
              className="px-2.5 py-2.5 rounded-xl hover:bg-white/[0.04] flex items-center justify-between gap-2.5 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative shrink-0">
                  <WatchPartyAvatar name={safeName} avatar={p.avatar} seed={p.id} size="sm" />
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#080A0F] ${
                      p.status === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-medium text-white truncate max-w-[140px]">{safeName}</span>
                    {isSelf && <span className="text-[11px] text-slate-500">You</span>}
                  </div>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {p.isHost
                      ? 'Host'
                      : p.isCoHost
                      ? 'Moderator'
                      : p.isGuest
                      ? 'Guest'
                      : 'Member'}
                    {' · '}
                    {p.status === 'reconnecting' ? 'Reconnecting' : 'Watching'}
                  </p>
                </div>
              </div>

              {!isSelf && (
                <div className="flex items-center gap-1 shrink-0">
                  {isHost && !p.isHost && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleToggleMicLimit(p)}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                          micAllowed
                            ? 'text-slate-400 hover:text-white hover:bg-white/[0.08]'
                            : 'text-rose-300 bg-rose-500/15'
                        }`}
                        title={micAllowed ? 'Mute mic' : 'Allow mic'}
                        aria-label={micAllowed ? `Mute ${safeName}` : `Allow mic for ${safeName}`}
                      >
                        {micAllowed ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingAction({ type: 'transfer', target: p })}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-white/[0.08] cursor-pointer"
                        title="Transfer host"
                        aria-label={`Transfer host to ${safeName}`}
                      >
                        <Crown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingAction({ type: 'kick', target: p })}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                        title="Remove from room"
                        aria-label={`Remove ${safeName}`}
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setReportingTarget(p)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-white/[0.08] cursor-pointer"
                    title="Report viewer"
                    aria-label={`Report ${safeName}`}
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {totalPages > 1 && (
        <div
          data-tv-zone="wp-participants-pagination"
          className="pt-2.5 border-t border-white/[0.08] flex items-center justify-between text-xs text-slate-400 shrink-0"
        >
          <button
            type="button"
            disabled={safePage <= 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 cursor-pointer"
            aria-label="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="tabular-nums">
            Page {safePage + 1} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 cursor-pointer"
            aria-label="Next page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
