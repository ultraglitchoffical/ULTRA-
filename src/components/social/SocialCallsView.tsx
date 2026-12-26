// ULTRA+ Social — 1:1 Voice & Video Calling (Real WebRTC + Authenticated Signaling)
// Requests microphone/camera ONLY after explicit user action.
// Honestly surfaces STUN-only beta / unconfigured TURN relay status.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Info, Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react';
import { SocialCallSession, SocialEffectiveStatus } from '../../types/social';
import { socialApi } from '../../services/socialApi';
import { useTheme } from '../../context/ThemeContext';

interface SocialCallsViewProps {
  currentUserId: string;
  callingInfra?: SocialEffectiveStatus['callingInfra'];
  initialCallee?: { userId: string; callType: 'voice' | 'video' } | null;
}

export const SocialCallsView: React.FC<SocialCallsViewProps> = ({ currentUserId, callingInfra, initialCallee }) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [calls, setCalls] = useState<SocialCallSession[]>([]);
  const [activeCall, setActiveCall] = useState<SocialCallSession | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const lastSignalIsoRef = useRef<string | undefined>(undefined);

  const cleanupMedia = useCallback(() => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    lastSignalIsoRef.current = undefined;
    setMuted(false);
    setCameraOn(false);
  }, []);

  const loadCalls = useCallback(async () => {
    try {
      setCalls(await socialApi.getCalls());
    } catch (err: any) {
      setError(err?.message || 'Unable to load call history.');
    }
  }, []);

  useEffect(() => {
    void loadCalls();
    return () => cleanupMedia();
  }, [loadCalls, cleanupMedia]);

  const initPeerConnection = async (call: SocialCallSession, isCaller: boolean) => {
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      throw new Error('Voice and video calling is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: call.callType === 'video'
    });
    localStreamRef.current = stream;
    setCameraOn(call.callType === 'video');
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;

    const iceServers = (callingInfra?.stunServers || ['stun:stun.l.google.com:19302']).map((urls) => ({ urls }));
    const pc = new RTCPeerConnection({ iceServers });
    pcRef.current = pc;

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    pc.ontrack = (ev) => {
      if (remoteVideoRef.current && ev.streams[0]) {
        remoteVideoRef.current.srcObject = ev.streams[0];
      }
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        void socialApi.sendCallSignal(call.id, 'ice', ev.candidate.toJSON() as Record<string, unknown>);
      }
    };

    if (isCaller) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await socialApi.sendCallSignal(call.id, 'offer', { type: offer.type, sdp: offer.sdp });
    }
  };

  const handleStartCall = useCallback(async (calleeId: string, callType: 'voice' | 'video') => {
    setError(null);
    setStatusNote(null);
    try {
      const session = await socialApi.startCall(calleeId, callType);
      setActiveCall(session);
      await initPeerConnection(session, true);
      setStatusNote('Ringing...');
      void loadCalls();
    } catch (err: any) {
      cleanupMedia();
      setError(err?.message || 'Unable to start call.');
    }
  }, [loadCalls, cleanupMedia, callingInfra]);

  useEffect(() => {
    if (initialCallee?.userId) {
      void handleStartCall(initialCallee.userId, initialCallee.callType);
    }
  }, [initialCallee, handleStartCall]);

  const handleAccept = async (call: SocialCallSession) => {
    setError(null);
    try {
      const updated = await socialApi.updateCallState(call.id, 'accept');
      setActiveCall(updated);
      await initPeerConnection(updated, false);
      setStatusNote('Connecting...');
      void loadCalls();
    } catch (err: any) {
      cleanupMedia();
      setError(err?.message || 'Unable to accept call.');
    }
  };

  const handleEnd = async (call: SocialCallSession, action: 'decline' | 'end') => {
    try {
      await socialApi.updateCallState(call.id, action);
    } catch {
      // ignore
    } finally {
      cleanupMedia();
      setActiveCall(null);
      setStatusNote(null);
      void loadCalls();
    }
  };

  // Poll authenticated signaling channel while a call is active
  useEffect(() => {
    if (!activeCall) return;
    const interval = setInterval(async () => {
      try {
        const signals = await socialApi.getCallSignals(activeCall.id, lastSignalIsoRef.current);
        for (const sig of signals) {
          lastSignalIsoRef.current = sig.createdAt;
          if (sig.senderId === currentUserId || !pcRef.current) continue;
          if (sig.signalType === 'offer') {
            await pcRef.current.setRemoteDescription(sig.payload as any);
            const answer = await pcRef.current.createAnswer();
            await pcRef.current.setLocalDescription(answer);
            await socialApi.sendCallSignal(activeCall.id, 'answer', { type: answer.type, sdp: answer.sdp });
            setStatusNote('Connected');
          } else if (sig.signalType === 'answer') {
            await pcRef.current.setRemoteDescription(sig.payload as any);
            setStatusNote('Connected');
          } else if (sig.signalType === 'ice') {
            await pcRef.current.addIceCandidate(sig.payload as any);
          }
        }
      } catch {
        // non-blocking poll
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [activeCall, currentUserId]);

  const toggleMute = () => {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !next; });
    setMuted(next);
  };

  const toggleCamera = () => {
    const next = !cameraOn;
    localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = next; });
    setCameraOn(next);
  };

  const cardCls = isLight ? 'bg-white border border-black/10 text-black' : 'bg-[#0C0F15] border border-white/10 text-white';
  const mutedCls = isLight ? 'text-black/60' : 'text-zinc-400';

  return (
    <div className="space-y-4">
      {callingInfra && (
        <div className={`rounded-xl px-4 py-3 text-xs flex items-start gap-2.5 border ${isLight ? 'bg-neutral-50 border-black/10 text-black/80' : 'bg-white/[0.03] border-white/10 text-zinc-300'}`}>
          <Info className="w-4 h-4 mt-0.5 shrink-0" />
          <p>{callingInfra.notice}</p>
        </div>
      )}

      {activeCall && (
        <div className={`rounded-2xl p-5 border ${isLight ? 'bg-neutral-950 text-white border-black' : 'bg-[#090B10] text-white border-white/20'}`}>
          <p className="text-xs text-zinc-400 mb-1 uppercase tracking-wider">
            {activeCall.callType} call · {statusNote || activeCall.status}
          </p>
          <p className="text-base font-semibold mb-4">
            @{activeCall.callerId === currentUserId ? activeCall.callee.handle : activeCall.caller.handle}
          </p>

          {activeCall.callType === 'video' && (
            <div className="grid sm:grid-cols-2 gap-3 mb-4">
              <video ref={remoteVideoRef} autoPlay playsInline className="w-full aspect-video rounded-xl bg-black object-cover" />
              <video ref={localVideoRef} autoPlay playsInline muted className="w-full aspect-video rounded-xl bg-zinc-900 object-cover" />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={toggleMute} className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-xl text-xs border border-white/20 hover:bg-white/10 cursor-pointer">
              {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{muted ? 'Unmute' : 'Mute'}</span>
            </button>
            {activeCall.callType === 'video' && (
              <button type="button" onClick={toggleCamera} className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-xl text-xs border border-white/20 hover:bg-white/10 cursor-pointer">
                {cameraOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                <span>{cameraOn ? 'Camera off' : 'Camera on'}</span>
              </button>
            )}
            <button type="button" onClick={() => handleEnd(activeCall, 'end')} className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 cursor-pointer">
              <PhoneOff className="w-4 h-4" />
              <span>End call</span>
            </button>
          </div>
        </div>
      )}

      {error && <p className="text-xs text-rose-400">{error}</p>}

      <div className={`rounded-2xl p-5 ${cardCls}`}>
        <h3 className="text-sm font-semibold mb-3">Recent calls</h3>
        {calls.length === 0 ? (
          <p className={`text-xs ${mutedCls}`}>No calls yet. Open a member profile to place a voice or video call if their privacy settings allow it.</p>
        ) : (
          <div className="divide-y divide-white/10">
            {calls.map((c) => {
              const isIncoming = c.calleeId === currentUserId;
              const other = isIncoming ? c.caller : c.callee;
              return (
                <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">@{other.handle}</p>
                    <p className={`text-xs tabular-nums ${mutedCls}`}>
                      {isIncoming ? 'Incoming' : 'Outgoing'} · {c.callType} · {c.status}{c.durationSeconds > 0 ? ` · ${c.durationSeconds}s` : ''}
                    </p>
                  </div>
                  {isIncoming && c.status === 'ringing' && !activeCall && (
                    <div className="flex gap-2">
                      <button type="button" onClick={() => handleAccept(c)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white cursor-pointer">
                        <Phone className="w-3.5 h-3.5" />
                        <span>Accept</span>
                      </button>
                      <button type="button" onClick={() => handleEnd(c, 'decline')} className="px-3 py-1.5 rounded-lg text-xs border border-white/15 cursor-pointer">Decline</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
