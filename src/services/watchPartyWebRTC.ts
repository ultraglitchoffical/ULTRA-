// ULTRA+ Watch Party WebRTC Mesh Voice & Video Engine
// Runs directed Offer/Answer/ICE signaling through our independent Socket.IO backend
// Implements Perfect Negotiation glare handling, dynamic STUN/TURN ICE loading, real audio RMS detection, and honest device error handling

import { watchPartySocketClient } from './watchPartySocketClient';
import { watchPartyService } from './watchPartyService';
import { WatchPartyParticipant } from '../types/watchParty';

export interface DeviceInfo {
  deviceId: string;
  label: string;
}

export type PeerIceStatus = 'new' | 'checking' | 'connected' | 'disconnected' | 'failed';

export interface ParticipantMediaState {
  participantId: string;
  name?: string;
  avatar?: string;
  isMuted: boolean;
  isCameraOn: boolean;
  isScreenSharing?: boolean;
  isSpeaking: boolean;
  stream?: MediaStream;
  micAllowedByHost?: boolean;
  cameraAllowedByHost?: boolean;
  iceState?: PeerIceStatus;
}

export type MediaStateCallback = (states: Map<string, ParticipantMediaState>) => void;

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
];

interface PeerContext {
  pc: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  iceState: PeerIceStatus;
}

export class WatchPartyWebRTCService {
  private localStream: MediaStream | null = null;
  private peers: Map<string, PeerContext> = new Map();
  private remoteStreams: Map<string, MediaStream> = new Map();
  private mediaStates: Map<string, ParticipantMediaState> = new Map();

  private audioContext: AudioContext | null = null;
  private audioSource: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private audioAnimFrame: number | null = null;

  private roomId: string | null = null;
  private participantId: string | null = null;
  private iceServers: RTCIceServer[] = DEFAULT_ICE_SERVERS;
  private hasTurnServer = false;
  private maxRecommendedMeshPeers = 6;

  private stateChangeCallbacks: Set<MediaStateCallback> = new Set();

  private micAllowedByHost = true;
  private cameraAllowedByHost = true;
  private isMicOn = false;
  private isCameraOn = false;
  private isScreenSharing = false;
  private activeAudioDeviceId = '';
  private activeVideoDeviceId = '';
  private listenersAttached = false;

  async getAvailableDevices(): Promise<{ audioInputs: DeviceInfo[]; videoInputs: DeviceInfo[] }> {
    if (typeof window === 'undefined' || !navigator.mediaDevices) {
      return { audioInputs: [], videoInputs: [] };
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs: DeviceInfo[] = [];
      const videoInputs: DeviceInfo[] = [];

      devices.forEach((d) => {
        if (d.kind === 'audioinput') {
          audioInputs.push({ deviceId: d.deviceId, label: d.label || `Microphone ${audioInputs.length + 1}` });
        } else if (d.kind === 'videoinput') {
          videoInputs.push({ deviceId: d.deviceId, label: d.label || `Camera ${videoInputs.length + 1}` });
        }
      });

      return { audioInputs, videoInputs };
    } catch {
      return { audioInputs: [], videoInputs: [] };
    }
  }

  async initRoom(roomId: string, participantId: string): Promise<void> {
    if (this.roomId === roomId && this.participantId === participantId && this.listenersAttached) {
      return;
    }

    this.roomId = roomId;
    this.participantId = participantId;

    const iceConfig = await watchPartyService.getIceServers(participantId);
    if (Array.isArray(iceConfig.iceServers) && iceConfig.iceServers.length > 0) {
      this.iceServers = iceConfig.iceServers;
    }
    this.hasTurnServer = Boolean(iceConfig.hasTurn);
    this.maxRecommendedMeshPeers = iceConfig.maxRecommendedMeshPeers || 6;

    this.attachSocketListeners();
    this.updateLocalMediaState(false);
    this.broadcastMediaState(false);
  }

  private onOffer = async (payload: { roomId: string; fromParticipantId: string; targetParticipantId: string; sdp: RTCSessionDescriptionInit }) => {
    if (!this.roomId || payload.roomId !== this.roomId || payload.targetParticipantId !== this.participantId) return;
    await this.handleIncomingDescription(payload.fromParticipantId, payload.sdp);
  };

  private onAnswer = async (payload: { roomId: string; fromParticipantId: string; targetParticipantId: string; sdp: RTCSessionDescriptionInit }) => {
    if (!this.roomId || payload.roomId !== this.roomId || payload.targetParticipantId !== this.participantId) return;
    await this.handleIncomingDescription(payload.fromParticipantId, payload.sdp);
  };

  private onIce = async (payload: { roomId: string; fromParticipantId: string; targetParticipantId: string; candidate: RTCIceCandidateInit }) => {
    if (!this.roomId || payload.roomId !== this.roomId || payload.targetParticipantId !== this.participantId) return;
    const ctx = this.peers.get(payload.fromParticipantId);
    if (!ctx || !payload.candidate) return;
    try {
      await ctx.pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
    } catch (err) {
      if (!ctx.ignoreOffer) {
        console.warn('[WebRTC] Error adding ICE candidate:', err);
      }
    }
  };

  private onRemoteMediaState = (payload: {
    roomId: string;
    participantId: string;
    isMuted: boolean;
    isCameraOn: boolean;
    isScreenSharing?: boolean;
    isSpeaking: boolean;
    micAllowedByHost: boolean;
    cameraAllowedByHost: boolean;
  }) => {
    if (!this.roomId || payload.roomId !== this.roomId) return;
    if (payload.participantId === this.participantId) {
      this.applyHostPermissions(payload.micAllowedByHost, payload.cameraAllowedByHost);
      return;
    }
    const existing = this.mediaStates.get(payload.participantId);
    this.mediaStates.set(payload.participantId, {
      participantId: payload.participantId,
      name: existing?.name,
      avatar: existing?.avatar,
      isMuted: payload.isMuted,
      isCameraOn: payload.isCameraOn,
      isScreenSharing: Boolean(payload.isScreenSharing),
      isSpeaking: payload.isSpeaking,
      micAllowedByHost: payload.micAllowedByHost,
      cameraAllowedByHost: payload.cameraAllowedByHost,
      stream: existing?.stream || this.remoteStreams.get(payload.participantId),
      iceState: existing?.iceState || this.peers.get(payload.participantId)?.iceState
    });
    this.notifyStateChange();
  };

  private onPeerLeft = (payload: { roomId: string; participantId: string }) => {
    if (!this.roomId || payload.roomId !== this.roomId) return;
    this.closePeer(payload.participantId);
  };

  private attachSocketListeners() {
    const socket = watchPartySocketClient.ensureConnected();
    if (!socket || this.listenersAttached) return;

    socket.on('webrtc:offer', this.onOffer);
    socket.on('webrtc:answer', this.onAnswer);
    socket.on('webrtc:ice', this.onIce);
    socket.on('webrtc:media_state', this.onRemoteMediaState);
    socket.on('webrtc:peer_left', this.onPeerLeft);
    this.listenersAttached = true;
  }

  private detachSocketListeners() {
    const socket = watchPartySocketClient.getSocket();
    if (socket && this.listenersAttached) {
      socket.off('webrtc:offer', this.onOffer);
      socket.off('webrtc:answer', this.onAnswer);
      socket.off('webrtc:ice', this.onIce);
      socket.off('webrtc:media_state', this.onRemoteMediaState);
      socket.off('webrtc:peer_left', this.onPeerLeft);
    }
    this.listenersAttached = false;
  }

  /**
   * Synchronize WebRTC mesh peers against authoritative Socket.IO room participant roster.
   */
  syncParticipants(participants: WatchPartyParticipant[]): void {
    if (!this.roomId || !this.participantId) return;

    const connectedRemote = participants.filter(
      (p) => p.id !== this.participantId && p.status === 'connected'
    );
    const activeIds = new Set(participants.map((p) => p.id));

    // Close peers who left the room
    for (const peerId of Array.from(this.peers.keys())) {
      if (!activeIds.has(peerId)) {
        this.closePeer(peerId);
      }
    }

    // Update metadata in mediaStates
    participants.forEach((p) => {
      const existing = this.mediaStates.get(p.id);
      this.mediaStates.set(p.id, {
        participantId: p.id,
        name: p.name,
        avatar: p.avatar,
        isMuted: p.id === this.participantId ? !this.isMicOn : existing?.isMuted ?? p.isMuted ?? true,
        isCameraOn: p.id === this.participantId ? this.isCameraOn : existing?.isCameraOn ?? p.isCameraOn ?? false,
        isScreenSharing:
          p.id === this.participantId ? this.isScreenSharing : existing?.isScreenSharing ?? p.isScreenSharing ?? false,
        isSpeaking: p.id === this.participantId ? existing?.isSpeaking ?? false : existing?.isSpeaking ?? p.isSpeaking ?? false,
        micAllowedByHost: p.micAllowedByHost ?? true,
        cameraAllowedByHost: p.cameraAllowedByHost ?? true,
        stream:
          p.id === this.participantId
            ? this.localStream || undefined
            : existing?.stream || this.remoteStreams.get(p.id),
        iceState: p.id === this.participantId ? 'connected' : this.peers.get(p.id)?.iceState
      });
    });

    // Clean stale mediaStates entries for participants no longer in the room
    for (const keyId of Array.from(this.mediaStates.keys())) {
      if (keyId !== this.participantId && !activeIds.has(keyId)) {
        this.mediaStates.delete(keyId);
      }
    }

    // Prioritize active presenters, camera-on peers, speakers, and host/cohosts for simultaneous mesh connections
    const scorePeer = (p: WatchPartyParticipant) => {
      const st = this.mediaStates.get(p.id);
      let score = 0;
      if (st?.isScreenSharing || p.isScreenSharing) score += 100;
      if (st?.isCameraOn || p.isCameraOn) score += 40;
      if (st?.isSpeaking || p.isSpeaking) score += 30;
      if (st ? !st.isMuted : !p.isMuted) score += 20;
      if (p.isHost) score += 15;
      if (p.isCoHost) score += 10;
      return score;
    };

    const prioritizedRemote = [...connectedRemote].sort((a, b) => scorePeer(b) - scorePeer(a));
    const meshCandidates = prioritizedRemote.slice(0, Math.max(1, this.maxRecommendedMeshPeers - 1));
    const candidateIds = new Set(meshCandidates.map((p) => p.id));

    for (const peerId of Array.from(this.peers.keys())) {
      if (!candidateIds.has(peerId)) {
        const ctx = this.peers.get(peerId);
        if (ctx) {
          ctx.pc.close();
          this.peers.delete(peerId);
        }
      }
    }

    meshCandidates.forEach((remotePeer) => {
      if (!this.peers.has(remotePeer.id)) {
        const shouldInitiate = this.participantId!.localeCompare(remotePeer.id) > 0;
        const ctx = this.ensurePeerConnection(remotePeer.id);
        if (shouldInitiate) {
          this.triggerNegotiation(remotePeer.id, ctx).catch(() => {});
        }
      }
    });

    this.notifyStateChange();
  }

  private ensurePeerConnection(remoteParticipantId: string): PeerContext {
    const existing = this.peers.get(remoteParticipantId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const ctx: PeerContext = {
      pc,
      makingOffer: false,
      ignoreOffer: false,
      isSettingRemoteAnswerPending: false,
      iceState: 'new'
    };
    this.peers.set(remoteParticipantId, ctx);

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onnegotiationneeded = () => {
      if (this.participantId && this.participantId.localeCompare(remoteParticipantId) > 0) {
        this.triggerNegotiation(remoteParticipantId, ctx).catch(() => {});
      }
    };

    pc.ontrack = (event) => {
      const stream = event.streams[0] || new MediaStream([event.track]);
      this.remoteStreams.set(remoteParticipantId, stream);
      const curr = this.mediaStates.get(remoteParticipantId) || {
        participantId: remoteParticipantId,
        isMuted: stream.getAudioTracks().length === 0,
        isCameraOn: stream.getVideoTracks().length > 0,
        isSpeaking: false
      };
      this.mediaStates.set(remoteParticipantId, {
        ...curr,
        stream,
        iceState: ctx.iceState
      });
      this.notifyStateChange();
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && this.roomId) {
        const socket = watchPartySocketClient.getSocket();
        socket?.emit('webrtc:ice', {
          roomId: this.roomId,
          targetParticipantId: remoteParticipantId,
          candidate: event.candidate.toJSON ? event.candidate.toJSON() : event.candidate
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      const mapped: PeerIceStatus =
        pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed'
          ? 'connected'
          : pc.iceConnectionState === 'checking'
          ? 'checking'
          : pc.iceConnectionState === 'failed'
          ? 'failed'
          : pc.iceConnectionState === 'disconnected'
          ? 'disconnected'
          : 'new';
      ctx.iceState = mapped;
      const curr = this.mediaStates.get(remoteParticipantId);
      if (curr) {
        this.mediaStates.set(remoteParticipantId, { ...curr, iceState: mapped });
        this.notifyStateChange();
      }
      if (mapped === 'failed' && typeof pc.restartIce === 'function') {
        pc.restartIce();
      }
    };

    return ctx;
  }

  private async triggerNegotiation(remoteParticipantId: string, ctx: PeerContext): Promise<void> {
    if (!this.roomId) return;
    const socket = watchPartySocketClient.getSocket();
    if (!socket || !socket.connected) return;

    try {
      ctx.makingOffer = true;
      await ctx.pc.setLocalDescription();
      socket.emit('webrtc:offer', {
        roomId: this.roomId,
        targetParticipantId: remoteParticipantId,
        sdp: ctx.pc.localDescription
      });
    } catch (err) {
      console.warn('[WebRTC] Offer negotiation warning:', err);
    } finally {
      ctx.makingOffer = false;
    }
  }

  private async handleIncomingDescription(fromParticipantId: string, description: RTCSessionDescriptionInit): Promise<void> {
    if (!this.participantId || !this.roomId) return;
    const ctx = this.ensurePeerConnection(fromParticipantId);
    const polite = this.participantId.localeCompare(fromParticipantId) < 0;

    try {
      const readyForOffer =
        !ctx.makingOffer &&
        (ctx.pc.signalingState === 'stable' || ctx.isSettingRemoteAnswerPending);
      const offerCollision = description.type === 'offer' && !readyForOffer;

      ctx.ignoreOffer = !polite && offerCollision;
      if (ctx.ignoreOffer) return;

      ctx.isSettingRemoteAnswerPending = description.type === 'answer';
      await ctx.pc.setRemoteDescription(new RTCSessionDescription(description));
      ctx.isSettingRemoteAnswerPending = false;

      if (description.type === 'offer') {
        await ctx.pc.setLocalDescription();
        const socket = watchPartySocketClient.getSocket();
        socket?.emit('webrtc:answer', {
          roomId: this.roomId,
          targetParticipantId: fromParticipantId,
          sdp: ctx.pc.localDescription
        });
      }
    } catch (err) {
      ctx.isSettingRemoteAnswerPending = false;
      console.warn('[WebRTC] Description handling error:', err);
    }
  }

  private closePeer(participantId: string) {
    const ctx = this.peers.get(participantId);
    if (ctx) {
      ctx.pc.onicecandidate = null;
      ctx.pc.ontrack = null;
      ctx.pc.onnegotiationneeded = null;
      ctx.pc.oniceconnectionstatechange = null;
      ctx.pc.close();
      this.peers.delete(participantId);
    }
    this.remoteStreams.delete(participantId);
    this.mediaStates.delete(participantId);
    this.notifyStateChange();
  }

  applyHostPermissions(micAllowed: boolean, cameraAllowed: boolean) {
    this.micAllowedByHost = micAllowed;
    this.cameraAllowedByHost = cameraAllowed;

    if (!micAllowed && this.isMicOn) {
      this.disableMicrophone();
    }
    if (!cameraAllowed && this.isCameraOn) {
      this.disableCamera();
    }
    this.notifyStateChange();
  }

  async enableMicrophone(audioDeviceId?: string): Promise<boolean> {
    if (!this.micAllowedByHost) {
      throw new Error('Microphone access is currently disabled by the party host.');
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone capture is not supported in this browser context.');
    }

    try {
      if (audioDeviceId) this.activeAudioDeviceId = audioDeviceId;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: this.activeAudioDeviceId ? { deviceId: { exact: this.activeAudioDeviceId } } : true,
        video: false
      });

      this.mergeLocalTracks(stream);
      this.isMicOn = true;
      this.setupAudioAnalysis(stream);
      this.updateLocalMediaState(false);
      this.broadcastMediaState(false);
      this.notifyStateChange();
      return true;
    } catch (err: any) {
      this.isMicOn = false;
      this.notifyStateChange();
      throw new Error(err?.message || 'Microphone access denied or device unavailable.');
    }
  }

  disableMicrophone() {
    this.isMicOn = false;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => {
        track.stop();
        this.localStream?.removeTrack(track);
      });
    }
    if (this.audioAnimFrame) {
      cancelAnimationFrame(this.audioAnimFrame);
      this.audioAnimFrame = null;
    }
    try {
      this.audioSource?.disconnect();
    } catch {}
    try {
      this.analyser?.disconnect();
    } catch {}
    this.audioSource = null;
    this.analyser = null;
    this.updateLocalMediaState(false);
    this.broadcastMediaState(false);
    this.notifyStateChange();
  }

  async enableCamera(videoDeviceId?: string): Promise<boolean> {
    if (!this.cameraAllowedByHost) {
      throw new Error('Camera access is currently disabled by the party host.');
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera capture is not supported in this browser context.');
    }

    try {
      if (videoDeviceId) this.activeVideoDeviceId = videoDeviceId;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: this.activeVideoDeviceId
          ? { deviceId: { exact: this.activeVideoDeviceId }, width: { ideal: 640 }, height: { ideal: 360 } }
          : { width: { ideal: 640 }, height: { ideal: 360 } }
      });

      this.mergeLocalTracks(stream);
      this.isScreenSharing = false;
      this.isCameraOn = true;
      this.updateLocalMediaState(false);
      this.broadcastMediaState(false);
      this.notifyStateChange();
      return true;
    } catch (err: any) {
      this.isCameraOn = false;
      this.notifyStateChange();
      throw new Error(err?.message || 'Camera access denied or device unavailable.');
    }
  }

  disableCamera() {
    this.isCameraOn = false;
    if (!this.isScreenSharing && this.localStream) {
      this.localStream.getVideoTracks().forEach((track) => {
        track.stop();
        this.localStream?.removeTrack(track);
      });
    }
    this.updateLocalMediaState(false);
    this.broadcastMediaState(false);
    this.notifyStateChange();
  }

  async startScreenShare(): Promise<boolean> {
    if (!this.cameraAllowedByHost) {
      throw new Error('Video & screen sharing are currently disabled by the party host.');
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      throw new Error('Screen sharing is not supported in this browser.');
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 } },
        audio: false
      });

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          this.stopScreenShare();
        };
      }

      this.mergeLocalTracks(stream);
      this.isCameraOn = false;
      this.isScreenSharing = true;
      this.updateLocalMediaState(false);
      this.broadcastMediaState(false);
      this.notifyStateChange();
      return true;
    } catch (err: any) {
      this.isScreenSharing = false;
      this.notifyStateChange();
      throw new Error(err?.message || 'Screen share cancelled or blocked by browser.');
    }
  }

  stopScreenShare() {
    this.isScreenSharing = false;
    if (this.localStream) {
      this.localStream.getVideoTracks().forEach((track) => {
        track.onended = null;
        track.stop();
        this.localStream?.removeTrack(track);
      });
    }
    this.updateLocalMediaState(false);
    this.broadcastMediaState(false);
    this.notifyStateChange();
  }

  private mergeLocalTracks(incoming: MediaStream) {
    if (!this.localStream) {
      this.localStream = new MediaStream();
    }

    incoming.getTracks().forEach((newTrack) => {
      const existingTrack = this.localStream?.getTracks().find((t) => t.kind === newTrack.kind);
      if (existingTrack) {
        existingTrack.stop();
        this.localStream?.removeTrack(existingTrack);
      }
      this.localStream?.addTrack(newTrack);

      this.peers.forEach((ctx, peerId) => {
        const sender = ctx.pc.getSenders().find((s) => s.track?.kind === newTrack.kind);
        if (sender) {
          sender.replaceTrack(newTrack).catch(() => {});
        } else {
          ctx.pc.addTrack(newTrack, this.localStream!);
          if (this.participantId && this.participantId.localeCompare(peerId) > 0) {
            this.triggerNegotiation(peerId, ctx).catch(() => {});
          }
        }
      });
    });
  }

  private setupAudioAnalysis(stream: MediaStream) {
    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) return;

    try {
      if (!this.audioContext) {
        this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      if (this.audioContext.state === 'suspended') {
        this.audioContext.resume().catch(() => {});
      }

      if (this.audioAnimFrame) {
        cancelAnimationFrame(this.audioAnimFrame);
        this.audioAnimFrame = null;
      }
      try {
        this.audioSource?.disconnect();
      } catch {}
      try {
        this.analyser?.disconnect();
      } catch {}

      const source = this.audioContext.createMediaStreamSource(new MediaStream([audioTrack]));
      this.audioSource = source;
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 64;
      source.connect(this.analyser);

      const buffer = new Uint8Array(this.analyser.frequencyBinCount);
      let wasSpeaking = false;

      const checkVolume = () => {
        if (!this.isMicOn || !this.analyser) {
          if (wasSpeaking) {
            wasSpeaking = false;
            this.updateLocalMediaState(false);
            this.broadcastMediaState(false);
          }
          return;
        }

        this.analyser.getByteFrequencyData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i++) sum += buffer[i];
        const average = sum / buffer.length;
        const isSpeaking = average > 18;

        if (isSpeaking !== wasSpeaking) {
          wasSpeaking = isSpeaking;
          this.updateLocalMediaState(isSpeaking);
          this.broadcastMediaState(isSpeaking);
          this.notifyStateChange();
        }

        this.audioAnimFrame = requestAnimationFrame(checkVolume);
      };

      checkVolume();
    } catch {
      // Audio analysis unavailable in restricted contexts
    }
  }

  private updateLocalMediaState(isSpeaking: boolean) {
    if (!this.participantId) return;
    const existing = this.mediaStates.get(this.participantId);
    this.mediaStates.set(this.participantId, {
      participantId: this.participantId,
      name: existing?.name,
      avatar: existing?.avatar,
      isMuted: !this.isMicOn,
      isCameraOn: this.isCameraOn,
      isScreenSharing: this.isScreenSharing,
      isSpeaking,
      micAllowedByHost: this.micAllowedByHost,
      cameraAllowedByHost: this.cameraAllowedByHost,
      stream: this.localStream || undefined,
      iceState: 'connected'
    });
  }

  private broadcastMediaState(isSpeaking = false) {
    if (!this.roomId || !this.participantId) return;
    const socket = watchPartySocketClient.getSocket();
    if (!socket || !socket.connected) return;
    socket.emit('webrtc:media_state', {
      roomId: this.roomId,
      isMuted: !this.isMicOn,
      isCameraOn: this.isCameraOn,
      isScreenSharing: this.isScreenSharing,
      isSpeaking
    });
  }

  subscribeState(callback: MediaStateCallback): () => void {
    this.stateChangeCallbacks.add(callback);
    callback(new Map(this.mediaStates));
    return () => {
      this.stateChangeCallbacks.delete(callback);
    };
  }

  private notifyStateChange() {
    this.stateChangeCallbacks.forEach((cb) => cb(new Map(this.mediaStates)));
  }

  getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  getMeshCapabilities(): { hasTurn: boolean; maxRecommendedMeshPeers: number } {
    return {
      hasTurn: this.hasTurnServer,
      maxRecommendedMeshPeers: this.maxRecommendedMeshPeers
    };
  }

  getLocalState() {
    return {
      isMicOn: this.isMicOn,
      isCameraOn: this.isCameraOn,
      isScreenSharing: this.isScreenSharing,
      micAllowed: this.micAllowedByHost,
      cameraAllowed: this.cameraAllowedByHost
    };
  }

  leaveRoom() {
    if (this.audioAnimFrame) {
      cancelAnimationFrame(this.audioAnimFrame);
      this.audioAnimFrame = null;
    }

    try {
      this.audioSource?.disconnect();
    } catch {}
    try {
      this.analyser?.disconnect();
    } catch {}
    this.audioSource = null;
    this.analyser = null;

    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      this.localStream = null;
    }

    this.peers.forEach((ctx) => ctx.pc.close());
    this.peers.clear();
    this.remoteStreams.clear();
    this.mediaStates.clear();
    this.detachSocketListeners();

    this.roomId = null;
    this.participantId = null;
    this.isMicOn = false;
    this.isCameraOn = false;
    this.isScreenSharing = false;
    this.notifyStateChange();
  }
}

export const watchPartyWebRTC = new WatchPartyWebRTCService();
