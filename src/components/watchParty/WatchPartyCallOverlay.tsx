// ULTRA+ Watch Party 2.0 Live Voice, Video & Screen-Sharing Call Section
// Discord-Inspired Colored Tile Grid, Paginated for 1,000-Participant Scale & Responsive Desktop/Mobile Dock

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  MessageSquare,
  Volume2,
  VolumeX,
  PhoneOff,
  Crown,
  ShieldCheck,
  ShieldAlert,
  Search,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  UserPlus,
  Users,
  Signal
} from 'lucide-react';
import { watchPartyWebRTC, ParticipantMediaState } from '../../services/watchPartyWebRTC';
import { WatchPartyParticipant } from '../../types/watchParty';
import { WatchPartyAvatar, getParticipantTileTone } from '../ui/WatchPartyAvatar';

interface WatchPartyCallOverlayProps {
  partyId: string;
  memberId: string;
  memberName: string;
  memberAvatar?: string;
  participants: WatchPartyParticipant[];
  maxParticipants?: number;
  micAllowedByHost?: boolean;
  cameraAllowedByHost?: boolean;
  unreadChatCount?: number;
  expanded?: boolean;
  onToggleExpand?: () => void;
  onOpenChat?: () => void;
  onOpenInvite?: () => void;
  onLeaveCall?: () => void;
}

function formatCallDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const WatchPartyCallOverlay: React.FC<WatchPartyCallOverlayProps> = ({
  partyId,
  memberId,
  participants,
  maxParticipants = 12,
  micAllowedByHost = true,
  cameraAllowedByHost = true,
  unreadChatCount = 0,
  expanded = false,
  onToggleExpand,
  onOpenChat,
  onOpenInvite,
  onLeaveCall
}) => {
  const [mediaStates, setMediaStates] = useState<Map<string, ParticipantMediaState>>(new Map());
  const [isMicOn, setIsMicOn] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [tileSearch, setTileSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const supportsScreenShare =
    typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function';

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [partyId]);

  useEffect(() => {
    let active = true;
    watchPartyWebRTC
      .initRoom(partyId, memberId)
      .then(() => {
        if (!active) return;
        watchPartyWebRTC.applyHostPermissions(micAllowedByHost, cameraAllowedByHost);
        watchPartyWebRTC.syncParticipants(participants);
      })
      .catch(() => {});

    const unsubscribe = watchPartyWebRTC.subscribeState((states) => {
      setMediaStates(states);
      const local = watchPartyWebRTC.getLocalState();
      setIsMicOn(local.isMicOn);
      setIsCameraOn(local.isCameraOn);
      setIsScreenSharing(local.isScreenSharing);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [partyId, memberId]);

  useEffect(() => {
    watchPartyWebRTC.applyHostPermissions(micAllowedByHost, cameraAllowedByHost);
  }, [micAllowedByHost, cameraAllowedByHost]);

  useEffect(() => {
    watchPartyWebRTC.syncParticipants(participants);
  }, [participants]);

  const handleToggleMic = async () => {
    setErrorMessage(null);
    if (isMicOn) {
      watchPartyWebRTC.disableMicrophone();
      setIsMicOn(false);
    } else {
      try {
        await watchPartyWebRTC.enableMicrophone();
        setIsMicOn(true);
      } catch (err: any) {
        setErrorMessage(err?.message || 'Microphone access denied.');
      }
    }
  };

  const handleToggleCamera = async () => {
    setErrorMessage(null);
    if (isCameraOn) {
      watchPartyWebRTC.disableCamera();
      setIsCameraOn(false);
    } else {
      try {
        await watchPartyWebRTC.enableCamera();
        setIsCameraOn(true);
      } catch (err: any) {
        setErrorMessage(err?.message || 'Camera access denied.');
      }
    }
  };

  const handleToggleScreenShare = async () => {
    setErrorMessage(null);
    if (isScreenSharing) {
      watchPartyWebRTC.stopScreenShare();
      setIsScreenSharing(false);
    } else {
      try {
        await watchPartyWebRTC.startScreenShare();
        setIsScreenSharing(true);
      } catch (err: any) {
        setErrorMessage(err?.message || 'Screen sharing cancelled or blocked.');
      }
    }
  };

  const orderedParticipants = useMemo(() => {
    const query = tileSearch.trim().toLowerCase();
    const filtered = query
      ? participants.filter((p) => (p.name || '').toLowerCase().includes(query))
      : participants;

    return [...filtered].sort((a, b) => {
      const sa = mediaStates.get(a.id);
      const sb = mediaStates.get(b.id);
      const score = (p: WatchPartyParticipant, s?: ParticipantMediaState) => {
        let v = 0;
        if (s?.isScreenSharing || p.isScreenSharing) v += 500;
        if (s?.isCameraOn || p.isCameraOn) v += 200;
        if (s?.isSpeaking) v += 150;
        if (p.id === memberId) v += 90;
        if (p.isHost) v += 60;
        if (p.isCoHost) v += 40;
        if (s ? !s.isMuted : !p.isMuted) v += 20;
        return v;
      };
      return score(b, sb) - score(a, sa);
    });
  }, [participants, mediaStates, tileSearch, memberId]);

  const pageSize = expanded ? 12 : 9;
  const totalPages = Math.max(1, Math.ceil(orderedParticipants.length / pageSize));
  const safePage = Math.min(currentPage, totalPages - 1);
  const visibleParticipants = useMemo(() => {
    const start = safePage * pageSize;
    return orderedParticipants.slice(start, start + pageSize);
  }, [orderedParticipants, safePage, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages - 1) {
      setCurrentPage(Math.max(0, totalPages - 1));
    }
  }, [currentPage, totalPages]);

  const { hasTurn, maxRecommendedMeshPeers } = watchPartyWebRTC.getMeshCapabilities();
  const exceedsMesh = participants.length > maxRecommendedMeshPeers;

  const participantSummaryText = useMemo(() => {
    const names = orderedParticipants.slice(0, 5).map((p) => (p.id === memberId ? 'You' : p.name));
    if (orderedParticipants.length > 5) {
      return `${names.join(', ')} +${(orderedParticipants.length - 5).toLocaleString()} more`;
    }
    return names.join(', ') || 'Live Call Room';
  }, [orderedParticipants, memberId]);

  return (
    <div className="flex flex-col w-full h-full min-h-0 bg-[#0A0C12] overflow-hidden">
      {/* Discord-Style Top Call Header */}
      <div data-tv-zone="wp-call-header" className="px-3 sm:px-4 py-2.5 bg-[#0D1017] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <Users className="w-4 h-4 text-slate-300 shrink-0" />
          <span className="text-xs sm:text-sm font-bold text-white truncate max-w-[260px] sm:max-w-[380px]">
            {participantSummaryText}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400 tabular-nums shrink-0">
            <Signal className="w-3.5 h-3.5" />
            <span>{formatCallDuration(elapsedSeconds)}</span>
          </span>
          <span className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[11px] font-mono text-slate-200 tabular-nums shrink-0">
            {participants.length.toLocaleString()} / {Math.max(maxParticipants, participants.length).toLocaleString()}
          </span>
          {exceedsMesh && (
            <span
              className="hidden xl:inline-block text-[10px] font-mono text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded shrink-0"
              title={`Browser mesh connects up to ${maxRecommendedMeshPeers} active camera/speaker peers (${hasTurn ? 'STUN+TURN' : 'STUN'})`}
            >
              Active-Peer Window ({maxRecommendedMeshPeers})
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {participants.length > 6 && (
            <div className="relative hidden sm:block">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tileSearch}
                onChange={(e) => {
                  setTileSearch(e.target.value);
                  setCurrentPage(0);
                }}
                placeholder="Find caller..."
                className="w-32 lg:w-40 min-h-[30px] pl-8 pr-2 rounded-lg bg-black/60 border border-white/10 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-white/30"
              />
            </div>
          )}

          {onOpenInvite && (
            <button
              type="button"
              onClick={onOpenInvite}
              title="Copy Invite Link"
              aria-label="Copy Invite Link"
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-slate-200 cursor-pointer shrink-0"
            >
              <UserPlus className="w-4 h-4" />
            </button>
          )}

          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              title={expanded ? 'Compact Call View' : 'Expand Call Grid'}
              aria-label={expanded ? 'Compact Call View' : 'Expand Call Grid'}
              className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-slate-200 cursor-pointer shrink-0"
            >
              {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div data-tv-zone="wp-call-error" className="mx-3 mt-2 px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />
            <span className="truncate">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-slate-300 hover:text-white text-xs shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Participant Grid — Colored Tiles Matching Desktop & Mobile References */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2.5 sm:p-3">
        {visibleParticipants.length === 0 ? (
          <div className="h-full min-h-[120px] flex items-center justify-center text-xs text-slate-500">
            No matching participants in this call.
          </div>
        ) : (
          <div
            className={`grid gap-2 sm:gap-2.5 ${
              expanded
                ? 'grid-cols-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4'
                : 'grid-cols-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5'
            }`}
          >
            {visibleParticipants.map((participant, idx) => {
              const fallbackState: ParticipantMediaState = {
                participantId: participant.id,
                name: participant.name,
                avatar: participant.avatar,
                isMuted: participant.isMuted ?? true,
                isCameraOn: participant.isCameraOn ?? false,
                isScreenSharing: participant.isScreenSharing ?? false,
                isSpeaking: participant.isSpeaking ?? false,
                micAllowedByHost: participant.micAllowedByHost ?? true,
                cameraAllowedByHost: participant.cameraAllowedByHost ?? true
              };
              const tileState = mediaStates.get(participant.id) || fallbackState;

              return (
                <DiscordStyleParticipantTile
                  key={participant.id}
                  participant={participant}
                  state={tileState}
                  index={safePage * pageSize + idx}
                  isSelf={participant.id === memberId}
                  isDeafened={isDeafened}
                  expanded={expanded}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination Bar when > 1 page (supports 1,000-person rooms smoothly) */}
      {totalPages > 1 && (
        <div data-tv-zone="wp-call-pagination" className="px-3 py-1.5 bg-[#0D1017] border-t border-white/10 flex items-center justify-between text-[11px] text-slate-300 shrink-0">
          <button
            type="button"
            disabled={safePage <= 0}
            onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
            className="px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 flex items-center gap-1 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>
          <span className="font-mono tabular-nums">
            Page {safePage + 1} / {totalPages} ({orderedParticipants.length.toLocaleString()} callers)
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => setCurrentPage((p) => Math.min(totalPages - 1, p + 1))}
            className="px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 flex items-center gap-1 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Discord-Style Floating Pill Bottom Call Control Bar */}
      <div data-tv-zone="wp-call-dock" className="px-3 py-2.5 bg-[#0A0C12] border-t border-white/10 flex items-center justify-center shrink-0">
        <div className="inline-flex items-center justify-center gap-2 sm:gap-2.5 px-3 py-1.5 rounded-full sm:rounded-2xl bg-[#151821] border border-white/10 shadow-xl">
          {/* Camera Toggle */}
          <button
            type="button"
            onClick={handleToggleCamera}
            disabled={!cameraAllowedByHost}
            title={!cameraAllowedByHost ? 'Camera disabled by host' : isCameraOn ? 'Turn off camera' : 'Turn on camera'}
            aria-label={isCameraOn ? 'Turn off camera' : 'Turn on camera'}
            className={`min-w-[44px] min-h-[44px] sm:min-h-[40px] sm:px-3.5 rounded-full sm:rounded-xl flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              isCameraOn
                ? 'bg-white text-black hover:bg-slate-200'
                : 'bg-[#262A36] hover:bg-[#313646] text-white'
            }`}
          >
            {isCameraOn ? <Video className="w-4 h-4 shrink-0" /> : <VideoOff className="w-4 h-4 shrink-0" />}
            <span className="hidden md:inline">{isCameraOn ? 'Cam On' : 'Cam Off'}</span>
          </button>

          {/* Microphone Toggle */}
          <button
            type="button"
            onClick={handleToggleMic}
            disabled={!micAllowedByHost}
            title={!micAllowedByHost ? 'Microphone muted by host' : isMicOn ? 'Mute microphone' : 'Unmute microphone'}
            aria-label={isMicOn ? 'Mute microphone' : 'Unmute microphone'}
            className={`min-w-[44px] min-h-[44px] sm:min-h-[40px] sm:px-3.5 rounded-full sm:rounded-xl flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              isMicOn
                ? 'bg-white text-black hover:bg-slate-200'
                : 'bg-[#262A36] hover:bg-[#313646] text-white'
            }`}
          >
            {isMicOn ? <Mic className="w-4 h-4 shrink-0" /> : <MicOff className="w-4 h-4 text-[#F23F42] shrink-0" />}
            <span className="hidden md:inline">{isMicOn ? 'Mic On' : 'Muted'}</span>
          </button>

          {/* Screen Share Toggle */}
          {supportsScreenShare && (
            <button
              type="button"
              onClick={handleToggleScreenShare}
              disabled={!cameraAllowedByHost}
              title={isScreenSharing ? 'Stop sharing screen' : 'Share screen'}
              aria-label={isScreenSharing ? 'Stop sharing screen' : 'Share screen'}
              className={`min-w-[44px] min-h-[44px] sm:min-h-[40px] sm:px-3.5 rounded-full sm:rounded-xl flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                isScreenSharing
                  ? 'bg-emerald-500 text-black hover:bg-emerald-400'
                  : 'bg-[#262A36] hover:bg-[#313646] text-white'
              }`}
            >
              <MonitorUp className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">{isScreenSharing ? 'Sharing' : 'Share'}</span>
            </button>
          )}

          {/* Chat Quick Jump with Unread Indicator */}
          {onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              title="Open room chat"
              aria-label="Open room chat"
              className="relative min-w-[44px] min-h-[44px] sm:min-h-[40px] sm:px-3.5 rounded-full sm:rounded-xl bg-[#262A36] hover:bg-[#313646] text-white flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Chat</span>
              {unreadChatCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadChatCount > 99 ? '99+' : unreadChatCount}
                </span>
              )}
            </button>
          )}

          {/* Call Audio / Speaker Mute */}
          <button
            type="button"
            onClick={() => setIsDeafened((v) => !v)}
            title={isDeafened ? 'Unmute incoming call audio' : 'Mute incoming call audio'}
            aria-label={isDeafened ? 'Unmute call audio' : 'Mute call audio'}
            className={`min-w-[44px] min-h-[44px] sm:min-h-[40px] sm:px-3 rounded-full sm:rounded-xl flex items-center justify-center text-xs font-semibold transition-colors cursor-pointer ${
              isDeafened
                ? 'bg-rose-500/20 border border-rose-500/40 text-rose-300'
                : 'bg-white text-black hover:bg-slate-200'
            }`}
          >
            {isDeafened ? <VolumeX className="w-4 h-4 shrink-0" /> : <Volume2 className="w-4 h-4 shrink-0" />}
          </button>

          {/* Leave Room / Hang Up */}
          {onLeaveCall && (
            <button
              type="button"
              onClick={onLeaveCall}
              title="Leave Watch Party"
              aria-label="Leave Watch Party"
              className="min-w-[44px] min-h-[44px] sm:min-h-[40px] sm:px-5 rounded-full sm:rounded-xl bg-[#DA373C] hover:bg-[#b82b30] text-white flex items-center justify-center gap-1.5 text-xs font-bold transition-colors cursor-pointer shadow-lg"
            >
              <PhoneOff className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Leave</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface DiscordStyleParticipantTileProps {
  participant: WatchPartyParticipant;
  state: ParticipantMediaState;
  index: number;
  isSelf: boolean;
  isDeafened: boolean;
  expanded?: boolean;
}

const DiscordStyleParticipantTile: React.FC<DiscordStyleParticipantTileProps> = ({
  participant,
  state,
  index,
  isSelf,
  isDeafened,
  expanded
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  const safeName = participant.name || state.name || 'Viewer';
  const tone = getParticipantTileTone(participant.id, index);
  const isVideoActive = Boolean(state.isCameraOn || state.isScreenSharing);
  const hasVideoTrack =
    isVideoActive &&
    Boolean(state.stream) &&
    typeof state.stream?.getVideoTracks === 'function' &&
    state.stream.getVideoTracks().length > 0;

  useEffect(() => {
    if (videoRef.current && state.stream && isVideoActive) {
      videoRef.current.srcObject = state.stream;
    }
  }, [state.stream, isVideoActive]);

  useEffect(() => {
    if (!isSelf && audioRef.current && state.stream) {
      audioRef.current.srcObject = state.stream;
      audioRef.current.muted = isDeafened;
      audioRef.current.play().catch(() => {});
    }
  }, [isSelf, state.stream, isDeafened]);

  const activeSpeakerRing = state.isSpeaking && !state.isMuted;

  return (
    <div
      className={`relative rounded-xl sm:rounded-2xl overflow-hidden flex items-center justify-center transition-all ${
        expanded ? 'min-h-[124px] sm:aspect-video' : 'aspect-[4/5] sm:aspect-video'
      } ${hasVideoTrack ? 'bg-black' : tone.bg} ${
        activeSpeakerRing
          ? 'ring-2 ring-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.45)]'
          : 'ring-1 ring-white/10'
      }`}
    >
      {/* Remote Peer WebRTC Audio Playback */}
      {!isSelf && state.stream && <audio ref={audioRef} autoPlay playsInline muted={isDeafened} className="hidden" />}

      {/* Top-Right Status Badges (Host / Mod / Screen Share) */}
      <div className="absolute top-1.5 right-1.5 z-10 flex items-center gap-1">
        {state.isScreenSharing && (
          <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-black text-[9px] font-bold uppercase tracking-wide flex items-center gap-0.5 shadow">
            <MonitorUp className="w-2.5 h-2.5" />
            <span className="hidden sm:inline">Live</span>
          </span>
        )}
        {participant.isHost && (
          <span
            title="Room Host"
            className="p-1 rounded-md bg-black/65 text-amber-300 border border-amber-400/30"
          >
            <Crown className="w-3 h-3" />
          </span>
        )}
        {!participant.isHost && participant.isCoHost && (
          <span
            title="Moderator"
            className="p-1 rounded-md bg-black/65 text-sky-300 border border-sky-400/30"
          >
            <ShieldCheck className="w-3 h-3" />
          </span>
        )}
      </div>

      {/* Main Avatar or Live Camera/Screen Stream */}
      {hasVideoTrack ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full ${state.isScreenSharing ? 'object-contain bg-black' : 'object-cover'} ${
            isSelf && !state.isScreenSharing ? '-scale-x-100' : ''
          }`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center p-2">
          <WatchPartyAvatar
            name={safeName}
            avatar={participant.avatar || state.avatar}
            seed={participant.id}
            size={expanded ? 'xl' : 'lg'}
            className={activeSpeakerRing ? 'ring-2 ring-emerald-300' : ''}
          />
        </div>
      )}

      {/* Bottom-Left Translucent Name Pill + Red Muted Indicator */}
      <div className="absolute bottom-1.5 left-1.5 right-1.5 z-10 flex items-center justify-between gap-1 pointer-events-none">
        <div className="inline-flex items-center gap-1.5 max-w-full px-2 py-0.5 rounded-lg bg-black/65 backdrop-blur-sm text-[11px] font-semibold text-white shadow">
          {state.isMuted ? (
            <MicOff className="w-3 h-3 text-[#F23F42] shrink-0" />
          ) : (
            <Mic className={`w-3 h-3 shrink-0 ${state.isSpeaking ? 'text-emerald-400 animate-pulse' : 'text-slate-200'}`} />
          )}
          <span className="truncate">{isSelf ? 'You' : safeName}</span>
        </div>
      </div>
    </div>
  );
};
