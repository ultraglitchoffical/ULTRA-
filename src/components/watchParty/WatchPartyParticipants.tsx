// ULTRA+ Watch Party Participants Panel & Host Moderation Controls

import React from 'react';
import { Shield, MicOff, Mic, UserX, Check, X, Crown } from 'lucide-react';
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

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#080A0F] p-4 space-y-4">
      {isHost && waitingRoom.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300 uppercase tracking-wider">
            <Shield className="w-3.5 h-3.5" />
            <span>Waiting Room ({waitingRoom.length})</span>
          </div>

          <div className="space-y-2 max-h-44 overflow-y-auto">
            {waitingRoom.map((p) => (
              <div key={p.id} className="p-2 rounded-lg bg-[#0C0F16] border border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{p.name}</p>
                  <p className="text-[10px] text-slate-400">{p.isGuest ? 'Guest' : 'ULTRA+ Member'}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAdmit(p.id)}
                    className="px-2.5 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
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

      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 tabular-nums">
          Viewers ({participants.length})
        </h4>
        {isHost && (
          <span className="text-[11px] font-mono text-amber-300">Host Moderation Enabled</span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto space-y-2 custom-scrollbar">
        {participants.map((p) => {
          const isSelf = p.id === currentUserId;
          const micAllowed = p.micAllowedByHost !== false;
          return (
            <div
              key={p.id}
              className="p-3 rounded-xl bg-[#0C0F16] border border-white/10 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative shrink-0">
                  <div className="w-8 h-8 rounded-full bg-white/10 border border-white/20 overflow-hidden flex items-center justify-center font-semibold text-xs text-white">
                    {p.avatar ? (
                      <img src={p.avatar} alt={p.name} className="w-full h-full object-cover" />
                    ) : (
                      p.name.charAt(0).toUpperCase()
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
                    <span className="text-xs font-semibold text-white truncate max-w-[120px]">{p.name}</span>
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
                    {p.maxAgeBand ? ` • Limit ${p.maxAgeBand}` : ''}
                  </p>
                </div>
              </div>

              {isHost && !isSelf && !p.isHost && (
                <div className="flex items-center gap-1 shrink-0">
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
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
