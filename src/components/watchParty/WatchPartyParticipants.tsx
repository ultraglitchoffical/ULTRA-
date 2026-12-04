// ULTRA+ Watch Party Participants Panel, Host Moderation & Viewer Reporting Controls

import React, { useState } from 'react';
import { Shield, MicOff, Mic, UserX, Check, X, Crown, Flag } from 'lucide-react';
import { WatchPartyParticipant } from '../../types/watchParty';
import { watchPartyService } from '../../services/watchPartyService';
import { useToast } from '../../context/ToastContext';

interface WatchPartyParticipantsProps {
  partyId: string;
  currentUserId: string;
  isHost: boolean;
  participants: WatchPartyParticipant[];
  waitingRoom?: WatchPartyParticipant[];
}

export const WatchPartyParticipants: React.FC<WatchPartyParticipantsProps> = ({
  partyId,
  currentUserId,
  isHost,
  participants,
  waitingRoom = []
}) => {
  const { showToast } = useToast();
  const [reportingTarget, setReportingTarget] = useState<WatchPartyParticipant | null>(null);
  const [reportReason, setReportReason] = useState('Harassment or disruptive behavior');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  const handleKick = async (p: WatchPartyParticipant) => {
    if (!isHost) return;
    const ok = await watchPartyService.kickParticipant(partyId, p.id);
    if (ok) showToast(`Removed ${p.name} from room.`, 'info');
  };

  const handleToggleMicLimit = async (p: WatchPartyParticipant) => {
    if (!isHost) return;
    const nextAllowed = !(p.micAllowedByHost !== false);
    const ok = await watchPartyService.muteParticipant(partyId, p.id, nextAllowed);
    if (ok) {
      showToast(nextAllowed ? `Restored microphone for ${p.name}.` : `Muted microphone for ${p.name}.`, 'info');
    }
  };

  const handleTransferHost = async (p: WatchPartyParticipant) => {
    if (!isHost) return;
    const ok = await watchPartyService.transferHost(partyId, p.id);
    if (ok) showToast(`Transferred host role to ${p.name}.`, 'success');
  };

  const handleAdmit = async (participantId: string) => {
    if (!isHost) return;
    await watchPartyService.admitParticipant(partyId, participantId);
  };

  const handleReject = async (participantId: string) => {
    if (!isHost) return;
    await watchPartyService.rejectParticipant(partyId, participantId);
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
      showToast(`Reported ${reportingTarget.name}. Thank you for keeping ULTRA+ safe.`, 'success');
      setReportingTarget(null);
    } catch (err: any) {
      showToast(err?.message || 'Unable to submit report.', 'error');
    } finally {
      setReportSubmitting(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#080A0F] p-3.5 space-y-3">
      {isHost && waitingRoom.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2.5 shrink-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300 uppercase tracking-wider">
            <Shield className="w-3.5 h-3.5" />
            <span>Waiting Room ({waitingRoom.length})</span>
          </div>

          <div className="space-y-2 max-h-40 overflow-y-auto">
            {waitingRoom.map((p) => (
              <div key={p.id} className="p-2 rounded-lg bg-[#0C0F16] border border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{p.name || 'Viewer'}</p>
                  <p className="text-[10px] text-slate-400">{p.isGuest ? 'Guest' : 'ULTRA+ Member'}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAdmit(p.id)}
                    className="px-2.5 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                    <span>Admit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReject(p.id)}
                    className="p-1.5 rounded-md bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
                    title="Decline"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {reportingTarget && (
        <form onSubmit={handleSubmitReport} className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-rose-200 truncate">Report {reportingTarget.name || 'Viewer'}</p>
            <button
              type="button"
              onClick={() => setReportingTarget(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <select
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            className="w-full py-1.5 px-2.5 rounded-lg bg-black/70 border border-white/15 text-xs text-white"
          >
            <option value="Harassment or disruptive behavior">Harassment or disruptive behavior</option>
            <option value="Spam or unwanted links">Spam or unwanted links</option>
            <option value="Inappropriate audio or video">Inappropriate audio or video</option>
            <option value="Other violation">Other violation</option>
          </select>
          <button
            type="submit"
            disabled={reportSubmitting}
            className="w-full py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {reportSubmitting ? 'Sending Report...' : 'Submit Report'}
          </button>
        </form>
      )}

      <div className="flex items-center justify-between border-b border-white/10 pb-2 shrink-0">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 tabular-nums">
          Viewers ({participants.length})
        </h4>
        {isHost && (
          <span className="text-[11px] font-mono text-amber-300">Host Moderation Enabled</span>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto space-y-2 custom-scrollbar">
        {participants.map((p) => {
          const safeName = p.name || 'Viewer';
          const isSelf = p.id === currentUserId;
          const micAllowed = p.micAllowedByHost !== false;
          return (
            <div
              key={p.id}
              className="p-2.5 rounded-xl bg-[#0C0F16] border border-white/10 flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative shrink-0">
                  <div className="w-8 h-8 rounded-full bg-white/10 border border-white/20 overflow-hidden flex items-center justify-center font-semibold text-xs text-white">
                    {p.avatar ? (
                      <img
                        src={p.avatar}
                        alt={safeName}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      safeName.charAt(0).toUpperCase()
                    )}
                  </div>
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#0C0F16] ${
                      p.status === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-white truncate max-w-[120px]">{safeName}</span>
                    {isSelf && <span className="text-[10px] text-slate-400">(You)</span>}
                    {p.isHost && (
                      <span className="text-[10px] font-mono font-semibold text-amber-300 bg-amber-500/15 px-1.5 py-0.5 rounded">
                        Host
                      </span>
                    )}
                    {!p.isHost && p.isGuest && (
                      <span className="text-[10px] font-mono text-slate-400">Guest</span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                    {p.status === 'reconnecting' ? 'Reconnecting...' : 'Connected'}
                    {p.maxAgeBand ? ` · Limit ${p.maxAgeBand}` : ''}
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
                        className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                          micAllowed
                            ? 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white'
                            : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                        }`}
                        title={micAllowed ? 'Mute participant mic' : 'Allow participant mic'}
                      >
                        {micAllowed ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTransferHost(p)}
                        className="p-1.5 rounded-md bg-white/[0.04] border border-white/10 text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                        title="Transfer host control"
                      >
                        <Crown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleKick(p)}
                        className="p-1.5 rounded-md bg-rose-500/10 border border-rose-500/20 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                        title="Remove from room"
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setReportingTarget(p)}
                    className="p-1.5 rounded-md bg-white/[0.04] border border-white/10 text-slate-400 hover:text-rose-300 hover:border-rose-500/30 cursor-pointer"
                    title="Report participant"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
