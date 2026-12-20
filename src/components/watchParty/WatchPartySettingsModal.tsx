// ULTRA+ Watch Party Room Settings, Host Controls, Durable Invitations & Room Reporting Modal

import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Settings,
  Shield,
  Lock,
  Unlock,
  Mic,
  Video,
  Check,
  Copy,
  Power,
  Link2,
  Trash2,
  Flag,
  Maximize2
} from 'lucide-react';
import {
  WatchPartyData,
  WatchPartyInvitationSummary,
  WatchPartyPrivacy,
  WatchPartyServerId
} from '../../types/watchParty';
import { watchPartyService } from '../../services/watchPartyService';
import { WATCH_PARTY_SUPPORTED_PROVIDERS } from '../../services/playback/watchPartyAdapterFactory';
import { useToast } from '../../context/ToastContext';

interface WatchPartySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  party: WatchPartyData;
  isHost: boolean;
}

export const WatchPartySettingsModal: React.FC<WatchPartySettingsModalProps> = ({
  isOpen,
  onClose,
  party,
  isHost
}) => {
  const { showToast } = useToast();
  const [partyName, setPartyName] = useState(party.partyName);
  const [privacy, setPrivacy] = useState<WatchPartyPrivacy>(party.privacy);
  const [selectedServer, setSelectedServer] = useState<WatchPartyServerId>(party.selectedServer);
  const [globalMicAllowed, setGlobalMicAllowed] = useState(party.settings.permissions.globalMicAllowed);
  const [globalCameraAllowed, setGlobalCameraAllowed] = useState(party.settings.permissions.globalCameraAllowed);
  const [hostApprovalRequired, setHostApprovalRequired] = useState(party.settings.permissions.hostApprovalRequired);
  const [followersCanControlPlayback, setFollowersCanControlPlayback] = useState(
    Boolean(party.settings.permissions.followersCanControlPlayback)
  );
  const [chatAvailable, setChatAvailable] = useState(party.settings.chatAvailable !== false);
  const [autoFullscreenOnJoin, setAutoFullscreenOnJoin] = useState(Boolean(party.settings.autoFullscreenOnJoin));
  const [isLocked, setIsLocked] = useState(party.status === 'LOCKED');
  const [isSaving, setIsSaving] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Personal Invitations Management (Host)
  const [invitations, setInvitations] = useState<WatchPartyInvitationSummary[]>([]);
  const [isCreatingInvite, setIsCreatingInvite] = useState(false);
  const [latestInviteLink, setLatestInviteLink] = useState<string | null>(null);

  // Room Reporting (Participants)
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] = useState('Inappropriate content or spam');
  const [reportDetails, setReportDetails] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  const loadInvitations = useCallback(async () => {
    if (!isHost) return;
    try {
      const list = await watchPartyService.listInvitations(party.id);
      setInvitations(list);
    } catch {
      // Ignore quietly if invitations unavailable
    }
  }, [isHost, party.id]);

  useEffect(() => {
    if (isOpen) {
      setPartyName(party.partyName);
      setPrivacy(party.privacy);
      setSelectedServer(party.selectedServer);
      setGlobalMicAllowed(party.settings.permissions.globalMicAllowed);
      setGlobalCameraAllowed(party.settings.permissions.globalCameraAllowed);
      setHostApprovalRequired(party.settings.permissions.hostApprovalRequired);
      setFollowersCanControlPlayback(Boolean(party.settings.permissions.followersCanControlPlayback));
      setChatAvailable(party.settings.chatAvailable !== false);
      setAutoFullscreenOnJoin(Boolean(party.settings.autoFullscreenOnJoin));
      setIsLocked(party.status === 'LOCKED');
      setLatestInviteLink(null);
      setShowReportForm(false);
      loadInvitations();
    }
  }, [isOpen, party, loadInvitations]);

  const roomCode = party.roomCode || party.customCode || party.id;
  const inviteUrl = `${window.location.origin}/#/watch-party/${roomCode}`;

  const handleCopyInvite = () => {
    navigator.clipboard.writeText(inviteUrl).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleGeneratePersonalInvite = async (maxUses = 1) => {
    if (!isHost) return;
    setIsCreatingInvite(true);
    try {
      const { inviteToken } = await watchPartyService.createInvitation(party.id, {
        maxUses,
        expiresInHours: 24,
        role: 'participant'
      });
      const fullLink = `${window.location.origin}/#/watch-party/${roomCode}?invite=${encodeURIComponent(inviteToken)}`;
      setLatestInviteLink(fullLink);
      navigator.clipboard.writeText(fullLink).catch(() => {});
      showToast('Personal invite link created & copied.', 'success');
      await loadInvitations();
    } catch (err: any) {
      showToast(err?.message || 'Unable to generate invitation link.', 'error');
    } finally {
      setIsCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (invitationId: string) => {
    if (!isHost) return;
    try {
      await watchPartyService.revokeInvitation(party.id, invitationId);
      showToast('Invitation revoked.', 'info');
      await loadInvitations();
    } catch (err: any) {
      showToast(err?.message || 'Unable to revoke invitation.', 'error');
    }
  };

  const handleSubmitRoomReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportReason.trim()) return;
    setIsSubmittingReport(true);
    try {
      await watchPartyService.submitReport(party.id, {
        reason: reportReason.trim(),
        category: 'room',
        details: reportDetails.trim() || undefined
      });
      showToast('Watch Party report submitted for moderation review.', 'success');
      setShowReportForm(false);
      setReportDetails('');
    } catch (err: any) {
      showToast(err?.message || 'Unable to submit report.', 'error');
    } finally {
      setIsSubmittingReport(false);
    }
  };

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHost) return;

    setIsSaving(true);
    try {
      const res = await watchPartyService.updateSettings(party.id, {
        partyName: partyName.trim(),
        privacy,
        selectedServer,
        globalMicAllowed,
        globalCameraAllowed,
        hostApprovalRequired,
        followersCanControlPlayback,
        chatAvailable,
        autoFullscreenOnJoin,
        locked: isLocked
      });

      if (!res.ok) {
        showToast(res.error || 'Failed to update room settings.', 'error');
        return;
      }
      showToast('Room settings saved.', 'success');
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleEndParty = async () => {
    if (!isHost) return;
    setIsSaving(true);
    try {
      const ok = await watchPartyService.endRoom(party.id);
      if (ok) {
        showToast('Watch Party ended for all participants.', 'info');
        onClose();
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Room Settings"
      data-tv-modal="true"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-lg"
    >
      <div className="w-full max-w-lg bg-[#0C0F16] border border-white/15 rounded-2xl p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-white">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Room Settings</h3>
              <p className="text-xs text-slate-400">Host controls, invitations, and privacy</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-tv-modal-close="true"
            aria-label="Close room settings"
            className="p-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 rounded-xl bg-black/50 border border-white/10 space-y-3">
          <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Room Invite Code</span>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xl font-bold font-mono tracking-widest text-white select-all">
              {roomCode}
            </span>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="px-3 py-2 rounded-lg bg-white text-black hover:bg-slate-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? 'Copied Link' : 'Copy Invite'}</span>
            </button>
          </div>

          {isHost && (
            <div className="pt-2 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">Single-use / trackable invitation pass (24h)</span>
                <button
                  type="button"
                  disabled={isCreatingInvite}
                  onClick={() => handleGeneratePersonalInvite(1)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Link2 className="w-3 h-3" />
                  <span>{isCreatingInvite ? 'Generating...' : 'New Invite Pass'}</span>
                </button>
              </div>

              {latestInviteLink && (
                <p className="text-[10px] font-mono text-emerald-300 break-all bg-emerald-500/10 border border-emerald-500/20 p-2 rounded-lg">
                  {latestInviteLink}
                </p>
              )}

              {invitations.length > 0 && (
                <div className="space-y-1.5 max-h-28 overflow-y-auto pt-1">
                  {invitations.slice(0, 5).map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.03] border border-white/5 text-[11px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-slate-300">{inv.tokenPrefix}...</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase ${
                            inv.status === 'active'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-white/10 text-slate-400'
                          }`}
                        >
                          {inv.status} ({inv.usesCount}/{inv.maxUses || '∞'})
                        </span>
                      </div>
                      {inv.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => handleRevokeInvite(inv.id)}
                          className="p-1 text-rose-300 hover:text-rose-200 cursor-pointer"
                          title="Revoke invite"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Room Name</label>
            <input
              type="text"
              disabled={!isHost}
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              className="w-full py-2.5 px-3 rounded-lg bg-black/60 border border-white/10 text-xs text-white disabled:opacity-50 focus:outline-none focus:border-white/30"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300">Visibility</label>
            <div className="grid grid-cols-2 gap-2.5">
              {(['private', 'public'] as WatchPartyPrivacy[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={!isHost}
                  onClick={() => setPrivacy(mode)}
                  className={`p-2.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    privacy === mode
                      ? 'bg-white text-black border-white'
                      : 'bg-black/40 border-white/10 text-slate-300'
                  }`}
                >
                  {mode === 'public' ? 'Public Directory' : 'Private (Code Only)'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300">Synchronized Playback Provider</label>
            <div className="grid grid-cols-2 gap-2.5">
              {WATCH_PARTY_SUPPORTED_PROVIDERS.filter((p) => p.supported).map((prov) => (
                <button
                  type="button"
                  key={prov.id}
                  disabled={!isHost}
                  onClick={() => setSelectedServer(prov.id as WatchPartyServerId)}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    selectedServer === prov.id
                      ? 'bg-white text-black font-semibold border-white'
                      : 'bg-black/40 border-white/10 text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{prov.name}</span>
                    {selectedServer === prov.id && <Check className="w-3.5 h-3.5" />}
                  </div>
                  <p className="text-[10px] opacity-75 mt-1">{prov.badge}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <ToggleRow
              icon={<Mic className="w-3.5 h-3.5 text-emerald-400" />}
              title="Participant Microphones"
              desc="Allow viewers to enable microphone audio"
              checked={globalMicAllowed}
              disabled={!isHost}
              onChange={setGlobalMicAllowed}
            />
            <ToggleRow
              icon={<Video className="w-3.5 h-3.5 text-emerald-400" />}
              title="Participant Cameras"
              desc="Allow viewers to enable video camera"
              checked={globalCameraAllowed}
              disabled={!isHost}
              onChange={setGlobalCameraAllowed}
            />
            <ToggleRow
              icon={<Shield className="w-3.5 h-3.5 text-amber-400" />}
              title="Waiting Room Approval"
              desc="Require host approval before new guests join"
              checked={hostApprovalRequired}
              disabled={!isHost}
              onChange={setHostApprovalRequired}
            />
            <ToggleRow
              icon={<Settings className="w-3.5 h-3.5 text-sky-400" />}
              title="Allow Guests to Control Playback"
              desc="Let viewers play, pause, or seek for the room"
              checked={followersCanControlPlayback}
              disabled={!isHost}
              onChange={setFollowersCanControlPlayback}
            />
            <ToggleRow
              icon={<Maximize2 className="w-3.5 h-3.5 text-emerald-400" />}
              title="Auto-Fullscreen on Join"
              desc="Automatically open movie fullscreen for joining participants"
              checked={autoFullscreenOnJoin}
              disabled={!isHost}
              onChange={setAutoFullscreenOnJoin}
            />
            <ToggleRow
              icon={isLocked ? <Lock className="w-3.5 h-3.5 text-rose-400" /> : <Unlock className="w-3.5 h-3.5 text-slate-400" />}
              title="Lock Room"
              desc="Prevent additional participants from joining"
              checked={isLocked}
              disabled={!isHost}
              onChange={setIsLocked}
            />
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
            {isHost ? (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleEndParty}
                className="px-3.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Power className="w-3.5 h-3.5" />
                <span>End Room</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowReportForm((v) => !v)}
                className="px-3 py-2 rounded-lg bg-white/[0.05] hover:bg-rose-500/15 border border-white/10 text-slate-300 hover:text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report Room</span>
              </button>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
              {isHost && (
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 rounded-lg bg-white text-black hover:bg-slate-200 text-xs font-semibold cursor-pointer"
                >
                  {isSaving ? 'Saving...' : 'Save Changes'}
                </button>
              )}
            </div>
          </div>
        </form>

        {showReportForm && !isHost && (
          <form onSubmit={handleSubmitRoomReport} className="p-4 rounded-xl bg-rose-500/5 border border-rose-500/20 space-y-3">
            <p className="text-xs font-bold text-rose-200">Submit Room Moderation Report</p>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full py-2 px-3 rounded-lg bg-black/70 border border-white/15 text-xs text-white"
            >
              <option value="Inappropriate content or spam">Inappropriate content or spam</option>
              <option value="Abusive host or harassment">Abusive host or harassment</option>
              <option value="Misleading age rating / unsafe content">Misleading age rating / unsafe content</option>
              <option value="Other safety issue">Other safety issue</option>
            </select>
            <textarea
              maxLength={400}
              rows={2}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Optional details for moderation review..."
              className="w-full p-2.5 rounded-lg bg-black/70 border border-white/15 text-xs text-white focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReportForm(false)}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-xs text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingReport}
                className="px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {isSubmittingReport ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

interface ToggleRowProps {
  icon: React.ReactNode;
  title: string;
  desc: string;
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ icon, title, desc, checked, disabled, onChange }) => (
  <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-black/40 border border-white/10 cursor-pointer">
    <div className="space-y-0.5">
      <p className="text-xs font-semibold text-white flex items-center gap-1.5">
        {icon}
        <span>{title}</span>
      </p>
      <p className="text-[11px] text-slate-400">{desc}</p>
    </div>
    <input
      type="checkbox"
      disabled={disabled}
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="w-4 h-4 accent-white cursor-pointer shrink-0"
    />
  </label>
);
