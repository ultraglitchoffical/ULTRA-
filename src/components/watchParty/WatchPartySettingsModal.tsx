// ULTRA+ Watch Party 2.0 Room Settings, Themes, Soundboard Permissions, Invitations & Reporting Modal

import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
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
  Maximize2,
  Shield,
  Sliders,
  Music2,
  Palette
} from 'lucide-react';
import {
  WatchPartyData,
  WatchPartyInvitationSummary,
  WatchPartyPrivacy,
  WatchPartyRoomTheme,
  WatchPartyServerId,
  WatchPartySoundboardPermission
} from '../../types/watchParty';
import { watchPartyService } from '../../services/watchPartyService';
import { WATCH_PARTY_SUPPORTED_PROVIDERS } from '../../services/playback/watchPartyAdapterFactory';
import { getPartyInviteLink } from '../../utils/watchPartyUtils';
import { useToast } from '../../context/ToastContext';
import { WATCH_PARTY_THEMES } from './watchPartyDesign';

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
  const [roomTheme, setRoomTheme] = useState<WatchPartyRoomTheme>(party.settings.roomTheme || 'midnight');
  const [globalMicAllowed, setGlobalMicAllowed] = useState(party.settings.permissions.globalMicAllowed);
  const [globalCameraAllowed, setGlobalCameraAllowed] = useState(party.settings.permissions.globalCameraAllowed);
  const [hostApprovalRequired, setHostApprovalRequired] = useState(party.settings.permissions.hostApprovalRequired);
  const [followersCanControlPlayback, setFollowersCanControlPlayback] = useState(
    Boolean(party.settings.permissions.followersCanControlPlayback)
  );
  const [soundboardsEnabled, setSoundboardsEnabled] = useState(party.settings.soundboardsEnabled !== false);
  const [soundboardPermission, setSoundboardPermission] = useState<WatchPartySoundboardPermission>(
    party.settings.soundboardPermission || party.settings.permissions.soundboardPermission || 'everyone'
  );
  const [soundboardCooldownSeconds, setSoundboardCooldownSeconds] = useState(
    Number(party.settings.soundboardCooldownSeconds || 3)
  );
  const [chatAvailable, setChatAvailable] = useState(party.settings.chatAvailable !== false);
  const [autoFullscreenOnJoin, setAutoFullscreenOnJoin] = useState(Boolean(party.settings.autoFullscreenOnJoin));
  const [isLocked, setIsLocked] = useState(party.status === 'LOCKED');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmEndRoom, setConfirmEndRoom] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [invitations, setInvitations] = useState<WatchPartyInvitationSummary[]>([]);
  const [isCreatingInvite, setIsCreatingInvite] = useState(false);
  const [latestInviteLink, setLatestInviteLink] = useState<string | null>(null);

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
      // Quietly ignore if invitations endpoint unavailable
    }
  }, [isHost, party.id]);

  useEffect(() => {
    if (isOpen) {
      setPartyName(party.partyName);
      setPrivacy(party.privacy);
      setSelectedServer(party.selectedServer);
      setRoomTheme(party.settings.roomTheme || 'midnight');
      setGlobalMicAllowed(party.settings.permissions.globalMicAllowed);
      setGlobalCameraAllowed(party.settings.permissions.globalCameraAllowed);
      setHostApprovalRequired(party.settings.permissions.hostApprovalRequired);
      setFollowersCanControlPlayback(Boolean(party.settings.permissions.followersCanControlPlayback));
      setSoundboardsEnabled(party.settings.soundboardsEnabled !== false);
      setSoundboardPermission(
        party.settings.soundboardPermission || party.settings.permissions.soundboardPermission || 'everyone'
      );
      setSoundboardCooldownSeconds(Number(party.settings.soundboardCooldownSeconds || 3));
      setChatAvailable(party.settings.chatAvailable !== false);
      setAutoFullscreenOnJoin(Boolean(party.settings.autoFullscreenOnJoin));
      setIsLocked(party.status === 'LOCKED');
      setLatestInviteLink(null);
      setShowReportForm(false);
      setConfirmEndRoom(false);
      loadInvitations();
    }
  }, [isOpen, party, loadInvitations]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const roomCode = party.roomCode || party.customCode || party.id;
  const inviteUrl = getPartyInviteLink({ id: party.id, roomCode });

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedCode(true);
      showToast('Invite link copied.', 'success');
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      showToast('Unable to copy automatically. Select the code to copy.', 'error');
    }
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
      const fullLink = getPartyInviteLink({ id: party.id, roomCode }, inviteToken);
      setLatestInviteLink(fullLink);
      try {
        await navigator.clipboard.writeText(fullLink);
        showToast('Invite pass created and copied.', 'success');
      } catch {
        showToast('Invite pass created. Copy the link below.', 'info');
      }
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
      showToast('Room report submitted.', 'success');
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
        roomTheme,
        globalMicAllowed,
        globalCameraAllowed,
        hostApprovalRequired,
        followersCanControlPlayback,
        chatAvailable,
        soundboardsEnabled,
        soundboardPermission,
        soundboardCooldownSeconds,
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
        showToast('Watch Party ended for everyone.', 'info');
        onClose();
      } else {
        showToast('Could not end the room. Try again.', 'error');
      }
    } finally {
      setIsSaving(false);
      setConfirmEndRoom(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Room Settings"
      data-tv-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
    >
      <div className="wp-glass-elevated w-full max-w-lg rounded-[28px] p-6 space-y-5 max-h-[90vh] overflow-y-auto custom-scrollbar text-white">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div className="space-y-0.5">
            <h3 className="text-base font-semibold tracking-tight text-white">Room Settings</h3>
            <p className="text-xs text-slate-400">
              {isHost ? 'Atmosphere, soundboards, access rules, and moderation' : 'Invite code and room reporting'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-tv-modal-close="true"
            aria-label="Close room settings"
            className="p-2 rounded-2xl text-slate-300 hover:text-white hover:bg-white/[0.1] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Invite Section */}
        <div className="p-4 rounded-2xl bg-black/35 border border-white/[0.08] space-y-3">
          <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Invite Code
          </span>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xl font-bold font-mono tracking-widest text-white select-all">
              {roomCode}
            </span>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="px-3.5 py-2 rounded-xl bg-white text-black hover:bg-neutral-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>

          {isHost && (
            <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">Single-use 24h invite pass</span>
                <button
                  type="button"
                  disabled={isCreatingInvite}
                  onClick={() => handleGeneratePersonalInvite(1)}
                  className="px-2.5 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-white text-[11px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Link2 className="w-3 h-3" />
                  <span>{isCreatingInvite ? 'Creating...' : 'Create Pass'}</span>
                </button>
              </div>

              {latestInviteLink && (
                <p className="text-[11px] font-mono text-emerald-200 break-all bg-emerald-500/[0.1] border border-emerald-500/25 p-2.5 rounded-xl select-all">
                  {latestInviteLink}
                </p>
              )}

              {invitations.length > 0 && (
                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                  {invitations.slice(0, 6).map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.04] text-[11px]"
                    >
                      <div className="flex items-center gap-2 min-w-0 text-slate-300">
                        <span className="font-mono">{inv.tokenPrefix}...</span>
                        <span className="text-slate-500">·</span>
                        <span className={inv.status === 'active' ? 'text-emerald-300' : 'text-slate-500'}>
                          {inv.status} ({inv.usesCount}/{inv.maxUses || '∞'})
                        </span>
                      </div>
                      {inv.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => handleRevokeInvite(inv.id)}
                          className="p-1 text-slate-400 hover:text-rose-300 cursor-pointer"
                          title="Revoke invite"
                          aria-label="Revoke invite"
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

        <form onSubmit={handleSave} className="space-y-5">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Room Name</label>
            <input
              type="text"
              disabled={!isHost}
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              className="w-full py-2.5 px-3.5 rounded-2xl bg-white/[0.06] border border-white/[0.1] text-sm text-white disabled:opacity-50 focus:outline-none focus:border-white/35"
            />
          </div>

          {/* Room Theme Selector */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-sky-300" />
              <span>Room Atmosphere Theme</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {WATCH_PARTY_THEMES.map((t) => {
                const active = roomTheme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() => setRoomTheme(t.id)}
                    className={`p-2 rounded-2xl border text-left transition-all cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'border-white bg-white/[0.12]'
                        : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className={`h-7 rounded-xl bg-gradient-to-br ${t.swatchClass} mb-1.5 border border-white/10`} />
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-white">{t.label}</span>
                      {active && <Check className="w-3 h-3 text-white shrink-0" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300">Visibility</label>
            <div className="grid grid-cols-2 gap-2.5">
              {(['private', 'public'] as WatchPartyPrivacy[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={!isHost}
                  onClick={() => setPrivacy(mode)}
                  className={`p-2.5 rounded-2xl border text-xs font-medium cursor-pointer disabled:opacity-50 ${
                    privacy === mode
                      ? 'bg-white text-black border-white'
                      : 'bg-white/[0.04] border-white/[0.1] text-slate-300 hover:bg-white/[0.08]'
                  }`}
                >
                  {mode === 'public' ? 'Public Directory' : 'Private (Code Only)'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300">Playback Provider</label>
            <div className="grid grid-cols-2 gap-2.5">
              {WATCH_PARTY_SUPPORTED_PROVIDERS.filter((p) => p.supported).map((prov) => (
                <button
                  type="button"
                  key={prov.id}
                  disabled={!isHost}
                  onClick={() => setSelectedServer(prov.id as WatchPartyServerId)}
                  className={`p-3 rounded-2xl border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                    selectedServer === prov.id
                      ? 'bg-white text-black font-semibold border-white'
                      : 'bg-white/[0.04] border-white/[0.1] text-slate-300 hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">{prov.name}</span>
                    {selectedServer === prov.id && <Check className="w-3.5 h-3.5" />}
                  </div>
                  <p className="text-[11px] opacity-75 mt-1">{prov.badge}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Soundboard Permissions */}
          <div className="p-3.5 rounded-2xl bg-black/25 border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white flex items-center gap-2">
                <Music2 className="w-3.5 h-3.5 text-sky-300" />
                Soundboards
              </span>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={soundboardsEnabled}
                onChange={(e) => setSoundboardsEnabled(e.target.checked)}
                className="w-4 h-4 accent-white cursor-pointer disabled:opacity-45"
                aria-label="Enable room soundboards"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Who can play clips</label>
                <select
                  disabled={!isHost || !soundboardsEnabled}
                  value={soundboardPermission}
                  onChange={(e) => setSoundboardPermission(e.target.value as WatchPartySoundboardPermission)}
                  className="w-full h-9 px-2.5 rounded-xl bg-black/45 border border-white/[0.1] text-xs text-white disabled:opacity-45"
                >
                  <option value="everyone">Everyone</option>
                  <option value="hosts_only">Hosts & Co-hosts only</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Cooldown (seconds)</label>
                <select
                  disabled={!isHost || !soundboardsEnabled}
                  value={soundboardCooldownSeconds}
                  onChange={(e) => setSoundboardCooldownSeconds(Number(e.target.value))}
                  className="w-full h-9 px-2.5 rounded-xl bg-black/45 border border-white/[0.1] text-xs text-white disabled:opacity-45"
                >
                  {[2, 3, 5, 8, 12, 20].map((s) => (
                    <option key={s} value={s}>{s}s cooldown</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
            <ToggleRow
              icon={<Mic className="w-3.5 h-3.5 text-slate-400" />}
              title="Participant microphones"
              desc="Allow viewers to turn on mic audio"
              checked={globalMicAllowed}
              disabled={!isHost}
              onChange={setGlobalMicAllowed}
            />
            <ToggleRow
              icon={<Video className="w-3.5 h-3.5 text-slate-400" />}
              title="Participant cameras"
              desc="Allow viewers to share camera video"
              checked={globalCameraAllowed}
              disabled={!isHost}
              onChange={setGlobalCameraAllowed}
            />
            <ToggleRow
              icon={<Shield className="w-3.5 h-3.5 text-slate-400" />}
              title="Waiting room approval"
              desc="Admit new guests manually"
              checked={hostApprovalRequired}
              disabled={!isHost}
              onChange={setHostApprovalRequired}
            />
            <ToggleRow
              icon={<Sliders className="w-3.5 h-3.5 text-slate-400" />}
              title="Shared playback controls"
              desc="Let viewers play, pause, and seek"
              checked={followersCanControlPlayback}
              disabled={!isHost}
              onChange={setFollowersCanControlPlayback}
            />
            <ToggleRow
              icon={<Maximize2 className="w-3.5 h-3.5 text-slate-400" />}
              title="Auto-fullscreen on join"
              desc="Open player fullscreen for arriving viewers"
              checked={autoFullscreenOnJoin}
              disabled={!isHost}
              onChange={setAutoFullscreenOnJoin}
            />
            <ToggleRow
              icon={isLocked ? <Lock className="w-3.5 h-3.5 text-rose-400" /> : <Unlock className="w-3.5 h-3.5 text-slate-400" />}
              title="Lock room"
              desc="Stop new participants from entering"
              checked={isLocked}
              disabled={!isHost}
              onChange={setIsLocked}
            />
          </div>

          {confirmEndRoom && isHost ? (
            <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/30 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-rose-100">End this Watch Party for all viewers?</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setConfirmEndRoom(false)}
                  className="px-3 py-1.5 rounded-xl bg-white/[0.1] text-xs text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleEndParty}
                  className="px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Ending...' : 'Confirm End'}
                </button>
              </div>
            </div>
          ) : (
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
              {isHost ? (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setConfirmEndRoom(true)}
                  className="px-3.5 py-2 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/25 text-rose-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>End Room</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowReportForm((v) => !v)}
                  className="px-3 py-2 rounded-2xl bg-white/[0.06] hover:bg-rose-500/15 text-slate-300 hover:text-rose-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Report Room</span>
                </button>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-medium cursor-pointer"
                >
                  Close
                </button>
                {isHost && (
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-4 py-2 rounded-2xl bg-white text-black hover:bg-neutral-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isSaving ? 'Saving...' : 'Save Changes'}
                  </button>
                )}
              </div>
            </div>
          )}
        </form>

        {showReportForm && !isHost && (
          <form
            onSubmit={handleSubmitRoomReport}
            className="p-4 rounded-2xl bg-rose-500/[0.09] border border-rose-500/25 space-y-3"
          >
            <p className="text-xs font-semibold text-rose-200">Report this Watch Party</p>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full py-2 px-3 rounded-xl bg-black/50 border border-white/[0.12] text-xs text-white"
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
              placeholder="Optional details..."
              className="w-full p-2.5 rounded-xl bg-black/50 border border-white/[0.12] text-xs text-white focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReportForm(false)}
                className="px-3 py-1.5 rounded-xl bg-white/10 text-xs text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingReport}
                className="px-3 py-1.5 rounded-xl bg-rose-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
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
  <label className="flex items-center justify-between gap-3 py-3 cursor-pointer">
    <div className="space-y-0.5 min-w-0">
      <p className="text-xs font-medium text-white flex items-center gap-2">
        {icon}
        <span>{title}</span>
      </p>
      <p className="text-[11px] text-slate-400 pl-5.5">{desc}</p>
    </div>
    <input
      type="checkbox"
      disabled={disabled}
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="w-4 h-4 accent-white cursor-pointer shrink-0 disabled:opacity-45"
    />
  </label>
);
