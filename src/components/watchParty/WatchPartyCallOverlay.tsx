// ULTRA+ Watch Party WebRTC Voice & Video Call Overlay

import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Video, VideoOff, ShieldAlert, User, Volume2, Wifi, WifiOff } from 'lucide-react';
import { watchPartyWebRTC, ParticipantMediaState } from '../../services/watchPartyWebRTC';
import { WatchPartyParticipant } from '../../types/watchParty';

interface WatchPartyCallOverlayProps {
  partyId: string;
  memberId: string;
  memberName: string;
  memberAvatar?: string;
  participants: WatchPartyParticipant[];
  micAllowedByHost?: boolean;
  cameraAllowedByHost?: boolean;
}

export const WatchPartyCallOverlay: React.FC<WatchPartyCallOverlayProps> = ({
  partyId,
  memberId,
  participants,
  micAllowedByHost = true,
  cameraAllowedByHost = true
}) => {
  const [mediaStates, setMediaStates] = useState<Map<string, ParticipantMediaState>>(new Map());
  const [isMicOn, setIsMicOn] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  const { hasTurn, maxRecommendedMeshPeers } = watchPartyWebRTC.getMeshCapabilities();
  const activeTiles = Array.from(mediaStates.values()).filter(
    (s) => s.participantId === memberId || participants.some((p) => p.id === s.participantId)
  );
  const exceedsMeshLimit = participants.length > maxRecommendedMeshPeers;

  return (
    <div className="space-y-2">
      <div className="bg-[#0C0F16] border border-white/10 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-200 min-w-0">
          <Volume2 className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="font-semibold text-white truncate">Voice &amp; Camera Mesh</span>
          <span className="text-[11px] font-mono text-slate-400 hidden sm:inline whitespace-nowrap">
            · {hasTurn ? 'STUN + TURN' : 'STUN Direct'}
          </span>
          {exceedsMeshLimit && (
            <span className="text-[11px] text-amber-300 hidden md:inline whitespace-nowrap">
              · Mesh capped at {maxRecommendedMeshPeers} peers
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleMic}
            disabled={!micAllowedByHost}
            className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
              !micAllowedByHost
                ? 'bg-slate-900 text-slate-500 border-white/5 cursor-not-allowed'
                : isMicOn
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-white'
            }`}
            title={!micAllowedByHost ? 'Microphone disabled by host' : isMicOn ? 'Mute Microphone' : 'Unmute Microphone'}
          >
            {isMicOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5 text-slate-400" />}
            <span>{isMicOn ? 'Mic On' : !micAllowedByHost ? 'Mic Locked' : 'Mic Off'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleCamera}
            disabled={!cameraAllowedByHost}
            className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
              !cameraAllowedByHost
                ? 'bg-slate-900 text-slate-500 border-white/5 cursor-not-allowed'
                : isCameraOn
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-white'
            }`}
            title={!cameraAllowedByHost ? 'Camera disabled by host' : isCameraOn ? 'Turn Off Camera' : 'Turn On Camera'}
          >
            {isCameraOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5 text-slate-400" />}
            <span>{isCameraOn ? 'Cam On' : !cameraAllowedByHost ? 'Cam Locked' : 'Cam Off'}</span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />
            <span className="truncate">{errorMessage}</span>
          </div>
          <button type="button" onClick={() => setErrorMessage(null)} className="text-slate-300 hover:text-white text-xs shrink-0 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {activeTiles.length > 0 && (
        <div className="max-h-[155px] lg:max-h-[190px] xl:max-h-[220px] 2xl:max-h-[260px] overflow-y-auto custom-scrollbar pr-0.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2.5">
          {activeTiles.map((tile) => {
            const matched = participants.find((p) => p.id === tile.participantId);
            return (
              <ParticipantTile
                key={tile.participantId}
                state={tile}
                isSelf={tile.participantId === memberId}
                displayName={matched?.name || tile.name || 'Viewer'}
                avatarUrl={matched?.avatar || tile.avatar}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

interface ParticipantTileProps {
  state: ParticipantMediaState;
  isSelf: boolean;
  displayName: string;
  avatarUrl?: string;
}

const ParticipantTile: React.FC<ParticipantTileProps> = ({ state, isSelf, displayName, avatarUrl }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const safeName = displayName || 'Viewer';
  const hasVideoTrack =
    Boolean(state.isCameraOn) &&
    Boolean(state.stream) &&
    typeof state.stream?.getVideoTracks === 'function' &&
    state.stream.getVideoTracks().length > 0;

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  useEffect(() => {
    if (videoRef.current && state.stream && state.isCameraOn) {
      videoRef.current.srcObject = state.stream;
    }
  }, [state.stream, state.isCameraOn]);

  useEffect(() => {
    if (!isSelf && audioRef.current && state.stream) {
      audioRef.current.srcObject = state.stream;
      audioRef.current.play().catch(() => {});
    }
  }, [isSelf, state.stream]);

  return (
    <div
      className={`relative aspect-video rounded-xl bg-[#07090E] border overflow-hidden flex items-center justify-center ${
        state.isSpeaking
          ? 'border-emerald-400 ring-1 ring-emerald-400/50'
          : 'border-white/10'
      }`}
    >
      {/* Hidden audio output for remote peers so WebRTC voice actually plays */}
      {!isSelf && state.stream && <audio ref={audioRef} autoPlay playsInline className="hidden" />}

      {hasVideoTrack ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${isSelf ? '-scale-x-100' : ''}`}
        />
      ) : (
        <div className="w-9 h-9 rounded-full bg-white/10 border border-white/15 overflow-hidden flex items-center justify-center text-xs font-semibold text-white">
          {avatarUrl && !avatarFailed ? (
            <img
              src={avatarUrl}
              alt={safeName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            safeName.charAt(0).toUpperCase() || <User className="w-4 h-4 text-slate-300" />
          )}
        </div>
      )}

      <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between px-2 py-0.5 rounded-md bg-black/75 border border-white/10 text-[11px] text-white">
        <span className="truncate font-medium">
          {safeName}
          {isSelf ? ' (You)' : ''}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {!isSelf && state.iceState === 'failed' && <WifiOff className="w-3 h-3 text-rose-400" />}
          {!isSelf && state.iceState === 'connected' && <Wifi className="w-3 h-3 text-emerald-400" />}
          {state.isMuted ? (
            <MicOff className="w-3 h-3 text-slate-400" />
          ) : (
            <Mic className="w-3 h-3 text-emerald-400" />
          )}
        </div>
      </div>
    </div>
  );
};
