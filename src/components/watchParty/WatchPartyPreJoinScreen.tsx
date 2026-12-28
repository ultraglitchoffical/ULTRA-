// ULTRA+ Watch Party Pre-Join Lobby Screen
// Supports Guest Display Name Entry, Room Password Entry, Camera/Mic Test Preview, and Age Ceiling Verification

import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Lock,
  Mic,
  MicOff,
  Video,
  VideoOff,
  ShieldAlert,
  ArrowLeft,
  Tv,
  Film,
  Copy,
  Check,
  KeyRound,
  AlertCircle
} from 'lucide-react';
import { WatchPartyRoomPreview } from '../../types/watchParty';
import { watchPartyWebRTC, DeviceInfo } from '../../services/watchPartyWebRTC';
import { getPartyInviteLink } from '../../utils/watchPartyUtils';
import { resolveTmdbImageUrl } from '../../utils/mediaUrl';
import { ClassificationResult } from '../../types/classification';
import { CertificationBadge } from '../ui/CertificationBadge';
import { WatchPartyAvatar } from '../ui/WatchPartyAvatar';
import { GuestAvatarSelector } from './GuestAvatarSelector';

interface WatchPartyPreJoinScreenProps {
  preview: WatchPartyRoomPreview;
  displayName: string;
  avatar?: string;
  isGuest: boolean;
  isHost: boolean;
  onDisplayNameChange: (name: string) => void;
  onGuestAvatarChange?: (avatar: string | undefined) => void;
  onEnterRoom: (options: {
    displayName: string;
    password?: string;
    isMicOn: boolean;
    isCameraOn: boolean;
    audioDeviceId?: string;
    videoDeviceId?: string;
  }) => Promise<void>;
  onBack: () => void;
  lockReason?: 'locked' | 'ended' | 'full' | 'banned' | 'not_found' | null;
  joinError?: string | null;
  isJoining?: boolean;
  hasInviteToken?: boolean;
  ageRestriction?: {
    allowed: boolean;
    reason: string;
    maxBand: string;
    region: string;
    classification?: ClassificationResult | null;
  } | null;
}

export const WatchPartyPreJoinScreen: React.FC<WatchPartyPreJoinScreenProps> = ({
  preview,
  displayName,
  avatar,
  isGuest,
  isHost,
  onDisplayNameChange,
  onGuestAvatarChange,
  onEnterRoom,
  onBack,
  lockReason,
  joinError,
  isJoining = false,
  hasInviteToken = false,
  ageRestriction
}) => {
  const [isMicOn, setIsMicOn] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [password, setPassword] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [availableDevices, setAvailableDevices] = useState<{ audioInputs: DeviceInfo[]; videoInputs: DeviceInfo[] }>({
    audioInputs: [],
    videoInputs: []
  });
  const [selectedAudioDevice, setSelectedAudioDevice] = useState<string>('');
  const [selectedVideoDevice, setSelectedVideoDevice] = useState<string>('');
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const enteredRoomRef = useRef(false);

  const roomCode = preview.roomCode || preview.id || '';
  const partyTitle = preview.partyName || 'Watch Party';
  const hostName = preview.hostName || 'Host';
  const contentTitle = preview.content?.title || 'Selected Title';
  const globalMicAllowed = preview.permissions?.globalMicAllowed !== false;
  const globalCameraAllowed = preview.permissions?.globalCameraAllowed !== false;

  const backdropUrl = preview.content?.backdropPath
    ? resolveTmdbImageUrl(preview.content.backdropPath, 'w1280')
    : '';
  const posterUrl = preview.content?.posterPath
    ? resolveTmdbImageUrl(preview.content.posterPath, 'w342')
    : '';

  useEffect(() => {
    setBackdropFailed(false);
    setPosterFailed(false);
  }, [preview.id, preview.content?.id, preview.content?.posterPath, preview.content?.backdropPath]);

  useEffect(() => {
    let active = true;
    watchPartyWebRTC.getAvailableDevices().then((res) => {
      if (!active) return;
      setAvailableDevices(res);
      if (res.audioInputs.length > 0) setSelectedAudioDevice((prev) => prev || res.audioInputs[0].deviceId);
      if (res.videoInputs.length > 0) setSelectedVideoDevice((prev) => prev || res.videoInputs[0].deviceId);
    });
    return () => {
      active = false;
      // Stop preview camera/mic tracks if user exits before entering the room
      if (!enteredRoomRef.current) {
        const local = watchPartyWebRTC.getLocalState();
        if (local.isCameraOn) watchPartyWebRTC.disableCamera();
        if (local.isMicOn) watchPartyWebRTC.disableMicrophone();
      }
    };
  }, []);

  const handleCopyCode = async () => {
    const inviteUrl = getPartyInviteLink({ id: preview.id, roomCode });
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setCopyError(true);
      setTimeout(() => setCopyError(false), 2500);
    }
  };

  const handleBack = () => {
    const local = watchPartyWebRTC.getLocalState();
    if (local.isCameraOn) watchPartyWebRTC.disableCamera();
    if (local.isMicOn) watchPartyWebRTC.disableMicrophone();
    onBack();
  };

  const handleToggleCamera = async () => {
    setPreviewError(null);
    if (isCameraOn) {
      watchPartyWebRTC.disableCamera();
      setIsCameraOn(false);
    } else {
      if (!globalCameraAllowed && !isHost) {
        setPreviewError('Camera access is currently disabled by the room host.');
        return;
      }
      try {
        await watchPartyWebRTC.enableCamera(selectedVideoDevice || undefined);
        setIsCameraOn(true);
      } catch (err: any) {
        setPreviewError(err?.message || 'Camera permission denied or device unavailable.');
        setIsCameraOn(false);
      }
    }
  };

  const handleToggleMic = async () => {
    setPreviewError(null);
    if (isMicOn) {
      watchPartyWebRTC.disableMicrophone();
      setIsMicOn(false);
    } else {
      if (!globalMicAllowed && !isHost) {
        setPreviewError('Microphone access is currently disabled by the room host.');
        return;
      }
      try {
        await watchPartyWebRTC.enableMicrophone(selectedAudioDevice || undefined);
        setIsMicOn(true);
      } catch (err: any) {
        setPreviewError(err?.message || 'Microphone permission denied or device unavailable.');
        setIsMicOn(false);
      }
    }
  };

  useEffect(() => {
    if (isCameraOn && videoPreviewRef.current) {
      const stream = watchPartyWebRTC.getLocalStream();
      if (stream) videoPreviewRef.current.srcObject = stream;
    }
  }, [isCameraOn]);

  const handleEnter = async () => {
    enteredRoomRef.current = true;
    await onEnterRoom({
      displayName: displayName.trim(),
      password: password || undefined,
      isMicOn,
      isCameraOn,
      audioDeviceId: selectedAudioDevice || undefined,
      videoDeviceId: selectedVideoDevice || undefined
    });
  };

  if (lockReason) {
    const heading =
      lockReason === 'ended'
        ? 'Watch Party Ended'
        : lockReason === 'full'
        ? 'Watch Party Room Full'
        : lockReason === 'banned'
        ? 'Removed From Room'
        : lockReason === 'not_found'
        ? 'Watch Party Not Found'
        : 'Watch Party Locked';

    return (
      <div className="wp-full-min-h w-full bg-[#06070A] flex flex-col items-center p-4 sm:p-8 text-center overflow-y-auto overflow-x-hidden">
        <div
          data-tv-zone="wp-prejoin-locked"
          className="my-auto w-full max-w-md bg-[#0B0D12] border border-white/[0.1] rounded-2xl p-8 space-y-6 shadow-2xl"
        >
          <div className="w-12 h-12 rounded-xl bg-white/[0.06] text-white flex items-center justify-center mx-auto">
            {lockReason === 'not_found' ? <AlertCircle className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-white tracking-tight">{heading}</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              {joinError || 'This Watch Party room is not currently accepting new viewers.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleBack}
            className="w-full min-h-[46px] px-4 rounded-xl bg-white text-black hover:bg-neutral-200 font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Watch Party Hub</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="wp-full-min-h w-full bg-[#06070A] text-white flex flex-col items-center p-3 sm:p-6 lg:p-10 relative overflow-y-auto overflow-x-hidden">
      {/* Subtle Ambient Backdrop Scrim */}
      {backdropUrl && !backdropFailed && (
        <div className="fixed inset-0 z-0 pointer-events-none">
          <img
            src={backdropUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setBackdropFailed(true)}
            className="w-full h-full object-cover opacity-[0.18] blur-2xl scale-110"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06070A] via-[#06070A]/80 to-[#06070A]/70" />
        </div>
      )}

      <div className="relative z-10 my-auto w-full max-w-[1280px] space-y-5">
        {/* Top Back Navigation */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Hub</span>
          </button>

          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedCode ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Invite Copied</span>
              </>
            ) : copyError ? (
              <span>Copy Failed</span>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span className="font-mono tracking-wider">{roomCode}</span>
              </>
            )}
          </button>
        </div>

        {/* Main Cinema Lobby Grid */}
        <div className="rounded-2xl bg-[#0B0D12]/90 backdrop-blur-xl border border-white/[0.09] shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Column: Title Artwork, Room Metadata & Identity */}
          <div
            data-tv-zone="wp-prejoin-identity"
            className="lg:col-span-5 p-6 sm:p-8 border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col justify-between gap-6 min-w-0"
          >
            <div className="space-y-6 min-w-0">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-400">
                  Screening Room Lobby
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight leading-tight">
                  {partyTitle}
                </h1>
                <p className="text-sm text-slate-400 tabular-nums">
                  Hosted by <span className="text-slate-200 font-medium">{hostName}</span> ·{' '}
                  {(preview.participantCount || 1).toLocaleString()} / {(preview.maxParticipants || 25).toLocaleString()} watching
                </p>
              </div>

              {preview.content && (
                <div className="flex items-start gap-4 min-w-0 pt-2 border-t border-white/[0.07]">
                  {posterUrl && !posterFailed ? (
                    <img
                      src={posterUrl}
                      alt={contentTitle}
                      referrerPolicy="no-referrer"
                      onError={() => setPosterFailed(true)}
                      className="w-16 h-24 object-cover rounded-lg shrink-0 bg-neutral-900"
                    />
                  ) : (
                    <div className="w-16 h-24 rounded-lg bg-white/[0.05] flex items-center justify-center shrink-0 text-slate-500">
                      {preview.content.type === 'tv' ? <Tv className="w-5 h-5" /> : <Film className="w-5 h-5" />}
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
                    <h2 className="text-base font-semibold text-white leading-snug">{contentTitle}</h2>
                    <div className="flex items-center gap-2 flex-wrap text-xs text-slate-400 tabular-nums">
                      <span>
                        {preview.content.type === 'tv'
                          ? `Season ${preview.playbackState?.seasonNumber || 1}, Episode ${preview.playbackState?.episodeNumber || 1}`
                          : `${preview.content.year ? `${preview.content.year} · ` : ''}Movie`}
                      </span>
                      {ageRestriction && (
                        <CertificationBadge
                          certification={preview.content.certification || preview.content.contentRating}
                          classification={ageRestriction.classification}
                          type={preview.content.type}
                          region={ageRestriction.region}
                          size="xs"
                          showUltraBand
                          showRegion
                          showUnrated
                        />
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      Synced via {(preview.selectedServer || 'cinesrc') === 'cinesrc' ? 'CineSRC' : (preview.selectedServer || 'cinesrc') === 'vidzen' ? 'VidZen' : (preview.selectedServer || 'cinesrc').toUpperCase()}
                    </p>
                  </div>
                </div>
              )}

              {ageRestriction && !ageRestriction.allowed && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200 flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-semibold text-rose-100">Restricted for {ageRestriction.maxBand} profile</p>
                    <p className="text-rose-200/85 leading-relaxed">{ageRestriction.reason}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-4 pt-5 border-t border-white/[0.08]">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 flex items-center justify-between gap-2">
                  <span>Display Name</span>
                  <span className="text-[11px] text-slate-500">{isGuest ? 'Guest access' : 'ULTRA+ Profile'}</span>
                </label>
                <input
                  type="text"
                  maxLength={48}
                  value={displayName}
                  onChange={(e) => onDisplayNameChange(e.target.value)}
                  placeholder="Enter display name"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-black/60 border border-white/[0.12] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-white/40 transition-colors"
                />
              </div>

              {isGuest && onGuestAvatarChange && (
                <GuestAvatarSelector
                  displayName={displayName}
                  value={avatar}
                  onChange={onGuestAvatarChange}
                  compact
                />
              )}

              {preview.hasPassword &&
                !hasInviteToken &&
                (!isHost || Boolean(joinError && /password/i.test(joinError))) && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                      <span>Room Password</span>
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter room password"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-black/60 border border-white/[0.12] text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-white/40 transition-colors"
                    />
                  </div>
                )}

              {hasInviteToken && (
                <div className="text-xs text-emerald-300/90 flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>Invitation pass attached</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Camera / Mic Check & Enter Action */}
          <div
            data-tv-zone="wp-prejoin-av"
            className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6 min-w-0"
          >
            <div className="space-y-4 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">Camera &amp; Microphone Check</h3>
                <span className="text-xs text-slate-500">Optional · Off by default</span>
              </div>

              <div className="relative aspect-video w-full rounded-xl bg-black border border-white/[0.08] overflow-hidden flex items-center justify-center">
                {isCameraOn ? (
                  <video
                    ref={videoPreviewRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover -scale-x-100"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-3 p-6 text-center">
                    <WatchPartyAvatar name={displayName || 'Viewer'} avatar={avatar} size="xl" />
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-white">{displayName || 'Viewer'}</p>
                      <p className="text-xs text-slate-500">Camera is off</p>
                    </div>
                  </div>
                )}
              </div>

              {previewError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{previewError}</span>
                </div>
              )}

              {joinError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs">
                  {joinError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={handleToggleMic}
                    className={`w-full min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      isMicOn
                        ? 'bg-white text-black border-white'
                        : 'bg-white/[0.04] border-white/[0.1] text-slate-200 hover:bg-white/[0.08]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {isMicOn ? <Mic className="w-4 h-4 shrink-0" /> : <MicOff className="w-4 h-4 text-slate-400 shrink-0" />}
                      <span>{isMicOn ? 'Microphone On' : 'Microphone Off'}</span>
                    </span>
                  </button>
                  {availableDevices.audioInputs.length > 1 && (
                    <select
                      value={selectedAudioDevice}
                      onChange={(e) => setSelectedAudioDevice(e.target.value)}
                      aria-label="Select microphone"
                      className="w-full px-3 py-2 rounded-lg bg-black/60 border border-white/[0.1] text-xs text-slate-300 truncate focus:outline-none focus:border-white/30"
                    >
                      {availableDevices.audioInputs.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="space-y-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={handleToggleCamera}
                    className={`w-full min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      isCameraOn
                        ? 'bg-white text-black border-white'
                        : 'bg-white/[0.04] border-white/[0.1] text-slate-200 hover:bg-white/[0.08]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {isCameraOn ? <Video className="w-4 h-4 shrink-0" /> : <VideoOff className="w-4 h-4 text-slate-400 shrink-0" />}
                      <span>{isCameraOn ? 'Camera On' : 'Camera Off'}</span>
                    </span>
                  </button>
                  {availableDevices.videoInputs.length > 1 && (
                    <select
                      value={selectedVideoDevice}
                      onChange={(e) => setSelectedVideoDevice(e.target.value)}
                      aria-label="Select camera"
                      className="w-full px-3 py-2 rounded-lg bg-black/60 border border-white/[0.1] text-xs text-slate-300 truncate focus:outline-none focus:border-white/30"
                    >
                      {availableDevices.videoInputs.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={isJoining || !displayName.trim() || Boolean(ageRestriction && !ageRestriction.allowed)}
                onClick={handleEnter}
                className="w-full min-h-[48px] px-6 rounded-xl bg-white text-black hover:bg-neutral-200 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>
                  {ageRestriction && !ageRestriction.allowed
                    ? `Blocked (${ageRestriction.maxBand} Limit)`
                    : isJoining
                    ? 'Entering Screening Room...'
                    : isHost
                    ? 'Enter Room as Host'
                    : 'Enter Watch Party'}
                </span>
              </button>
              {preview.permissions?.hostApprovalRequired && !isHost && (
                <p className="text-center text-xs text-slate-500">
                  Waiting room is enabled. The host will admit you once ready.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
