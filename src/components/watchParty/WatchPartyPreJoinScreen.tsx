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
  Settings,
  ShieldAlert,
  ArrowLeft,
  Tv,
  Film,
  Copy,
  Check,
  KeyRound
} from 'lucide-react';
import { WatchPartyRoomPreview } from '../../types/watchParty';
import { watchPartyWebRTC, DeviceInfo } from '../../services/watchPartyWebRTC';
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

  const roomCode = preview.roomCode || preview.id || '';
  const partyTitle = preview.partyName || 'Watch Party';
  const hostName = preview.hostName || 'ULTRA+ Host';
  const contentTitle = preview.content?.title || 'Selected Title';
  const globalMicAllowed = preview.permissions?.globalMicAllowed !== false;
  const globalCameraAllowed = preview.permissions?.globalCameraAllowed !== false;

  useEffect(() => {
    setBackdropFailed(false);
    setPosterFailed(false);
  }, [preview.id, preview.content?.id, preview.content?.posterPath, preview.content?.backdropPath]);

  const handleCopyCode = () => {
    const inviteUrl = `${window.location.origin}/#/watch-party/${roomCode}`;
    navigator.clipboard.writeText(inviteUrl).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  useEffect(() => {
    watchPartyWebRTC.getAvailableDevices().then((res) => {
      setAvailableDevices(res);
      if (res.audioInputs.length > 0) setSelectedAudioDevice(res.audioInputs[0].deviceId);
      if (res.videoInputs.length > 0) setSelectedVideoDevice(res.videoInputs[0].deviceId);
    });
  }, []);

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

  if (lockReason) {
    return (
      <div className="wp-full-min-h w-full bg-[#06070A] flex flex-col items-center p-4 sm:p-6 lg:p-10 text-center overflow-y-auto overflow-x-hidden">
        <div data-tv-zone="wp-prejoin-locked" className="my-auto w-full max-w-md lg:max-w-xl bg-[#0C0F16] border border-white/10 rounded-2xl p-7 lg:p-9 space-y-5 shadow-2xl">
          <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-white">
              {lockReason === 'ended'
                ? 'Watch Party Ended'
                : lockReason === 'full'
                ? 'Watch Party Room Full'
                : lockReason === 'banned'
                ? 'Removed From Room'
                : 'Watch Party Locked'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              {joinError || 'This Watch Party room is not currently accepting new viewers.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="w-full min-h-[44px] py-3 rounded-xl bg-white text-black hover:bg-slate-200 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Watch Party Hub</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="wp-full-min-h w-full bg-[#06070A] text-slate-100 flex flex-col items-center p-3 sm:p-6 lg:p-10 xl:p-12 relative overflow-y-auto overflow-x-hidden">
      {preview.content?.backdropPath && !backdropFailed && (
        <div className="fixed inset-0 z-0 opacity-20 pointer-events-none">
          <img
            src={preview.content.backdropPath}
            alt={contentTitle}
            referrerPolicy="no-referrer"
            onError={() => setBackdropFailed(true)}
            className="w-full h-full object-cover blur-2xl scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06070A] via-[#06070A]/85 to-transparent" />
        </div>
      )}

      <div className="relative z-10 my-auto w-full max-w-[1440px] 2xl:max-w-[1720px] bg-[#0C0F16] border border-white/10 rounded-2xl shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left Column: Room & Guest Identity */}
        <div data-tv-zone="wp-prejoin-identity" className="lg:col-span-5 p-5 sm:p-6 lg:p-8 xl:p-9 bg-black/40 border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col justify-between gap-5 lg:gap-6 min-w-0">
          <div className="space-y-4 lg:space-y-5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Hub</span>
            </button>

            <div className="space-y-1.5 min-w-0">
              <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                Pre-Join Theater Lobby
              </p>
              <h2 className="text-xl lg:text-2xl font-bold text-white tracking-tight truncate">{partyTitle}</h2>
              <p className="text-xs lg:text-sm text-slate-400 truncate">
                Hosted by <strong className="text-white">{hostName}</strong> ·{' '}
                <span className="tabular-nums">
                  {(preview.participantCount || 1).toLocaleString()} / {(preview.maxParticipants || 12).toLocaleString()} viewers
                </span>
              </p>
            </div>

            <div className="p-3.5 lg:p-4 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] font-mono uppercase text-slate-400 block">Room Code</span>
                <span className="text-base sm:text-lg lg:text-xl font-bold font-mono tracking-wider text-white truncate block">
                  {roomCode}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="px-3.5 py-2 rounded-lg bg-white text-black hover:bg-slate-200 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Copied' : 'Copy Invite'}</span>
              </button>
            </div>

            {preview.content && (
              <div className="p-3.5 lg:p-4 rounded-xl bg-white/[0.03] border border-white/10 flex items-center gap-3.5 min-w-0">
                {preview.content.posterPath && !posterFailed ? (
                  <img
                    src={preview.content.posterPath}
                    alt={contentTitle}
                    referrerPolicy="no-referrer"
                    onError={() => setPosterFailed(true)}
                    className="w-12 h-16 lg:w-14 lg:h-20 object-cover rounded-lg shrink-0 bg-slate-800"
                  />
                ) : (
                  <div className="w-12 h-16 lg:w-14 lg:h-20 rounded-lg bg-slate-800 flex items-center justify-center shrink-0">
                    {preview.content.type === 'tv' ? (
                      <Tv className="w-5 h-5 text-slate-500" />
                    ) : (
                      <Film className="w-5 h-5 text-slate-500" />
                    )}
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs lg:text-sm font-bold text-white truncate">{contentTitle}</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] lg:text-xs text-slate-400 tabular-nums">
                      {preview.content.type === 'tv'
                        ? `S${preview.playbackState?.seasonNumber || 1} E${preview.playbackState?.episodeNumber || 1}`
                        : `${preview.content.year || ''} Movie`.trim()}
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
                  <p className="text-[11px] font-mono text-emerald-400 truncate">
                    Server: {(preview.selectedServer || 'vidzen').toUpperCase()}
                  </p>
                </div>
              </div>
            )}

            {ageRestriction && !ageRestriction.allowed && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold text-rose-100">Blocked for ULTRA+ {ageRestriction.maxBand}</p>
                  <p className="text-[11px] text-rose-200/90 leading-relaxed">{ageRestriction.reason}</p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3 pt-4 border-t border-white/10">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 flex items-center justify-between gap-2">
                <span>Your Room Name</span>
                <span className="text-[11px] font-mono text-slate-400">{isGuest ? 'Guest Mode' : 'ULTRA+ Profile'}</span>
              </label>
              <input
                type="text"
                maxLength={48}
                value={displayName}
                onChange={(e) => onDisplayNameChange(e.target.value)}
                placeholder="Enter display name..."
                className="w-full min-h-[42px] lg:min-h-[44px] px-3.5 rounded-lg bg-black/70 border border-white/15 text-xs lg:text-sm text-white focus:outline-none focus:border-white/40"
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

            {preview.hasPassword && !hasInviteToken && (!isHost || Boolean(joinError && /password/i.test(joinError))) && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                  <span>Room Password Required</span>
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter room password..."
                  className="w-full min-h-[42px] lg:min-h-[44px] px-3.5 rounded-lg bg-black/70 border border-white/15 text-xs lg:text-sm text-white focus:outline-none focus:border-white/40"
                />
              </div>
            )}

            {hasInviteToken && (
              <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300 font-medium flex items-center gap-2">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>Personal invitation token attached</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Camera & Mic Check */}
        <div data-tv-zone="wp-prejoin-av" className="lg:col-span-7 p-5 sm:p-6 lg:p-8 xl:p-9 flex flex-col justify-between gap-4 lg:gap-6 min-w-0">
          <div className="space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm lg:text-base font-bold text-white flex items-center gap-2">
                <Settings className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Audio &amp; Camera Preview</span>
              </h3>
              <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0">Off by default</span>
            </div>

            <div className="relative aspect-video w-full max-h-[300px] lg:max-h-[420px] xl:max-h-[480px] 2xl:max-h-[560px] rounded-xl bg-black border border-white/10 overflow-hidden flex items-center justify-center">
              {isCameraOn ? (
                <video ref={videoPreviewRef} autoPlay playsInline muted className="w-full h-full object-cover -scale-x-100" />
              ) : (
                <div className="flex flex-col items-center gap-2.5 p-4 text-center">
                  <WatchPartyAvatar name={displayName || 'Viewer'} avatar={avatar} size="xl" />
                  <p className="text-xs lg:text-sm font-semibold text-slate-200">{displayName || 'Viewer'}</p>
                  <p className="text-[11px] lg:text-xs text-slate-500 max-w-xs">
                    Camera Off · Enable below to preview video before joining
                  </p>
                </div>
              )}
            </div>

            {previewError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{previewError}</span>
              </div>
            )}

            {joinError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs">
                {joinError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 min-w-0">
                <button
                  type="button"
                  onClick={handleToggleMic}
                  className={`w-full min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between whitespace-nowrap shrink-0 cursor-pointer ${
                    isMicOn
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.08]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {isMicOn ? <Mic className="w-4 h-4 shrink-0" /> : <MicOff className="w-4 h-4 text-slate-400 shrink-0" />}
                    <span>{isMicOn ? 'Microphone On' : 'Microphone Off'}</span>
                  </span>
                </button>
                {availableDevices.audioInputs.length > 0 && (
                  <select
                    value={selectedAudioDevice}
                    onChange={(e) => setSelectedAudioDevice(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-black/60 border border-white/10 text-xs text-slate-300 truncate"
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
                  className={`w-full min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between whitespace-nowrap shrink-0 cursor-pointer ${
                    isCameraOn
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.08]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {isCameraOn ? <Video className="w-4 h-4 shrink-0" /> : <VideoOff className="w-4 h-4 text-slate-400 shrink-0" />}
                    <span>{isCameraOn ? 'Camera On' : 'Camera Off'}</span>
                  </span>
                </button>
                {availableDevices.videoInputs.length > 0 && (
                  <select
                    value={selectedVideoDevice}
                    onChange={(e) => setSelectedVideoDevice(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-black/60 border border-white/10 text-xs text-slate-300 truncate"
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

          <button
            type="button"
            disabled={isJoining || !displayName.trim() || Boolean(ageRestriction && !ageRestriction.allowed)}
            onClick={() =>
              onEnterRoom({
                displayName: displayName.trim(),
                password: password || undefined,
                isMicOn,
                isCameraOn,
                audioDeviceId: selectedAudioDevice || undefined,
                videoDeviceId: selectedVideoDevice || undefined
              })
            }
            className="w-full min-h-[46px] px-4 rounded-xl bg-white text-black hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>
              {ageRestriction && !ageRestriction.allowed
                ? `Blocked (${ageRestriction.maxBand} Limit)`
                : isJoining
                ? 'Entering Room...'
                : isHost
                ? 'Enter Watch Party as Host'
                : 'Join Watch Party'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
