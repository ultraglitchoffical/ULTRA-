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
  const partyRef = useRef<WatchPartyData | null>(null);
  const effectiveSelfIdRef = useRef<string>('');
  const initialAutoPlayMapRef = useRef<Record<string, boolean>>({});
  const isRemoteCommandInFlightRef = useRef<boolean>(false);
  const lastProcessedCommandIdRef = useRef<string | null>(null);
  const lastProcessedRevisionRef = useRef<number>(0);
  const lastHeartbeatSentRef = useRef<number>(0);

  // Extract effective room code/ID and optional invitation token from URL/hash query
  const { targetPartyId, inviteTokenFromUrl } = useMemo(() => {
    let inviteToken = '';
    try {
      const hash = window.location.hash || '';
      const queryStr = hash.includes('?') ? hash.split('?')[1] : window.location.search.replace(/^\?/, '');
      const searchParams = new URLSearchParams(queryStr);
      inviteToken = (searchParams.get('invite') || '').trim();
      if (partyId && partyId !== 'join' && partyId !== 'create' && partyId !== 'hub') {
        return { targetPartyId: partyId, inviteTokenFromUrl: inviteToken };
      }
      return {
        targetPartyId: searchParams.get('code') || searchParams.get('id') || searchParams.get('room') || partyId,
        inviteTokenFromUrl: inviteToken
      };
    } catch {
      return { targetPartyId: partyId, inviteTokenFromUrl: '' };
    }
  }, [partyId]);

  // Identity (ULTRA+ Member OR Logged-Out Guest)
  const currentIdentity = useMemo(
    () => watchPartyService.resolveMemberIdentity(user, activeProfile, activeAgePolicy, guestDisplayName),
    [user, activeProfile, activeAgePolicy, guestDisplayName]
  );

  const effectiveSelfId = activeParticipantId || currentIdentity.id;
  partyRef.current = party;
  effectiveSelfIdRef.current = effectiveSelfId;

  // Monitor Socket.IO Connection State
  useEffect(() => {
    return watchPartyService.subscribeConnectionState(setConnectionState);
  }, []);

  // Load Room Preview on Mount / Target Change
  const loadPreview = useCallback(async () => {
    if (!targetPartyId || targetPartyId === 'join') {
      setIsLoadingPreview(false);
      setPreview(null);
      setNotFoundError(true);
      return;
    }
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
        watchPartyService.clearRoomSession(targetPartyId);
      } else {
        setPreview(found);
        const existingSession = watchPartyService.getStoredRoomSession(found.id || targetPartyId);
        if (existingSession && existingSession.participantId === currentIdentity.id) {
          setActiveParticipantId(existingSession.participantId);
        } else {
          setActiveParticipantId(currentIdentity.id);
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
  }, [targetPartyId, currentIdentity.id]);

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

  const subscribedRoomId = party?.id || preview?.id || null;
  const applyRemotePlaybackRef = useRef(applyRemotePlaybackToAdapter);
  applyRemotePlaybackRef.current = applyRemotePlaybackToAdapter;
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const previewCodeRef = useRef(preview?.roomCode);
  previewCodeRef.current = preview?.roomCode;

  // Subscribe to Active Watch Party Socket Events
  useEffect(() => {
    if (!subscribedRoomId || !sessionToken) return;

    let isMounted = true;

    const unsubscribe = watchPartyService.subscribeToParty(subscribedRoomId, sessionToken, {
      onSnapshot: (updatedParty) => {
        if (!isMounted) return;
        setParty(updatedParty);
        setNotFoundError(false);

        const selfId = effectiveSelfIdRef.current;
        const selfWaiting = updatedParty.waitingRoom?.some((p) => p.id === selfId);
        const selfJoined = updatedParty.participants?.some((p) => p.id === selfId);
        if (selfWaiting && !selfJoined) {
          setWaitingForHostApproval(true);
        } else if (selfJoined) {
          setWaitingForHostApproval(false);
        }
      },
      onPlaybackSync: (cmd) => {
        if (!isMounted) return;
        if (cmd.playbackState) {
          setParty((prev) =>
            prev
              ? {
                  ...prev,
                  playbackState: cmd.playbackState!
                }
              : prev
          );
        }

        if (cmd.senderId === effectiveSelfIdRef.current) return;
        if (cmd.commandId && cmd.commandId === lastProcessedCommandIdRef.current) return;
        if (cmd.revision && cmd.revision <= lastProcessedRevisionRef.current) return;

        if (cmd.commandId) lastProcessedCommandIdRef.current = cmd.commandId;
        if (cmd.revision) lastProcessedRevisionRef.current = cmd.revision;

        applyRemotePlaybackRef.current(cmd.action, cmd.time, cmd.sentAt, cmd.bufferStatus);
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
        showToastRef.current(`${payload.newHostName} is now the Watch Party host.`, 'info');
      },
      onAdmitted: (snapshot) => {
        if (!isMounted) return;
        setWaitingForHostApproval(false);
        setHasEnteredRoom(true);
        setParty(snapshot);
        showToastRef.current('You have been admitted to the Watch Party.', 'success');
      },
      onRejected: (reason) => {
        if (!isMounted) return;
        setWaitingForHostApproval(false);
        setHasEnteredRoom(false);
        setSessionToken(null);
        setLockReason('locked');
        setTerminalMessage(reason);
        watchPartyService.clearRoomSession(subscribedRoomId, previewCodeRef.current);
      },
      onKicked: (reason) => {
        if (!isMounted) return;
        watchPartyWebRTC.leaveRoom();
        watchPartyService.clearRoomSession(subscribedRoomId, previewCodeRef.current);
        setHasEnteredRoom(false);
        setSessionToken(null);
        setLockReason('banned');
        setTerminalMessage(reason);
      },
      onRoomEnded: (reason) => {
        if (!isMounted) return;
        watchPartyWebRTC.leaveRoom();
        watchPartyService.clearRoomSession(subscribedRoomId, previewCodeRef.current);
        setHasEnteredRoom(false);
        setSessionToken(null);
        setLockReason('ended');
        setTerminalMessage(reason);
      },
      onAuthRejected: (reason) => {
        if (!isMounted) return;
        watchPartyWebRTC.leaveRoom();
        watchPartyService.clearRoomSession(subscribedRoomId, previewCodeRef.current);
        setSessionToken(null);
        setHasEnteredRoom(false);
        setWaitingForHostApproval(false);
        setJoinError(reason || 'Your Watch Party session expired. Please rejoin the room.');
      },
      onRoomUnavailable: (reason) => {
        if (!isMounted) return;
        watchPartyWebRTC.leaveRoom();
        watchPartyService.clearRoomSession(subscribedRoomId, previewCodeRef.current);
        setSessionToken(null);
        setHasEnteredRoom(false);
        setLockReason('ended');
        setTerminalMessage(reason || 'This Watch Party room has ended or expired.');
      },
      onError: (err) => {
        if (!isMounted) return;
        showToastRef.current(err.message, 'error');
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [subscribedRoomId, sessionToken]);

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

  // Initialize Player Adapter when iframe loads (reads live refs so host transfer & permission updates never go stale)
  const handleIframeLoad = useCallback(() => {
    const currentParty = partyRef.current;
    if (!iframeRef.current || !currentParty) return;

    if (playerAdapterRef.current) {
      playerAdapterRef.current.dispose();
      playerAdapterRef.current = null;
    }

    const providerId = currentParty.selectedServer || currentParty.playbackState.providerId || 'vidzen';
    const adapter = createWatchPartyAdapter(providerId, iframeRef.current);

    if (adapter) {
      playerAdapterRef.current = adapter;

      adapter.subscribe((event: NormalisedPlayerEvent) => {
        const latestParty = partyRef.current;
        if (!latestParty || isRemoteCommandInFlightRef.current || adapter.isWithinRemoteSyncWindow?.()) {
          return;
        }

        const isHost = latestParty.hostId === effectiveSelfIdRef.current;
        const followersCanControl = latestParty.settings.permissions.followersCanControlPlayback;

        if (isHost || followersCanControl) {
          if (event.event === 'play' || event.event === 'pause' || event.event === 'seeked') {
            watchPartyService.broadcastPlaybackCommand(
              latestParty.id,
              event.event === 'seeked' ? 'seek' : event.event,
              event.currentTime,
              {
                seasonNumber: latestParty.playbackState.seasonNumber,
                episodeNumber: latestParty.playbackState.episodeNumber,
                bufferStatus: event.playing ? 'playing' : 'ready'
              }
            );
          } else if (event.event === 'timeupdate' && isHost && event.playing) {
            const now = Date.now();
            if (now - lastHeartbeatSentRef.current > 5000) {
              lastHeartbeatSentRef.current = now;
              watchPartyService.broadcastPlaybackCommand(latestParty.id, 'heartbeat', event.currentTime, {
                seasonNumber: latestParty.playbackState.seasonNumber,
                episodeNumber: latestParty.playbackState.episodeNumber,
                bufferStatus: 'playing'
              });
            }
          }
        }
      });

      adapter.requestStatus();
      // Sync newly joined participant to room's current playback state if already started
      if (currentParty.playbackState.currentTime > 1 || currentParty.playbackState.playing) {
        setTimeout(() => {
          const latest = partyRef.current;
          if (!latest) return;
          applyRemotePlaybackToAdapter(
            latest.playbackState.playing ? 'play' : 'pause',
            latest.playbackState.currentTime,
            latest.playbackState.serverUpdatedAt
          );
        }, 750);
      }
    }
  }, [applyRemotePlaybackToAdapter]);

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

  const embedContentId = party?.content?.tmdbId || party?.content?.id || 0;
  const embedContentType = party?.content?.type || 'movie';
  const embedSeason = party?.playbackState?.seasonNumber || 1;
  const embedEpisode = party?.playbackState?.episodeNumber || 1;
  const embedKey = party
    ? `${party.content.id}-${selectedProviderId}-${embedContentType === 'tv' ? `${embedSeason}-${embedEpisode}` : '0-0'}`
    : '';

  const embedUrl = useMemo(() => {
    if (!embedKey || !embedContentId || !roomContentDecision.allowed) return '';
    if (!(embedKey in initialAutoPlayMapRef.current)) {
      initialAutoPlayMapRef.current[embedKey] = Boolean(partyRef.current?.playbackState?.playing);
    }
    const initialAutoPlay = initialAutoPlayMapRef.current[embedKey];

    if (embedContentType === 'tv') {
      return buildEpisodeUrl(
        selectedProviderId,
        embedContentId,
        embedSeason,
        embedEpisode,
        undefined,
        { autoPlay: initialAutoPlay }
      );
    }
    return buildMovieUrl(selectedProviderId, embedContentId, undefined, { autoPlay: initialAutoPlay });
  }, [embedKey, embedContentId, embedContentType, selectedProviderId, embedSeason, embedEpisode, roomContentDecision.allowed]);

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
      const joinRes = await watchPartyService.joinParty(preview.id, {
        id: currentIdentity.id,
        profileId: currentIdentity.profileId,
        name: options.displayName || currentIdentity.name,
        avatar: currentIdentity.avatar,
        isGuest: currentIdentity.isGuest,
        password: options.password,
        inviteToken: inviteTokenFromUrl || undefined,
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

      if (
        joinRes.status === 'password_required' ||
        joinRes.status === 'invalid_password' ||
        joinRes.status === 'invalid_invite' ||
        joinRes.status === 'unauthorized' ||
        joinRes.status === 'forbidden_profile' ||
        joinRes.status === 'error'
      ) {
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

      const currentMedia = watchPartyWebRTC.getLocalState();
      if (options.isMicOn && !currentMedia.isMicOn) {
        try {
          await watchPartyWebRTC.enableMicrophone(options.audioDeviceId);
        } catch (err: any) {
          showToast(err?.message || 'Microphone could not be enabled.', 'error');
        }
      }
      if (options.isCameraOn && !currentMedia.isCameraOn) {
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

      const res = await watchPartyService.broadcastPlaybackCommand(
        party.id,
        forcedAction || (nextPlaying ? 'play' : 'sync'),
        targetTime,
        {
          seasonNumber: party.playbackState.seasonNumber,
          episodeNumber: party.playbackState.episodeNumber,
          bufferStatus: nextPlaying ? 'playing' : 'ready'
        }
      );
      if (!res.ok) {
        showToast(res.error || 'Unable to broadcast playback command.', 'error');
        return;
      }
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
      <div className="wp-full-min-h w-full bg-[#06070A] flex flex-col items-center p-4 sm:p-6 lg:p-10 text-center overflow-y-auto overflow-x-hidden">
        <div className="my-auto w-full max-w-md lg:max-w-xl bg-[#0C0F16] border border-white/10 rounded-2xl p-7 lg:p-9 space-y-5 shadow-2xl">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-400 flex items-center justify-center mx-auto">
            <WifiOff className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">Watch Party Server Unavailable</h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">{previewError}</p>
          </div>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={loadPreview}
              className="flex-1 min-h-[42px] rounded-xl bg-white text-black hover:bg-slate-200 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/watch-party')}
              className="flex-1 min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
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
      <div className="wp-full-min-h w-full bg-[#06070A] flex flex-col items-center p-4 sm:p-6 lg:p-10 text-center overflow-y-auto overflow-x-hidden">
        <div className="my-auto w-full max-w-md lg:max-w-xl bg-[#0C0F16] border border-white/10 rounded-2xl p-7 lg:p-9 space-y-5 shadow-2xl">
          <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">Watch Party Room Not Found</h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              The Watch Party room code (<strong>{targetPartyId || 'invalid'}</strong>) was not found or has expired.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/watch-party')}
            className="w-full min-h-[42px] rounded-xl bg-white text-black hover:bg-slate-200 font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            Return to Watch Party Hub
          </button>
        </div>
      </div>
    );
  }

  if (waitingForHostApproval) {
    return (
      <div className="wp-full-min-h w-full bg-[#06070A] flex flex-col items-center p-4 sm:p-6 lg:p-10 text-center overflow-y-auto overflow-x-hidden">
        <div className="my-auto w-full max-w-md lg:max-w-xl bg-[#0C0F16] border border-white/10 rounded-2xl p-7 lg:p-9 space-y-5 shadow-2xl">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
            <Shield className="w-6 h-6 animate-pulse" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">Waiting for Host Approval</h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              The host of <strong>{party?.partyName || preview?.partyName || 'this Watch Party'}</strong> has enabled the waiting room. You will enter automatically once admitted.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="w-full min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cancel &amp; Return to Hub
          </button>
        </div>
      </div>
    );
  }

  if (isLoadingPreview) {
    return (
      <div className="wp-full-min-h w-full bg-[#06070A] flex flex-col items-center justify-center p-6 space-y-4 text-white text-xs sm:text-sm font-mono">
        <div className="w-8 h-8 rounded-full border-2 border-white/20 border-t-white animate-spin" />
        <p>Connecting to Watch Party Room...</p>
      </div>
    );
  }

  if (!hasEnteredRoom || !party) {
    if (!preview) {
      return (
        <div className="wp-full-min-h w-full bg-[#06070A] flex flex-col items-center p-4 sm:p-6 lg:p-10 text-center overflow-y-auto overflow-x-hidden">
          <div className="my-auto w-full max-w-md lg:max-w-xl bg-[#0C0F16] border border-white/10 rounded-2xl p-7 lg:p-9 space-y-5 shadow-2xl">
            <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 text-slate-300 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-white">Watch Party Unavailable</h2>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                We could not load this Watch Party session. Retry or return to the Watch Party Hub.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={loadPreview}
                className="flex-1 min-h-[42px] rounded-xl bg-white text-black hover:bg-slate-200 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/watch-party')}
                className="flex-1 min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Hub
              </button>
            </div>
          </div>
        </div>
      );
    }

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
        onBack={() => {
          watchPartyWebRTC.leaveRoom();
          onNavigate('/watch-party');
        }}
        lockReason={lockReason}
        joinError={terminalMessage || joinError}
        isJoining={isJoining}
        hasInviteToken={Boolean(inviteTokenFromUrl)}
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
  const safeTitle = party.content?.title || 'Watch Party';
  const safePartyName = party.partyName || 'Watch Party';
  const safeChat = party.chat || [];
  const safeParticipants = party.participants || [];
  const safeQueue = party.settings?.queue || [];
  const followersCanControl = Boolean(party.settings?.permissions?.followersCanControlPlayback);

  return (
    <div className="wp-desktop-screen-lock w-full bg-[#06070A] text-slate-100 flex flex-col overflow-x-hidden">
      {/* Compact Theater Header Bar */}
      <header className="bg-[#0C0F16] border-b border-white/10 px-3 sm:px-5 lg:px-6 py-2.5 lg:py-3 flex items-center justify-between gap-3 shrink-0 z-40">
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
            <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono text-slate-400">
              <span className="text-white font-semibold uppercase tracking-wider">{roomCode}</span>
              <span>·</span>
              <span className="text-emerald-400 uppercase">{party.selectedServer || 'vidzen'}</span>
              <span>·</span>
              <span className="text-amber-300">ULTRA+ {roomPolicy.maxAgeBand}</span>
              <CertificationBadge
                certification={party.content?.certification || party.content?.contentRating}
                classification={roomClassification}
                type={party.content?.type || 'movie'}
                region={roomPolicy.ratingRegion}
                size="xs"
                showRegion
                isEpisodeView={party.content?.type === 'tv'}
              />
            </div>
            <h1 className="text-sm lg:text-base font-bold text-white truncate mt-0.5">
              {safePartyName} <span className="text-slate-400 font-normal">· {safeTitle}</span>
              {party.content?.type === 'tv' && (
                <span className="text-slate-400 font-mono text-xs ml-1.5 tabular-nums">
                  S{party.playbackState?.seasonNumber || 1}E{party.playbackState?.episodeNumber || 1}
                </span>
              )}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-slate-300 px-2">
            {connectionState === 'connected' ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            )}
            <span className="capitalize whitespace-nowrap">{connectionState.replace(/_/g, ' ')}</span>
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            className="px-3 py-1.5 rounded-lg bg-white text-black hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copiedLink ? 'Copied' : 'Invite'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white shrink-0 cursor-pointer"
            title="Room Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Theater Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left/Center Stage */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-black overflow-hidden">
          <div className="relative w-full aspect-video lg:aspect-auto lg:flex-1 lg:min-h-0 bg-black flex items-center justify-center overflow-hidden shrink-0 lg:shrink">
            {!roomContentDecision.allowed ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#06070A] space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
                  <Shield className="w-6 h-6" />
                </div>
                <div className="space-y-1.5 max-w-md">
                  <p className="text-xs font-bold uppercase tracking-wider text-rose-300">
                    Watch Party Age Restriction
                  </p>
                  <p className="text-sm font-semibold text-white">{safeTitle}</p>
                  <p className="text-xs text-slate-300 leading-relaxed">{roomContentDecision.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLeaveRoom}
                  className="px-4 py-2 rounded-lg bg-white text-black hover:bg-slate-200 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Leave Room
                </button>
              </div>
            ) : embedUrl ? (
              <iframe
                ref={iframeRef}
                key={embedKey}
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

            {/* Subtle Sync Status Indicator */}
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/80 border border-white/10 text-[11px] font-mono text-slate-200 flex items-center gap-2 z-20 pointer-events-none">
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
          <div className="px-3 sm:px-5 lg:px-6 py-2 lg:py-2.5 bg-[#0C0F16] border-t border-white/10 flex items-center justify-between flex-wrap gap-2 shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              {isHost || followersCanControl ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleManualSync('play')}
                    className="px-3 py-1.5 rounded-lg bg-white text-black hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Sync Play</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleManualSync('pause')}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Sync Pause</span>
                  </button>
                  {party.content?.type === 'tv' && (
                    <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-black/50 border border-white/10 text-[11px] font-mono text-slate-200 tabular-nums shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          const ep = Math.max(1, (party.playbackState?.episodeNumber || 1) - 1);
                          if (ep === (party.playbackState?.episodeNumber || 1)) return;
                          const res = await watchPartyService.broadcastPlaybackCommand(party.id, 'episode_change', 0, {
                            seasonNumber: party.playbackState?.seasonNumber || 1,
                            episodeNumber: ep
                          });
                          if (!res.ok) showToast(res.error || 'Could not change episode.', 'error');
                        }}
                        disabled={(party.playbackState?.episodeNumber || 1) <= 1}
                        className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.15] disabled:opacity-40 cursor-pointer"
                        title="Previous episode"
                      >
                        -Ep
                      </button>
                      <span className="px-1">
                        S{party.playbackState?.seasonNumber || 1}E{party.playbackState?.episodeNumber || 1}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          const ep = (party.playbackState?.episodeNumber || 1) + 1;
                          const res = await watchPartyService.broadcastPlaybackCommand(party.id, 'episode_change', 0, {
                            seasonNumber: party.playbackState?.seasonNumber || 1,
                            episodeNumber: ep
                          });
                          if (!res.ok) showToast(res.error || 'Could not change episode.', 'error');
                        }}
                        className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.15] cursor-pointer"
                        title="Next episode"
                      >
                        +Ep
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleManualSync('sync')}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Resync to Host</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 overflow-x-auto max-w-full">
              {QUICK_REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleSendReaction(emoji)}
                  className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.12] text-base transition-transform hover:scale-110 shrink-0 cursor-pointer"
                  title={`React ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          {/* Native WebRTC Voice & Video Call Mesh */}
          <div className="px-3 sm:px-5 lg:px-6 py-2 lg:py-2.5 bg-[#080A0F] border-t border-white/10 shrink-0">
            <WatchPartyCallOverlay
              partyId={party.id}
              memberId={effectiveSelfId}
              memberName={currentIdentity.name}
              memberAvatar={currentIdentity.avatar}
              participants={safeParticipants}
              micAllowedByHost={party.settings?.permissions?.globalMicAllowed !== false}
              cameraAllowedByHost={party.settings?.permissions?.globalCameraAllowed !== false}
            />
          </div>
        </div>

        {/* Right Interactive Sidebar */}
        <aside className="w-full lg:w-[420px] xl:w-[460px] 2xl:w-[540px] h-[440px] sm:h-[500px] lg:h-full lg:min-h-0 border-t lg:border-t-0 lg:border-l border-white/10 bg-[#080A0F] flex flex-col shrink-0 overflow-hidden">
          <div className="shrink-0 grid grid-cols-3 border-b border-white/10 bg-[#0C0F16]">
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`py-2.5 px-2 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'chat'
                  ? 'border-white text-white bg-white/[0.04]'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">Chat ({safeChat.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('participants')}
              className={`py-2.5 px-2 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'participants'
                  ? 'border-white text-white bg-white/[0.04]'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">Viewers ({safeParticipants.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('queue')}
              className={`py-2.5 px-2 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'queue'
                  ? 'border-white text-white bg-white/[0.04]'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <ListVideo className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">Queue ({safeQueue.length})</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {activeTab === 'chat' && (
              <WatchPartyChat
                partyId={party.id}
                currentUser={{
                  id: effectiveSelfId,
                  profileId: currentIdentity.profileId,
                  name: currentIdentity.name,
                  avatar: currentIdentity.avatar
                }}
                messages={safeChat}
                enabled={party.settings?.chatAvailable !== false}
              />
            )}
            {activeTab === 'participants' && (
              <WatchPartyParticipants
                partyId={party.id}
                currentUserId={effectiveSelfId}
                isHost={isHost}
                participants={safeParticipants}
                waitingRoom={party.waitingRoom || []}
              />
            )}
            {activeTab === 'queue' && (
              <WatchPartyQueue
                partyId={party.id}
                currentTitle={safeTitle}
                currentUserId={effectiveSelfId}
                isHost={isHost}
                queue={safeQueue}
              />
            )}
          </div>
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
