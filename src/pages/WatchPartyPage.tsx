// ULTRA+ Watch Party 2.0 Interactive Theater Room
// Independent Node.js + Socket.IO Real-Time Sync, Guest & Member Access, WebRTC Mesh, Chat, Moderation & Queue

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Users,
  MessageSquare,
  ListVideo,
  Shield,
  Copy,
  Check,
  AlertCircle,
  ArrowLeft,
  Settings,
  RefreshCw,
  Wifi,
  WifiOff,
  Play,
  Pause
} from 'lucide-react';
import {
  WatchPartyData,
  WatchPartyRoomPreview,
  QuickReactionEvent,
  WatchPartyConnectionState
} from '../types/watchParty';
import { watchPartyService } from '../services/watchPartyService';
import { watchPartyWebRTC } from '../services/watchPartyWebRTC';
import {
  buildMovieUrl,
  buildEpisodeUrl,
  getProviderSandboxPolicy
} from '../services/playback/playbackService';
import {
  createWatchPartyAdapter,
  getWatchPartyProviderCapability
} from '../services/playback/watchPartyAdapterFactory';
import { WatchPartyPlayerAdapter, NormalisedPlayerEvent } from '../services/playback/WatchPartyPlayerAdapter';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { WatchPartyChat } from '../components/watchParty/WatchPartyChat';
import { WatchPartyParticipants } from '../components/watchParty/WatchPartyParticipants';
import { WatchPartyQueue } from '../components/watchParty/WatchPartyQueue';
import { WatchPartySettingsModal } from '../components/watchParty/WatchPartySettingsModal';
import { WatchPartyPreJoinScreen } from '../components/watchParty/WatchPartyPreJoinScreen';
import { WatchPartyCallOverlay } from '../components/watchParty/WatchPartyCallOverlay';
import { ProfileAgePolicy } from '../types/classification';
import { getStrictestWatchPartyPolicy } from '../services/classification/classificationEngine';
import { evaluateItemAccess, isPolicyRestricted } from '../services/classification/contentPolicyEnforcer';
import { useClassification } from '../hooks/useCertification';
import { CertificationBadge } from '../components/ui/CertificationBadge';

const QUICK_REACTION_EMOJIS = ['❤️', '😂', '😲', '👏', '🔥', '😢', '👍'];

interface WatchPartyPageProps {
  partyId: string;
  onNavigate: (path: string) => void;
}

export const WatchPartyPage: React.FC<WatchPartyPageProps> = ({ partyId, onNavigate }) => {
  const { user, activeProfile, activeAgePolicy } = useAuth();
  const { showToast } = useToast();

  // Room & Preview State
  const [preview, setPreview] = useState<WatchPartyRoomPreview | null>(null);
  const [party, setParty] = useState<WatchPartyData | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [activeParticipantId, setActiveParticipantId] = useState<string | null>(null);

  const [isLoadingPreview, setIsLoadingPreview] = useState(true);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [notFoundError, setNotFoundError] = useState(false);

  const [hasEnteredRoom, setHasEnteredRoom] = useState(false);
  const [waitingForHostApproval, setWaitingForHostApproval] = useState(false);
  const [lockReason, setLockReason] = useState<'locked' | 'ended' | 'full' | 'banned' | 'not_found' | null>(null);
  const [terminalMessage, setTerminalMessage] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(false);

  // Guest / Profile Identity
  const [guestDisplayName, setGuestDisplayName] = useState(
    () => watchPartyService.getOrCreateGuestIdentity(undefined, activeAgePolicy).name
  );

  // UI & Sync State
  const [connectionState, setConnectionState] = useState<WatchPartyConnectionState>('idle');
  const [activeTab, setActiveTab] = useState<'chat' | 'participants' | 'queue'>('chat');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'synced' | 'seeking' | 'out_of_sync'>('synced');
  const [activeReactions, setActiveReactions] = useState<QuickReactionEvent[]>([]);

  // Player Adapter & Sync Guards
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerAdapterRef = useRef<WatchPartyPlayerAdapter | null>(null);
  const isRemoteCommandInFlightRef = useRef<boolean>(false);
  const lastProcessedCommandIdRef = useRef<string | null>(null);
  const lastProcessedRevisionRef = useRef<number>(0);
  const lastHeartbeatSentRef = useRef<number>(0);

  // Extract effective room code or ID
  const targetPartyId = useMemo(() => {
    if (partyId && partyId !== 'join' && partyId !== 'create' && partyId !== 'hub') {
      return partyId;
    }
    try {
      const hash = window.location.hash || '';
      const queryStr = hash.includes('?') ? hash.split('?')[1] : window.location.search.replace(/^\?/, '');
      const searchParams = new URLSearchParams(queryStr);
      return searchParams.get('code') || searchParams.get('id') || searchParams.get('room') || partyId;
    } catch {
      return partyId;
    }
  }, [partyId]);

  // Identity (ULTRA+ Member OR Logged-Out Guest)
  const currentIdentity = useMemo(() => {
    if (user) {
      return {
        id: user.id,
        profileId: activeProfile?.id || (user as any).activeProfileId || user.id,
        name: activeProfile?.displayName || activeProfile?.name || user.name || 'ULTRA+ Viewer',
        avatar: activeProfile?.avatar || (user as any).avatar,
        isGuest: false,
        agePolicy: activeAgePolicy
      };
    }
    const guest = watchPartyService.getOrCreateGuestIdentity(guestDisplayName, activeAgePolicy);
    return {
      ...guest,
      name: guestDisplayName.trim() || guest.name
    };
  }, [user, activeProfile, activeAgePolicy, guestDisplayName]);

  const effectiveSelfId = activeParticipantId || currentIdentity.id;

  // Monitor Socket.IO Connection State
  useEffect(() => {
    return watchPartyService.subscribeConnectionState(setConnectionState);
  }, []);

  // Load Room Preview on Mount / Target Change
  const loadPreview = useCallback(async () => {
    if (!targetPartyId || targetPartyId === 'join') return;
    setIsLoadingPreview(true);
    setPreviewError(null);
    setNotFoundError(false);

    if (!watchPartyService.isBackendConfigured()) {
      setIsLoadingPreview(false);
      setPreviewError('Watch Party backend server is not configured (VITE_WATCH_PARTY_SERVER_URL).');
      return;
    }

    try {
      const found = await watchPartyService.previewParty(targetPartyId);
      if (!found || !found.exists) {
        setPreview(null);
        setNotFoundError(true);
      } else {
        setPreview(found);
        const existingSession = watchPartyService.getStoredRoomSession(found.id || targetPartyId);
        if (existingSession) {
          setActiveParticipantId(existingSession.participantId);
        }
        if (found.status === 'ENDED' || found.status === 'CANCELLED') {
          setLockReason('ended');
        }
      }
    } catch (err: any) {
      setPreviewError(err?.message || 'Unable to connect to the Watch Party server.');
    } finally {
      setIsLoadingPreview(false);
    }
  }, [targetPartyId]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  // Intersect strictest age policy across active viewer & room participants
  const roomPolicy = useMemo(() => {
    const participantPolicies = (party?.participants || [])
      .map((p) => p.agePolicy)
      .filter((p): p is ProfileAgePolicy => Boolean(p && p.maxAgeBand));
    return getStrictestWatchPartyPolicy([activeAgePolicy, ...participantPolicies]);
  }, [activeAgePolicy, party?.participants]);

  const targetContent = party?.content || preview?.content;
  const { classification: roomClassification, isLoading: isRoomClassLoading } = useClassification(
    targetContent?.type,
    targetContent?.tmdbId || targetContent?.id,
    roomPolicy.ratingRegion,
    targetContent?.classification,
    targetContent?.certification,
    { skipFetch: !targetContent, isEpisodeView: targetContent?.type === 'tv' }
  );

  const roomContentDecision = useMemo(() => {
    if (!targetContent) return { allowed: true, reason: '' };
    if (isPolicyRestricted(roomPolicy) && isRoomClassLoading) {
      return { allowed: false, reason: 'Verifying age classification against Watch Party limits...' };
    }
    return evaluateItemAccess(
      roomClassification ? { ...targetContent, classification: roomClassification } : targetContent,
      roomPolicy
    );
  }, [targetContent, roomClassification, isRoomClassLoading, roomPolicy]);

  useEffect(() => {
    if (!roomContentDecision.allowed && playerAdapterRef.current) {
      playerAdapterRef.current.dispose();
      playerAdapterRef.current = null;
    }
  }, [roomContentDecision.allowed]);

  // Apply Incoming Authoritative Playback Event to Player Adapter
  const applyRemotePlaybackToAdapter = useCallback(
    (action: string, time: number, sentAt?: number, bufferStatus?: string) => {
      const adapter = playerAdapterRef.current;
      const transitSeconds = sentAt ? Math.max(0, Math.min(5, (Date.now() - sentAt) / 1000)) : 0;
      const adjustedTime = action === 'play' || action === 'heartbeat' ? time + transitSeconds : time;

      if (action === 'buffer') {
        setSyncStatus(bufferStatus === 'buffering' ? 'seeking' : 'synced');
        return;
      }

      if (!adapter) return;

      if (action === 'heartbeat') {
        const known = adapter.getLastKnownState?.();
        if (known && known.lastUpdatedAt > 0 && Math.abs(known.currentTime - adjustedTime) < 2.5) {
          return;
        }
        if (known) {
          isRemoteCommandInFlightRef.current = true;
          adapter.seek(adjustedTime);
          setSyncStatus('seeking');
          setTimeout(() => {
            isRemoteCommandInFlightRef.current = false;
            setSyncStatus('synced');
          }, 800);
        } else {
          adapter.requestStatus();
        }
        return;
      }

      isRemoteCommandInFlightRef.current = true;
      if (action === 'play') {
        setSyncStatus('seeking');
        adapter.play(adjustedTime);
      } else if (action === 'pause') {
        setSyncStatus('synced');
        adapter.pause(adjustedTime);
      } else if (action === 'seek' || action === 'sync') {
        setSyncStatus('seeking');
        adapter.seek(adjustedTime);
      }

      setTimeout(() => {
        isRemoteCommandInFlightRef.current = false;
        setSyncStatus('synced');
      }, 850);
    },
    []
  );

  // Subscribe to Active Watch Party Socket Events
  useEffect(() => {
    const roomId = party?.id || preview?.id;
    if (!roomId || !sessionToken) return;

    let isMounted = true;

    const unsubscribe = watchPartyService.subscribeToParty(roomId, sessionToken, {
      onSnapshot: (updatedParty) => {
        if (!isMounted) return;
        setParty(updatedParty);
        setNotFoundError(false);

        const selfWaiting = updatedParty.waitingRoom?.some((p) => p.id === effectiveSelfId);
        const selfJoined = updatedParty.participants?.some((p) => p.id === effectiveSelfId);
        if (selfWaiting && !selfJoined) {
          setWaitingForHostApproval(true);
        } else if (selfJoined) {
          setWaitingForHostApproval(false);
        }
      },
      onPlaybackSync: (cmd) => {
        if (!isMounted) return;
        if (cmd.senderId === effectiveSelfId) return;
        if (cmd.commandId && cmd.commandId === lastProcessedCommandIdRef.current) return;
        if (cmd.revision && cmd.revision <= lastProcessedRevisionRef.current) return;

        if (cmd.commandId) lastProcessedCommandIdRef.current = cmd.commandId;
        if (cmd.revision) lastProcessedRevisionRef.current = cmd.revision;

        applyRemotePlaybackToAdapter(cmd.action, cmd.time, cmd.sentAt, cmd.bufferStatus);
      },
      onChatMessage: (msg) => {
        if (!isMounted) return;
        setParty((prev) => {
          if (!prev) return prev;
          if (prev.chat.some((c) => c.id === msg.id)) return prev;
          return {
            ...prev,
            chat: [...prev.chat.slice(-99), msg]
          };
        });
      },
      onReaction: (reaction) => {
        if (!isMounted) return;
        setActiveReactions((prev) => [...prev.slice(-14), reaction]);
        setTimeout(() => {
          setActiveReactions((prev) => prev.filter((r) => r.id !== reaction.id));
        }, 3200);
      },
      onHostPermissionChange: (perm) => {
        watchPartyWebRTC.applyHostPermissions(perm.globalMicAllowed, perm.globalCameraAllowed);
      },
      onHostChanged: (payload) => {
        if (!isMounted) return;
        showToast(`${payload.newHostName} is now the Watch Party host.`, 'info');
      },
      onAdmitted: (snapshot) => {
        if (!isMounted) return;
        setWaitingForHostApproval(false);
        setHasEnteredRoom(true);
        setParty(snapshot);
        showToast('You have been admitted to the Watch Party.', 'success');
      },
      onRejected: (reason) => {
        if (!isMounted) return;
        setWaitingForHostApproval(false);
        setHasEnteredRoom(false);
        setLockReason('locked');
        setTerminalMessage(reason);
        watchPartyService.clearRoomSession(roomId, preview?.roomCode);
      },
      onKicked: (reason) => {
        if (!isMounted) return;
        watchPartyWebRTC.leaveRoom();
        watchPartyService.clearRoomSession(roomId, preview?.roomCode);
        setHasEnteredRoom(false);
        setLockReason('banned');
        setTerminalMessage(reason);
      },
      onRoomEnded: (reason) => {
        if (!isMounted) return;
        watchPartyWebRTC.leaveRoom();
        watchPartyService.clearRoomSession(roomId, preview?.roomCode);
        setHasEnteredRoom(false);
        setLockReason('ended');
        setTerminalMessage(reason);
      },
      onError: (err) => {
        if (!isMounted) return;
        showToast(err.message, 'error');
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [party?.id, preview?.id, preview?.roomCode, sessionToken, effectiveSelfId, applyRemotePlaybackToAdapter, showToast]);

  // Cleanup WebRTC & player adapter on unmount
  useEffect(() => {
    return () => {
      if (playerAdapterRef.current) {
        playerAdapterRef.current.dispose();
        playerAdapterRef.current = null;
      }
      watchPartyWebRTC.leaveRoom();
    };
  }, []);

  // Initialize Player Adapter when iframe loads
  const handleIframeLoad = useCallback(() => {
    if (!iframeRef.current || !party) return;

    if (playerAdapterRef.current) {
      playerAdapterRef.current.dispose();
      playerAdapterRef.current = null;
    }

    const providerId = party.selectedServer || party.playbackState.providerId || 'vidzen';
    const adapter = createWatchPartyAdapter(providerId, iframeRef.current);

    if (adapter) {
      playerAdapterRef.current = adapter;

      adapter.subscribe((event: NormalisedPlayerEvent) => {
        if (isRemoteCommandInFlightRef.current || adapter.isWithinRemoteSyncWindow?.()) {
          return;
        }

        const isHost = party.hostId === effectiveSelfId;
        const followersCanControl = party.settings.permissions.followersCanControlPlayback;

        if (isHost || followersCanControl) {
          if (event.event === 'play' || event.event === 'pause' || event.event === 'seeked') {
            watchPartyService.broadcastPlaybackCommand(
              party.id,
              event.event === 'seeked' ? 'seek' : event.event,
              event.currentTime,
              {
                seasonNumber: party.playbackState.seasonNumber,
                episodeNumber: party.playbackState.episodeNumber,
                bufferStatus: event.playing ? 'playing' : 'ready'
              }
            );
          } else if (event.event === 'timeupdate' && isHost && event.playing) {
            const now = Date.now();
            if (now - lastHeartbeatSentRef.current > 5000) {
              lastHeartbeatSentRef.current = now;
              watchPartyService.broadcastPlaybackCommand(party.id, 'heartbeat', event.currentTime, {
                seasonNumber: party.playbackState.seasonNumber,
                episodeNumber: party.playbackState.episodeNumber,
                bufferStatus: 'playing'
              });
            }
          }
        }
      });

      adapter.requestStatus();
      // Sync newly joined participant to room's current playback state if already started
      if (party.playbackState.currentTime > 1) {
        setTimeout(() => {
          applyRemotePlaybackToAdapter(
            party.playbackState.playing ? 'play' : 'pause',
            party.playbackState.currentTime,
            party.playbackState.serverUpdatedAt
          );
        }, 700);
      }
    }
  }, [party, effectiveSelfId, applyRemotePlaybackToAdapter]);

  // Construct Provider Embed URL & Per-Provider Iframe Sandbox Policy
  const selectedProviderId = party?.selectedServer || 'vidzen';
  const sandboxPolicy = useMemo(
    () => getProviderSandboxPolicy(selectedProviderId),
    [selectedProviderId]
  );
  const providerCapability = useMemo(
    () => getWatchPartyProviderCapability(selectedProviderId),
    [selectedProviderId]
  );

  const embedUrl = useMemo(() => {
    if (!party || !party.content || !roomContentDecision.allowed) return '';
    const server = party.selectedServer || 'vidzen';
    const tmdbId = party.content.tmdbId || party.content.id;
    const isTv = party.content.type === 'tv';

    if (isTv) {
      return buildEpisodeUrl(
        server,
        tmdbId,
        party.playbackState.seasonNumber || 1,
        party.playbackState.episodeNumber || 1,
        undefined,
        { autoPlay: party.playbackState.playing }
      );
    }
    return buildMovieUrl(server, tmdbId, undefined, { autoPlay: party.playbackState.playing });
  }, [party, roomContentDecision.allowed]);

  // Enter Room From Pre-Join Lobby
  const handleEnterRoom = async (options: {
    displayName: string;
    password?: string;
    isMicOn: boolean;
    isCameraOn: boolean;
    audioDeviceId?: string;
    videoDeviceId?: string;
  }) => {
    if (!preview?.id) return;
    setIsJoining(true);
    setJoinError(null);

    if (!user && options.displayName.trim()) {
      setGuestDisplayName(options.displayName.trim());
      watchPartyService.saveGuestDisplayName(options.displayName.trim());
    }

    try {
      const stored = watchPartyService.getStoredRoomSession(preview.id);
      if (stored && stored.sessionToken && !options.password) {
        setSessionToken(stored.sessionToken);
        setActiveParticipantId(stored.participantId);
        setHasEnteredRoom(true);
      } else {
        const joinRes = await watchPartyService.joinParty(preview.id, {
          id: currentIdentity.id,
          profileId: currentIdentity.profileId,
          name: options.displayName || currentIdentity.name,
          avatar: currentIdentity.avatar,
          isGuest: currentIdentity.isGuest,
          password: options.password,
          agePolicy: activeAgePolicy
        });

        const freshSession = watchPartyService.getStoredRoomSession(preview.id);
        if (freshSession) {
          setSessionToken(freshSession.sessionToken);
          setActiveParticipantId(freshSession.participantId);
        }

        if (joinRes.status === 'waiting_approval') {
          if (joinRes.party) setParty(joinRes.party);
          setWaitingForHostApproval(true);
          return;
        }

        if (joinRes.status === 'password_required' || joinRes.status === 'invalid_password' || joinRes.status === 'error') {
          setJoinError(joinRes.message || 'Unable to enter room.');
          return;
        }

        if (joinRes.status === 'locked' || joinRes.status === 'ended' || joinRes.status === 'full' || joinRes.status === 'banned') {
          setLockReason(joinRes.status);
          setTerminalMessage(joinRes.message || null);
          return;
        }

        if (joinRes.party) {
          setParty(joinRes.party);
        }
        setHasEnteredRoom(true);
      }

      if (options.isMicOn) {
        try {
          await watchPartyWebRTC.enableMicrophone(options.audioDeviceId);
        } catch (err: any) {
          showToast(err?.message || 'Microphone could not be enabled.', 'error');
        }
      }
      if (options.isCameraOn) {
        try {
          await watchPartyWebRTC.enableCamera(options.videoDeviceId);
        } catch (err: any) {
          showToast(err?.message || 'Camera could not be enabled.', 'error');
        }
      }
    } finally {
      setIsJoining(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (party?.id) {
      await watchPartyService.leaveParty(party.id, party.roomCode);
    }
    watchPartyWebRTC.leaveRoom();
    onNavigate('/watch-party');
  };

  const handleCopyLink = () => {
    const code = party?.roomCode || party?.customCode || preview?.roomCode || targetPartyId;
    const link = `${window.location.origin}/#/watch-party/${code}`;
    navigator.clipboard.writeText(link).catch(() => {});
    setCopiedLink(true);
    showToast('Room invitation link copied.', 'success');
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleSendReaction = (emoji: string) => {
    if (!party) return;
    watchPartyService.broadcastReaction(party.id, emoji);
  };

  // Manual Host / Guest Sync Helper
  const handleManualSync = async (forcedAction?: 'play' | 'pause' | 'sync') => {
    if (!party) return;
    const isHost = party.hostId === effectiveSelfId;

    if (isHost || party.settings.permissions.followersCanControlPlayback) {
      const known = playerAdapterRef.current?.getLastKnownState?.();
      const targetTime = known?.currentTime ?? party.playbackState.currentTime ?? 0;
      const nextPlaying =
        forcedAction === 'play'
          ? true
          : forcedAction === 'pause'
          ? false
          : party.playbackState.playing;

      await watchPartyService.broadcastPlaybackCommand(
        party.id,
        forcedAction || (nextPlaying ? 'play' : 'sync'),
        targetTime,
        {
          seasonNumber: party.playbackState.seasonNumber,
          episodeNumber: party.playbackState.episodeNumber,
          bufferStatus: nextPlaying ? 'playing' : 'ready'
        }
      );
      if (forcedAction === 'play') playerAdapterRef.current?.play(targetTime);
      if (forcedAction === 'pause') playerAdapterRef.current?.pause(targetTime);
      showToast('Playback state synchronized to room.', 'success');
    } else {
      const transit = party.playbackState.playing && party.playbackState.serverUpdatedAt
        ? Math.max(0, (Date.now() - party.playbackState.serverUpdatedAt) / 1000)
        : 0;
      applyRemotePlaybackToAdapter(
        party.playbackState.playing ? 'play' : 'pause',
        (party.playbackState.currentTime || 0) + transit
      );
      showToast('Resynchronized player to host timestamp.', 'info');
    }
  };

  if (previewError && !preview && !party) {
    return (
      <div className="min-h-screen bg-[#06070A] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-full max-w-md bg-[#0C0F16] border border-white/10 rounded-2xl p-8 space-y-5 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-400 flex items-center justify-center mx-auto">
            <WifiOff className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">Watch Party Server Unavailable</h2>
            <p className="text-xs text-slate-400 leading-relaxed">{previewError}</p>
          </div>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={loadPreview}
              className="flex-1 min-h-[42px] rounded-xl bg-white text-black hover:bg-slate-200 font-semibold text-xs cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/watch-party')}
              className="flex-1 min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs cursor-pointer"
            >
              Open Hub
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (notFoundError && !preview && !party) {
    return (
      <div className="min-h-screen bg-[#06070A] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-full max-w-md bg-[#0C0F16] border border-white/10 rounded-2xl p-8 space-y-5 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
            <AlertCircle className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">Watch Party Room Not Found</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              The Watch Party room code (<strong>{targetPartyId || 'invalid'}</strong>) was not found or has expired.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/watch-party')}
            className="w-full min-h-[42px] rounded-xl bg-white text-black hover:bg-slate-200 font-bold text-xs cursor-pointer"
          >
            Return to Watch Party Hub
          </button>
        </div>
      </div>
    );
  }

  if (waitingForHostApproval) {
    return (
      <div className="min-h-screen bg-[#06070A] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-full max-w-md bg-[#0C0F16] border border-white/10 rounded-2xl p-8 space-y-5 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
            <Shield className="w-7 h-7 animate-pulse" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">Waiting for Host Approval</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              The host of <strong>{party?.partyName || preview?.partyName || 'this Watch Party'}</strong> has enabled the waiting room. You will enter automatically once admitted.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="w-full min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs cursor-pointer"
          >
            Cancel &amp; Return to Hub
          </button>
        </div>
      </div>
    );
  }

  if (isLoadingPreview) {
    return (
      <div className="min-h-screen bg-[#06070A] flex flex-col items-center justify-center space-y-4 text-white text-xs font-mono">
        <div className="w-8 h-8 rounded-full border-2 border-white/20 border-t-white animate-spin" />
        <p>Connecting to Watch Party Room...</p>
      </div>
    );
  }

  if (!hasEnteredRoom || !party) {
    if (!preview) return null;
    const storedForRoom = watchPartyService.getStoredRoomSession(preview.id || targetPartyId);
    const isLikelyHost = Boolean(storedForRoom && storedForRoom.participantId === effectiveSelfId);

    return (
      <WatchPartyPreJoinScreen
        preview={preview}
        displayName={currentIdentity.name}
        isGuest={currentIdentity.isGuest}
        isHost={isLikelyHost}
        onDisplayNameChange={(name) => {
          if (!user) setGuestDisplayName(name);
        }}
        onEnterRoom={handleEnterRoom}
        onBack={() => onNavigate('/watch-party')}
        lockReason={lockReason}
        joinError={terminalMessage || joinError}
        isJoining={isJoining}
        ageRestriction={{
          allowed: roomContentDecision.allowed,
          reason: roomContentDecision.reason,
          maxBand: roomPolicy.maxAgeBand,
          region: roomPolicy.ratingRegion,
          classification: roomClassification
        }}
      />
    );
  }

  const isHost = party.hostId === effectiveSelfId;
  const roomCode = party.roomCode || party.customCode || party.id;

  return (
    <div className="min-h-screen bg-[#06070A] text-slate-100 flex flex-col overflow-x-hidden">
      {/* Compact Theater Header Bar */}
      <header className="bg-[#0C0F16] border-b border-white/10 px-4 py-3 flex items-center justify-between gap-3 shrink-0 z-40">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white transition-colors shrink-0 cursor-pointer"
            title="Leave Watch Party"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-white/10 text-white">
                {roomCode}
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 uppercase">
                {party.selectedServer}
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-200 border border-amber-500/25">
                Ceiling: ULTRA+ {roomPolicy.maxAgeBand}
              </span>
              <CertificationBadge
                certification={party.content.certification || party.content.contentRating}
                classification={roomClassification}
                type={party.content.type}
                region={roomPolicy.ratingRegion}
                size="xs"
                showRegion
                isEpisodeView={party.content.type === 'tv'}
              />
            </div>
            <h1 className="text-sm font-bold text-white truncate mt-0.5">
              {party.partyName} — <span className="text-slate-400 font-normal">{party.content.title}</span>
              {party.content.type === 'tv' && (
                <span className="text-slate-400 font-mono text-xs ml-1.5">
                  S{party.playbackState.seasonNumber || 1}E{party.playbackState.episodeNumber || 1}
                </span>
              )}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-[11px] font-mono text-slate-300">
            {connectionState === 'connected' ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span className="capitalize">{connectionState}</span>
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            className="px-3 py-1.5 rounded-lg bg-white text-black hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copiedLink ? 'Copied' : 'Invite'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white cursor-pointer"
            title="Room Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Theater Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Left/Center Stage */}
        <div className="flex-1 flex flex-col min-w-0 bg-black">
          <div className="relative w-full aspect-video bg-black flex items-center justify-center">
            {!roomContentDecision.allowed ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#06070A] space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
                  <Shield className="w-6 h-6" />
                </div>
                <div className="space-y-1.5 max-w-md">
                  <p className="text-xs font-bold uppercase tracking-wider text-rose-300">
                    Watch Party Age Restriction
                  </p>
                  <p className="text-sm font-semibold text-white">{party.content.title}</p>
                  <p className="text-xs text-slate-300 leading-relaxed">{roomContentDecision.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLeaveRoom}
                  className="px-4 py-2 rounded-lg bg-white text-black hover:bg-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Leave Room
                </button>
              </div>
            ) : embedUrl ? (
              <iframe
                ref={iframeRef}
                key={`${party.content.id}-${party.selectedServer}-${party.playbackState.seasonNumber || 0}-${party.playbackState.episodeNumber || 0}`}
                src={embedUrl}
                onLoad={handleIframeLoad}
                sandbox={sandboxPolicy.sandboxEnabled ? sandboxPolicy.sandboxTokens : undefined}
                className="w-full h-full border-0"
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media; accelerometer; gyroscope"
                allowFullScreen
              />
            ) : (
              <div className="text-slate-500 text-xs font-mono">Preparing player...</div>
            )}

            {/* Floating Reactions */}
            <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden">
              {activeReactions.map((r, i) => (
                <div
                  key={r.id}
                  className="absolute bottom-10 text-3xl animate-bounce"
                  style={{ left: `${25 + ((i * 17) % 50)}%` }}
                >
                  {r.emoji}
                </div>
              ))}
            </div>

            {/* Subtle Sync Status Pill */}
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/80 border border-white/10 text-[11px] font-mono text-slate-200 flex items-center gap-2 z-20">
              <span
                className={`w-2 h-2 rounded-full ${
                  syncStatus === 'synced' ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                }`}
              />
              <span>
                {syncStatus === 'synced'
                  ? `${providerCapability?.name || party.selectedServer} Room Sync`
                  : 'Synchronizing...'}
              </span>
            </div>
          </div>

          {/* Playback Sync Controls + Reactions Bar */}
          <div className="p-3 bg-[#0C0F16] border-t border-white/10 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              {(isHost || party.settings.permissions.followersCanControlPlayback) ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleManualSync('play')}
                    className="px-3 py-1.5 rounded-lg bg-white text-black hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Sync Play</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleManualSync('pause')}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Sync Pause</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleManualSync('sync')}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Resync to Host</span>
                </button>
              )}

              <div className="flex items-center gap-1 pl-1">
                {QUICK_REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleSendReaction(emoji)}
                    className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.12] text-base transition-transform hover:scale-110 cursor-pointer"
                    title={`React ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab('chat')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'chat' ? 'bg-white text-black' : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Chat ({party.chat.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('participants')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'participants' ? 'bg-white text-black' : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Viewers ({party.participants.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('queue')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'queue' ? 'bg-white text-black' : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
                }`}
              >
                <ListVideo className="w-3.5 h-3.5" />
                <span>Queue ({party.settings.queue?.length || 0})</span>
              </button>
            </div>
          </div>

          {/* Native WebRTC Voice & Video Call Mesh */}
          <div className="p-3 bg-[#080A0F] border-t border-white/10">
            <WatchPartyCallOverlay
              partyId={party.id}
              memberId={effectiveSelfId}
              memberName={currentIdentity.name}
              memberAvatar={currentIdentity.avatar}
              participants={party.participants}
              micAllowedByHost={party.settings.permissions.globalMicAllowed}
              cameraAllowedByHost={party.settings.permissions.globalCameraAllowed}
            />
          </div>
        </div>

        {/* Right Interactive Sidebar */}
        <aside className="w-full lg:w-96 h-[420px] lg:h-[calc(100vh-61px)] border-t lg:border-t-0 lg:border-l border-white/10 bg-[#080A0F] flex flex-col shrink-0">
          {activeTab === 'chat' && (
            <WatchPartyChat
              partyId={party.id}
              currentUser={{
                id: effectiveSelfId,
                profileId: currentIdentity.profileId,
                name: currentIdentity.name,
                avatar: currentIdentity.avatar
              }}
              messages={party.chat}
              enabled={party.settings.chatAvailable}
            />
          )}
          {activeTab === 'participants' && (
            <WatchPartyParticipants
              partyId={party.id}
              currentUserId={effectiveSelfId}
              isHost={isHost}
              participants={party.participants}
              waitingRoom={party.waitingRoom}
            />
          )}
          {activeTab === 'queue' && (
            <WatchPartyQueue
              partyId={party.id}
              currentTitle={party.content.title}
              currentUserId={effectiveSelfId}
              isHost={isHost}
              queue={party.settings.queue || []}
            />
          )}
        </aside>
      </div>

      <WatchPartySettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        party={party}
        isHost={isHost}
      />
    </div>
  );
};
