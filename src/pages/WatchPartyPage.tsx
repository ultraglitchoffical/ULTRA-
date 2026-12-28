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
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  RotateCcw,
  RotateCw,
  Video,
  Film,
  Tv,
  PanelRightOpen,
  PanelRightClose,
  Bell,
  BellOff
} from 'lucide-react';
import { resolveTmdbImageUrl } from '../utils/mediaUrl';
import { getPartyInviteLink } from '../utils/watchPartyUtils';
import {
  WatchPartyData,
  WatchPartyRoomPreview,
  QuickReactionEvent,
  WatchPartyConnectionState
} from '../types/watchParty';
import { watchPartyService } from '../services/watchPartyService';
import { watchPartySocketClient } from '../services/watchPartySocketClient';
import { watchPartyWebRTC } from '../services/watchPartyWebRTC';
import {
  buildMovieUrl,
  buildEpisodeUrl,
  getProviderSandboxPolicy,
  isAvengersDoomsday,
  AVENGERS_DOOMSDAY_LOCK_MESSAGE
} from '../services/playback/playbackService';
import {
  createWatchPartyAdapter,
  getWatchPartyProviderCapability,
  DEFAULT_WATCH_PARTY_PROVIDER_ID
} from '../services/playback/watchPartyAdapterFactory';
import {
  WatchPartyPlayerAdapter,
  NormalisedPlayerEvent,
  evaluateWatchPartyDrift
} from '../services/playback/WatchPartyPlayerAdapter';
import { buildCineSRCPlayerUrl } from '../services/playback/CineSRCProgressAdapter';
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
import { WatchPartyAvatar } from '../components/ui/WatchPartyAvatar';
import { PlayerProtectionScreen } from '../components/player/PlayerProtectionScreen';
import { PlaybackProtectionModal } from '../components/player/PlaybackProtectionModal';
import { browserProtectionService } from '../services/browserProtectionService';

const QUICK_REACTION_EMOJIS = ['❤️', '😂', '😲', '👏', '🔥', '😢', '👍'];

function formatMediaTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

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
  const [guestAvatar, setGuestAvatar] = useState<string | undefined>(
    () => watchPartyService.getStoredGuestAvatar()
  );

  const [connectionState, setConnectionState] = useState<WatchPartyConnectionState>('idle');
  const [activePage, setActivePage] = useState<'watch' | 'call' | 'chat' | 'participants' | 'queue'>('watch');
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(true);
  const [sidePanelTab, setSidePanelTab] = useState<'chat' | 'participants' | 'queue'>('chat');
  const [isLargeCallGrid, setIsLargeCallGrid] = useState(true);
  const [isImmersiveAutoFs, setIsImmersiveAutoFs] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'synced' | 'seeking' | 'out_of_sync'>('synced');
  const [activeReactions, setActiveReactions] = useState<QuickReactionEvent[]>([]);
  const [isReactionSfxEnabled, setIsReactionSfxEnabled] = useState(() => {
    try {
      return localStorage.getItem('ultra_wp_reaction_sfx') === '1';
    } catch {
      return false;
    }
  });

  // Live Player Progress & Volume State
  const [playbackTime, setPlaybackTime] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(0);
  const [isPlayingLocal, setIsPlayingLocal] = useState(false);
  const [playerVolume, setPlayerVolume] = useState(1);
  const [isPlayerMuted, setIsPlayerMuted] = useState(false);
  const [playerErrorMessage, setPlayerErrorMessage] = useState<string | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [iframeReloadNonce, setIframeReloadNonce] = useState(0);

  // Player Adapter & Sync Guards
  const movieStageRef = useRef<HTMLDivElement>(null);
  const hasTriggeredAutoFsRef = useRef<boolean>(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerAdapterRef = useRef<WatchPartyPlayerAdapter | null>(null);
  const partyRef = useRef<WatchPartyData | null>(null);
  const effectiveSelfIdRef = useRef<string>('');
  const initialAutoPlayMapRef = useRef<Record<string, boolean>>({});
  const initialResumeMapRef = useRef<Record<string, number>>({});
  const isRemoteCommandInFlightRef = useRef<boolean>(false);
  const lastProcessedCommandIdRef = useRef<string | null>(null);
  const lastProcessedRevisionRef = useRef<number>(0);
  const lastHeartbeatSentRef = useRef<number>(0);
  const appliedPlaybackRateRef = useRef<number>(1);
  const expectedPlayingRef = useRef<boolean>(false);
  const autoplayCheckTimerRef = useRef<number | null>(null);
  const internalEpisodeNavRef = useRef<{ season: number; episode: number; at: number } | null>(null);
  const iframeMountEpisodeRef = useRef<{ baseKey: string; season: number; episode: number } | null>(null);
  const prevConnectionStateRef = useRef<WatchPartyConnectionState>('idle');
  const prevChatLengthRef = useRef<number>(0);
  const reactionTimeoutsRef = useRef<number[]>([]);
  const reactionSfxRef = useRef<boolean>(isReactionSfxEnabled);
  reactionSfxRef.current = isReactionSfxEnabled;
  const recordedRecentRoomRef = useRef<string | null>(null);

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
    () =>
      watchPartyService.resolveMemberIdentity(
        user,
        activeProfile,
        activeAgePolicy,
        guestDisplayName,
        guestAvatar ?? null
      ),
    [user, activeProfile, activeAgePolicy, guestDisplayName, guestAvatar]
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
    if (
      isAvengersDoomsday(
        targetContent.tmdbId || targetContent.id,
        targetContent.title,
        (targetContent as any).imdbId,
        targetContent.type
      )
    ) {
      return { allowed: false, reason: AVENGERS_DOOMSDAY_LOCK_MESSAGE };
    }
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

  // Apply Incoming Authoritative Playback Event to Player Adapter (3-tier drift correction + autoplay check)
  const applyRemotePlaybackToAdapter = useCallback(
    (action: string, time: number, sentAt?: number, bufferStatus?: string, roomPlaybackRate?: number) => {
      const adapter = playerAdapterRef.current;
      const maxTransit = action === 'sync' ? 30 : 5;
      const transitSeconds = sentAt ? Math.max(0, Math.min(maxTransit, (Date.now() - sentAt) / 1000)) : 0;
      const baseRate = Number.isFinite(roomPlaybackRate) && (roomPlaybackRate as number) > 0
        ? (roomPlaybackRate as number)
        : 1;
      const adjustedTime = action === 'play' || action === 'heartbeat' || (action === 'sync' && expectedPlayingRef.current)
        ? Math.max(0, time + transitSeconds * baseRate)
        : Math.max(0, time);

      if (action === 'buffer') {
        setSyncStatus(bufferStatus === 'buffering' ? 'seeking' : 'synced');
        return;
      }

      if (!adapter) return;

      if (action === 'heartbeat') {
        const known = adapter.getLastKnownState?.();
        if (!known || known.lastUpdatedAt <= 0) {
          adapter.requestStatus();
          return;
        }
        const decision = evaluateWatchPartyDrift({
          targetTime: adjustedTime,
          localTime: known.currentTime,
          roomRate: baseRate,
          currentAppliedRate: appliedPlaybackRateRef.current,
          supportsRateAdjust: typeof adapter.setPlaybackRate === 'function'
        });

        if (decision.action === 'none') {
          setSyncStatus('synced');
          return;
        }

        if (decision.action === 'rate_adjust') {
          appliedPlaybackRateRef.current = decision.recommendedRate;
          adapter.setPlaybackRate?.(decision.recommendedRate);
          setSyncStatus('synced');
          return;
        }

        // Substantial drift (>= 2.5s): hard seek & restore room playback rate
        appliedPlaybackRateRef.current = baseRate;
        adapter.setPlaybackRate?.(baseRate);
        isRemoteCommandInFlightRef.current = true;
        adapter.seek(decision.targetTime ?? adjustedTime);
        setSyncStatus('seeking');
        setTimeout(() => {
          isRemoteCommandInFlightRef.current = false;
          setSyncStatus('synced');
        }, 800);
        return;
      }

      isRemoteCommandInFlightRef.current = true;
      if (appliedPlaybackRateRef.current !== baseRate) {
        appliedPlaybackRateRef.current = baseRate;
        adapter.setPlaybackRate?.(baseRate);
      }

      if (action === 'play') {
        expectedPlayingRef.current = true;
        setSyncStatus('seeking');
        adapter.play(adjustedTime);
        // Check shortly after whether browser autoplay policy blocked unmuted playback
        if (autoplayCheckTimerRef.current) {
          window.clearTimeout(autoplayCheckTimerRef.current);
        }
        if (typeof adapter.getPaused === 'function') {
          autoplayCheckTimerRef.current = window.setTimeout(() => {
            if (expectedPlayingRef.current) {
              playerAdapterRef.current?.getPaused?.();
            }
          }, 1100);
        }
      } else if (action === 'pause') {
        expectedPlayingRef.current = false;
        setAutoplayBlocked(false);
        setSyncStatus('synced');
        adapter.pause(adjustedTime);
      } else if (action === 'seek' || action === 'sync') {
        setSyncStatus('seeking');
        adapter.seek(adjustedTime);
      } else if (action === 'episode_change') {
        setAutoplayBlocked(false);
        setPlayerErrorMessage(null);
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
        setPlaybackTime(Number(updatedParty.playbackState?.currentTime || 0));
        if (Number(updatedParty.playbackState?.duration) > 0) {
          setPlaybackDuration(Number(updatedParty.playbackState.duration));
        }
        setIsPlayingLocal(Boolean(updatedParty.playbackState?.playing));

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
          setIsPlayingLocal(Boolean(cmd.playbackState.playing));
          setPlaybackTime(Number(cmd.playbackState.currentTime || cmd.time || 0));
          if (Number(cmd.playbackState.duration) > 0) {
            setPlaybackDuration(Number(cmd.playbackState.duration));
          }
        } else {
          if (cmd.action === 'play') setIsPlayingLocal(true);
          if (cmd.action === 'pause') setIsPlayingLocal(false);
          if (typeof cmd.time === 'number' && isFinite(cmd.time)) setPlaybackTime(cmd.time);
        }

        if (cmd.senderId === effectiveSelfIdRef.current) return;
        if (cmd.commandId && cmd.commandId === lastProcessedCommandIdRef.current) return;
        if (cmd.revision && cmd.revision <= lastProcessedRevisionRef.current) return;

        if (cmd.commandId) lastProcessedCommandIdRef.current = cmd.commandId;
        if (cmd.revision) lastProcessedRevisionRef.current = cmd.revision;

        if (cmd.action === 'episode_change') {
          setParty((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              playbackState: {
                ...prev.playbackState,
                seasonNumber: cmd.seasonNumber ?? prev.playbackState.seasonNumber,
                episodeNumber: cmd.episodeNumber ?? prev.playbackState.episodeNumber,
                currentTime: typeof cmd.time === 'number' ? cmd.time : 0
              }
            };
          });
        }

        applyRemotePlaybackRef.current(
          cmd.action,
          cmd.time,
          cmd.sentAt,
          cmd.bufferStatus,
          cmd.playbackRate ?? cmd.playbackState?.playbackRate
        );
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
        setActiveReactions((prev) => [...prev.slice(-12), reaction]);
        if (reactionSfxRef.current) {
          try {
            const Ctx = window.AudioContext || (window as any).webkitAudioContext;
            if (Ctx) {
              const ctx = new Ctx();
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.type = 'sine';
              osc.frequency.setValueAtTime(580, ctx.currentTime);
              osc.frequency.exponentialRampToValueAtTime(860, ctx.currentTime + 0.08);
              gain.gain.setValueAtTime(0.035, ctx.currentTime);
              gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start();
              osc.stop(ctx.currentTime + 0.13);
              osc.onended = () => ctx.close().catch(() => {});
            }
          } catch {}
        }
        const tid = window.setTimeout(() => {
          reactionTimeoutsRef.current = reactionTimeoutsRef.current.filter((id) => id !== tid);
          setActiveReactions((prev) => prev.filter((r) => r.id !== reaction.id));
        }, 3000);
        reactionTimeoutsRef.current.push(tid);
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

  // Cleanup WebRTC, player adapter & pending reaction timers on unmount
  useEffect(() => {
    return () => {
      reactionTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
      reactionTimeoutsRef.current = [];
      if (playerAdapterRef.current) {
        playerAdapterRef.current.dispose();
        playerAdapterRef.current = null;
      }
      watchPartyWebRTC.leaveRoom();
    };
  }, []);

  // Record entered room into real localStorage recent rooms history
  useEffect(() => {
    if (!hasEnteredRoom || !party) return;
    const code = party.roomCode || party.customCode || party.id;
    if (!code || recordedRecentRoomRef.current === code) return;
    recordedRecentRoomRef.current = code;
    watchPartyService.recordRecentRoom({
      roomCode: code,
      partyName: party.partyName || party.content?.title || 'Watch Party',
      title: party.content?.title || party.partyName || 'Watch Party',
      mediaType: party.content?.type === 'tv' ? 'tv' : 'movie',
      posterPath: party.content?.posterPath ?? null,
      backdropPath: party.content?.backdropPath ?? null,
      hostName: party.hostName
    });
  }, [hasEnteredRoom, party]);

  // Recover playback sync automatically when Socket.IO reconnects
  useEffect(() => {
    const prev = prevConnectionStateRef.current;
    prevConnectionStateRef.current = connectionState;
    if (
      connectionState === 'connected' &&
      (prev === 'reconnecting' || prev === 'disconnected' || prev === 'connection_failed')
    ) {
      const latest = partyRef.current;
      if (latest && playerAdapterRef.current) {
        applyRemotePlaybackToAdapter(
          latest.playbackState.playing ? 'play' : 'pause',
          latest.playbackState.currentTime,
          latest.playbackState.serverUpdatedAt,
          undefined,
          latest.playbackState.playbackRate
        );
      }
    }
  }, [connectionState, applyRemotePlaybackToAdapter]);

  // Clear pending autoplay check timer on unmount
  useEffect(() => {
    return () => {
      if (autoplayCheckTimerRef.current) {
        window.clearTimeout(autoplayCheckTimerRef.current);
      }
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

    setPlayerErrorMessage(null);
    setAutoplayBlocked(false);
    appliedPlaybackRateRef.current = currentParty.playbackState.playbackRate || 1;
    expectedPlayingRef.current = Boolean(currentParty.playbackState.playing);

    const providerId =
      currentParty.selectedServer ||
      currentParty.playbackState.providerId ||
      DEFAULT_WATCH_PARTY_PROVIDER_ID;
    const adapter = createWatchPartyAdapter(providerId, iframeRef.current);

    let initialRoomSyncDone = false;
    const runInitialRoomSync = () => {
      if (initialRoomSyncDone) return;
      initialRoomSyncDone = true;
      const latest = partyRef.current;
      if (!latest) return;
      if (latest.playbackState.currentTime > 1 || latest.playbackState.playing) {
        applyRemotePlaybackToAdapter(
          latest.playbackState.playing ? 'play' : 'pause',
          latest.playbackState.currentTime,
          latest.playbackState.serverUpdatedAt,
          undefined,
          latest.playbackState.playbackRate
        );
      }
    };

    if (adapter) {
      playerAdapterRef.current = adapter;

      adapter.subscribe((event: NormalisedPlayerEvent) => {
        if (typeof event.currentTime === 'number' && isFinite(event.currentTime)) {
          setPlaybackTime(event.currentTime);
        }
        if (typeof event.duration === 'number' && isFinite(event.duration) && event.duration > 0) {
          setPlaybackDuration(event.duration);
        }
        if (typeof event.playing === 'boolean') {
          setIsPlayingLocal(event.playing);
        }

        const latestParty = partyRef.current;
        if (!latestParty) return;

        // Handle lifecycle readiness & metadata (CineSRC emits ready / loadedmetadata)
        if (event.event === 'ready' || event.event === 'loadedmetadata') {
          setPlayerErrorMessage(null);
          runInitialRoomSync();
          return;
        }

        // Handle player errors honestly without silently switching the room provider
        if (event.event === 'error') {
          setPlayerErrorMessage(event.error || 'The video player reported a playback error.');
          return;
        }

        // Handle CineSRC getter responses (e.g. autoplay-restriction detection via getPaused)
        if (event.event === 'response') {
          if (event.command === 'getPaused' && typeof event.result === 'boolean') {
            if (event.result && expectedPlayingRef.current && latestParty.playbackState.playing) {
              setAutoplayBlocked(true);
            } else if (!event.result) {
              setAutoplayBlocked(false);
            }
          }
          return;
        }

        if (event.event === 'play') {
          setAutoplayBlocked(false);
        }

        const isHost = latestParty.hostId === effectiveSelfIdRef.current;
        const followersCanControl = latestParty.settings.permissions.followersCanControlPlayback;

        // Handle CineSRC TV episode navigation (authoritative broadcast vs unauthorized revert)
        if (event.event === 'nextepisode' && latestParty.content.type === 'tv') {
          const nextSeason = event.seasonNumber ?? latestParty.playbackState.seasonNumber ?? 1;
          const nextEpisode = event.episodeNumber ?? (latestParty.playbackState.episodeNumber ?? 1) + 1;

          if (isHost || followersCanControl) {
            if (event.internalNavigation) {
              internalEpisodeNavRef.current = { season: nextSeason, episode: nextEpisode, at: Date.now() };
            }
            setParty((prev) =>
              prev
                ? {
                    ...prev,
                    playbackState: {
                      ...prev.playbackState,
                      seasonNumber: nextSeason,
                      episodeNumber: nextEpisode,
                      currentTime: 0
                    }
                  }
                : prev
            );
            setPlaybackTime(0);
            watchPartyService.broadcastPlaybackCommand(latestParty.id, 'episode_change', 0, {
              seasonNumber: nextSeason,
              episodeNumber: nextEpisode,
              bufferStatus: 'ready'
            });
          } else {
            // Unauthorized viewer cannot drift to a different episode: revert iframe to room episode
            showToastRef.current('Only the host can change episodes in this Watch Party.', 'info');
            setIframeReloadNonce((n) => n + 1);
          }
          return;
        }

        if (isRemoteCommandInFlightRef.current || adapter.isWithinRemoteSyncWindow?.()) {
          return;
        }

        if (isHost || followersCanControl) {
          if (event.event === 'play' || event.event === 'pause' || event.event === 'seeked') {
            expectedPlayingRef.current = event.event === 'play' ? true : event.event === 'pause' ? false : event.playing;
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
          } else if (event.event === 'ended') {
            expectedPlayingRef.current = false;
            watchPartyService.broadcastPlaybackCommand(latestParty.id, 'pause', event.currentTime, {
              seasonNumber: latestParty.playbackState.seasonNumber,
              episodeNumber: latestParty.playbackState.episodeNumber,
              bufferStatus: 'ready'
            });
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
      // Fallback sync timer for providers that do not emit a separate ready event (e.g., VidZen)
      if (providerId !== 'cinesrc' && (currentParty.playbackState.currentTime > 1 || currentParty.playbackState.playing)) {
        setTimeout(() => runInitialRoomSync(), 750);
      }
    }
  }, [applyRemotePlaybackToAdapter]);

  // Construct Provider Embed URL & Per-Provider Iframe Sandbox Policy
  const selectedProviderId = party?.selectedServer || DEFAULT_WATCH_PARTY_PROVIDER_ID;
  const sandboxPolicy = useMemo(
    () => getProviderSandboxPolicy(selectedProviderId),
    [selectedProviderId]
  );
  const providerCapability = useMemo(
    () => getWatchPartyProviderCapability(selectedProviderId),
    [selectedProviderId]
  );

  const [protectionPrefVersion, setProtectionPrefVersion] = useState(0);
  const [isProtectionModalOpen, setIsProtectionModalOpen] = useState(false);

  useEffect(() => {
    return browserProtectionService.subscribe(() => {
      setProtectionPrefVersion((v) => v + 1);
    });
  }, []);

  const showPrePlaybackProtection = useMemo(() => {
    void protectionPrefVersion;
    return browserProtectionService.shouldShowPrePlaybackProtection(
      selectedProviderId,
      activeProfile?.id
    ).shouldShow;
  }, [selectedProviderId, activeProfile?.id, protectionPrefVersion]);

  const embedContentId = party?.content?.tmdbId || party?.content?.id || 0;
  const embedContentType = party?.content?.type || 'movie';
  const embedSeason = party?.playbackState?.seasonNumber || 1;
  const embedEpisode = party?.playbackState?.episodeNumber || 1;

  // Preserve mounted CineSRC iframe across internal episode navigation so it doesn't reload unnecessarily
  const baseMountKey = party ? `${party.content.id}-${selectedProviderId}-${iframeReloadNonce}` : '';
  let mountSeason = embedSeason;
  let mountEpisode = embedEpisode;
  if (party && embedContentType === 'tv') {
    const internalNav = internalEpisodeNavRef.current;
    const isRecentInternalMatch =
      selectedProviderId === 'cinesrc' &&
      internalNav &&
      internalNav.season === embedSeason &&
      internalNav.episode === embedEpisode &&
      Date.now() - internalNav.at < 15_000;

    if (
      isRecentInternalMatch &&
      iframeMountEpisodeRef.current &&
      iframeMountEpisodeRef.current.baseKey === baseMountKey
    ) {
      mountSeason = iframeMountEpisodeRef.current.season;
      mountEpisode = iframeMountEpisodeRef.current.episode;
    } else {
      iframeMountEpisodeRef.current = { baseKey: baseMountKey, season: embedSeason, episode: embedEpisode };
    }
  }

  const embedKey = party
    ? `${baseMountKey}-${embedContentType === 'tv' ? `${mountSeason}-${mountEpisode}` : '0-0'}`
    : '';

  const embedUrl = useMemo(() => {
    if (!embedKey || !embedContentId || !roomContentDecision.allowed || showPrePlaybackProtection) return '';
    const latestParty = partyRef.current;
    if (!(embedKey in initialAutoPlayMapRef.current)) {
      initialAutoPlayMapRef.current[embedKey] = Boolean(latestParty?.playbackState?.playing);
    }
    if (!(embedKey in initialResumeMapRef.current)) {
      const baseTime = Number(latestParty?.playbackState?.currentTime || 0);
      const transit =
        latestParty?.playbackState?.playing && latestParty?.playbackState?.serverUpdatedAt
          ? Math.max(0, Math.min(30, (Date.now() - latestParty.playbackState.serverUpdatedAt) / 1000))
          : 0;
      initialResumeMapRef.current[embedKey] = Math.floor(baseTime + transit);
    }
    const initialAutoPlay = initialAutoPlayMapRef.current[embedKey];
    const initialResume = initialResumeMapRef.current[embedKey];
    const canControlNow = Boolean(
      latestParty &&
        (latestParty.hostId === effectiveSelfIdRef.current ||
          latestParty.settings?.permissions?.followersCanControlPlayback)
    );

    try {
      if (selectedProviderId === 'cinesrc') {
        return buildCineSRCPlayerUrl({
          tmdbId: embedContentId,
          type: embedContentType,
          seasonNumber: embedContentType === 'tv' ? mountSeason : undefined,
          episodeNumber: embedContentType === 'tv' ? mountEpisode : undefined,
          autoplay: initialAutoPlay,
          autonext: embedContentType === 'tv' ? canControlNow : false,
          disableContinuePrompt: true,
          resumeSeconds: initialResume >= 5 ? initialResume : undefined
        });
      }
      if (embedContentType === 'tv') {
        return buildEpisodeUrl(
          selectedProviderId,
          embedContentId,
          mountSeason,
          mountEpisode,
          undefined,
          { autoPlay: initialAutoPlay }
        );
      }
      return buildMovieUrl(selectedProviderId, embedContentId, undefined, { autoPlay: initialAutoPlay });
    } catch (err) {
      console.warn('[WatchPartyPage] URL generation error:', err);
      return '';
    }
  }, [embedKey, embedContentId, embedContentType, selectedProviderId, mountSeason, mountEpisode, roomContentDecision.allowed, showPrePlaybackProtection]);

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

    if (!user) {
      if (options.displayName.trim()) {
        setGuestDisplayName(options.displayName.trim());
        watchPartyService.saveGuestDisplayName(options.displayName.trim());
      }
      watchPartyService.saveGuestAvatar(guestAvatar);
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

  const handleCopyLink = async () => {
    const code = party?.roomCode || party?.customCode || preview?.roomCode || targetPartyId;
    const link = getPartyInviteLink({ id: party?.id || preview?.id, roomCode: code });
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      showToast('Room invitation link copied.', 'success');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      showToast('Could not copy link automatically. Share code: ' + code, 'error');
    }
  };

  const handleToggleReactionSfx = () => {
    setIsReactionSfxEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ultra_wp_reaction_sfx', next ? '1' : '0');
      } catch {}
      showToast(next ? 'Reaction sound effects enabled.' : 'Reaction sound effects muted.', 'info');
      return next;
    });
  };

  const handleSendReaction = (emoji: string) => {
    if (!party) return;
    watchPartyService.broadcastReaction(party.id, emoji);
  };

  // Smooth local timestamp tick between heartbeats while playing
  useEffect(() => {
    if (!isPlayingLocal) return;
    const timer = setInterval(() => {
      setPlaybackTime((t) => {
        const max = playbackDuration > 0 ? playbackDuration : Infinity;
        return Math.min(max, t + 1);
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isPlayingLocal, playbackDuration]);

  // Track Fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Host option: auto-enter immersive cinema fullscreen when users join
  useEffect(() => {
    if (!hasEnteredRoom || !party?.settings?.autoFullscreenOnJoin || hasTriggeredAutoFsRef.current) {
      return;
    }
    hasTriggeredAutoFsRef.current = true;
    setActivePage('watch');
    setIsImmersiveAutoFs(true);
  }, [hasEnteredRoom, party?.settings?.autoFullscreenOnJoin]);

  // Apply/clean up document immersive fullscreen class & Escape shortcut
  useEffect(() => {
    if (!isImmersiveAutoFs || activePage !== 'watch') {
      document.documentElement.classList.remove('ultra-auto-fs-active');
      return;
    }
    document.documentElement.classList.add('ultra-auto-fs-active');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsImmersiveAutoFs(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.documentElement.classList.remove('ultra-auto-fs-active');
    };
  }, [isImmersiveAutoFs, activePage]);

  // Track unread chat messages whenever user is not actively viewing Chat
  const chatLength = party?.chat?.length || 0;
  const isChatVisible =
    activePage === 'chat' ||
    (activePage === 'watch' && isSidePanelOpen && sidePanelTab === 'chat' && !isImmersiveAutoFs);

  useEffect(() => {
    const delta = chatLength - prevChatLengthRef.current;
    prevChatLengthRef.current = chatLength;
    if (delta <= 0) return;

    if (!isChatVisible) {
      setUnreadChatCount((c) => c + delta);
    }
  }, [chatLength, isChatVisible]);

  const openChatPanel = useCallback(() => {
    setIsImmersiveAutoFs(false);
    setActivePage('chat');
    setUnreadChatCount(0);
  }, []);

  const selectPage = useCallback((page: 'watch' | 'call' | 'chat' | 'participants' | 'queue') => {
    if (page !== 'watch') {
      setIsImmersiveAutoFs(false);
    }
    if (page === 'chat') {
      setUnreadChatCount(0);
    }
    setActivePage(page);
  }, []);

  // Manual Host / Guest Sync & Seek Controls
  const handleManualSync = async (forcedAction?: 'play' | 'pause' | 'sync') => {
    if (!party) return;
    const isHost = party.hostId === effectiveSelfId;

    if (isHost || party.settings.permissions.followersCanControlPlayback) {
      const known = playerAdapterRef.current?.getLastKnownState?.();
      const targetTime = known?.currentTime ?? playbackTime ?? party.playbackState.currentTime ?? 0;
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
      if (forcedAction === 'play') {
        playerAdapterRef.current?.play(targetTime);
        setIsPlayingLocal(true);
      }
      if (forcedAction === 'pause') {
        playerAdapterRef.current?.pause(targetTime);
        setIsPlayingLocal(false);
      }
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

  const handleSeekTo = async (targetTimeSeconds: number) => {
    if (!party) return;
    const clamped = Math.max(0, playbackDuration > 0 ? Math.min(playbackDuration, targetTimeSeconds) : targetTimeSeconds);
    setPlaybackTime(clamped);
    playerAdapterRef.current?.seek(clamped);

    const isHost = party.hostId === effectiveSelfId;
    if (isHost || party.settings.permissions.followersCanControlPlayback) {
      const res = await watchPartyService.broadcastPlaybackCommand(party.id, 'seek', clamped, {
        seasonNumber: party.playbackState.seasonNumber,
        episodeNumber: party.playbackState.episodeNumber,
        bufferStatus: isPlayingLocal ? 'playing' : 'ready'
      });
      if (!res.ok) {
        showToast(res.error || 'Unable to seek for room.', 'error');
      }
    }
  };

  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setPlayerVolume(clamped);
    const muted = clamped === 0;
    setIsPlayerMuted(muted);
    playerAdapterRef.current?.setMuted?.(muted);
    playerAdapterRef.current?.setVolume?.(clamped);
  };

  const handleTogglePlayerMute = () => {
    const nextMuted = !isPlayerMuted;
    setIsPlayerMuted(nextMuted);
    playerAdapterRef.current?.setMuted?.(nextMuted);
    if (!nextMuted && playerVolume === 0) {
      setPlayerVolume(0.75);
      playerAdapterRef.current?.setVolume?.(0.75);
    }
  };

  const handleToggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      setIsImmersiveAutoFs(false);
      return;
    }
    if (isImmersiveAutoFs) {
      setIsImmersiveAutoFs(false);
      return;
    }
    const el = movieStageRef.current;
    if (el && typeof el.requestFullscreen === 'function') {
      el.requestFullscreen().catch(() => {
        setIsImmersiveAutoFs(true);
      });
    } else {
      setIsImmersiveAutoFs(true);
    }
  };

  if (previewError && !preview && !party) {
    return (
      <div className="wp-full-min-h w-full bg-[#06070A] flex flex-col items-center p-4 sm:p-6 lg:p-10 text-center overflow-y-auto overflow-x-hidden">
        <div data-tv-zone="wp-preview-error" className="my-auto w-full max-w-md lg:max-w-xl bg-[#0C0F16] border border-white/10 rounded-2xl p-7 lg:p-9 space-y-5 shadow-2xl">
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
        <div data-tv-zone="wp-not-found" className="my-auto w-full max-w-md lg:max-w-xl bg-[#0C0F16] border border-white/10 rounded-2xl p-7 lg:p-9 space-y-5 shadow-2xl">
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
        <div data-tv-zone="wp-waiting-approval" className="my-auto w-full max-w-md lg:max-w-xl bg-[#0C0F16] border border-white/10 rounded-2xl p-7 lg:p-9 space-y-5 shadow-2xl">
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
          <div data-tv-zone="wp-unavailable" className="my-auto w-full max-w-md lg:max-w-xl bg-[#0C0F16] border border-white/10 rounded-2xl p-7 lg:p-9 space-y-5 shadow-2xl">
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
        avatar={currentIdentity.avatar}
        isGuest={currentIdentity.isGuest}
        isHost={isLikelyHost}
        onDisplayNameChange={(name) => {
          if (!user) setGuestDisplayName(name);
        }}
        onGuestAvatarChange={
          !user
            ? (av) => {
                setGuestAvatar(av);
                watchPartyService.saveGuestAvatar(av);
              }
            : undefined
        }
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
  const canControlPlayback = isHost || Boolean(party.settings?.permissions?.followersCanControlPlayback);
  const roomCode = party.roomCode || party.customCode || party.id;
  const safeTitle = party.content?.title || 'Watch Party';
  const safePartyName = party.partyName || 'Watch Party';
  const safeChat = party.chat || [];
  const safeParticipants = party.participants || [];
  const maxParticipants = Math.max(party.settings?.maxParticipants || 25, safeParticipants.length);
  const displayProviderName =
    providerCapability?.name ||
    ((party.selectedServer || DEFAULT_WATCH_PARTY_PROVIDER_ID) === 'cinesrc'
      ? 'CineSRC'
      : (party.selectedServer || DEFAULT_WATCH_PARTY_PROVIDER_ID) === 'vidzen'
      ? 'VidZen'
      : String(party.selectedServer || DEFAULT_WATCH_PARTY_PROVIDER_ID).toUpperCase());
  const safeQueue = party.settings?.queue || [];
  const sliderMax = playbackDuration > 0 ? playbackDuration : Math.max(3600, playbackTime + 120);

  const isWatchActive = activePage === 'watch';
  const isCallActive = activePage === 'call';

  const movieSectionElement = (
    <section
      ref={movieStageRef}
      aria-hidden={!isWatchActive}
      className={
        isWatchActive
          ? isImmersiveAutoFs
            ? 'fixed inset-0 z-50 w-screen h-[100dvh] flex flex-col bg-black overflow-hidden'
            : 'relative z-10 w-full h-full flex flex-col bg-black min-w-0 min-h-0 overflow-hidden'
          : 'absolute inset-0 z-0 opacity-0 pointer-events-none flex flex-col bg-black min-w-0 min-h-0 overflow-hidden'
      }
    >
      {/* Prominent Movie / TV Stage */}
      <div className="relative w-full flex-1 min-h-0 bg-black flex items-center justify-center overflow-hidden">
        {!roomContentDecision.allowed ? (
          <div data-tv-zone="wp-age-blocked" className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#06070A] space-y-4">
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
        ) : showPrePlaybackProtection ? (
          <PlayerProtectionScreen
            providerId={selectedProviderId}
            providerName={providerCapability?.name || selectedProviderId}
            profileId={activeProfile?.id}
            isAutoFsActive={isImmersiveAutoFs && isWatchActive}
            onExitAutoFs={() => setIsImmersiveAutoFs(false)}
            onContinue={(dontShowAgain) => {
              if (dontShowAgain) {
                browserProtectionService.setProtectionDismissed(true, activeProfile?.id);
              }
              browserProtectionService.acknowledgeForSession(activeProfile?.id);
            }}
            onOpenHelpCentre={() => setIsProtectionModalOpen(true)}
          />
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

        {/* Live Sync Status Indicator */}
        <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-sm text-[11px] font-medium text-slate-200 flex items-center gap-2 z-20 pointer-events-none">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              playerErrorMessage
                ? 'bg-rose-400'
                : syncStatus === 'seeking'
                ? 'bg-amber-400 animate-pulse'
                : isPlayingLocal
                ? 'bg-emerald-400'
                : 'bg-slate-400'
            }`}
          />
          <span>
            {playerErrorMessage
              ? 'Player error'
              : syncStatus === 'seeking'
              ? 'Syncing...'
              : `${providerCapability?.name || party.selectedServer} · ${isPlayingLocal ? 'Playing' : 'Paused'}`}
          </span>
        </div>

        {/* Autoplay Restriction Recovery Prompt */}
        {autoplayBlocked && !playerErrorMessage && embedUrl && (
          <div className="absolute inset-0 z-[25] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 pointer-events-auto">
            <button
              type="button"
              onClick={() => {
                setAutoplayBlocked(false);
                const latest = partyRef.current;
                const transit =
                  latest?.playbackState?.playing && latest?.playbackState?.serverUpdatedAt
                    ? Math.max(0, (Date.now() - latest.playbackState.serverUpdatedAt) / 1000)
                    : 0;
                const targetTime = (latest?.playbackState?.currentTime || playbackTime || 0) + transit;
                playerAdapterRef.current?.play(targetTime);
              }}
              className="px-5 py-3 rounded-xl bg-white text-black hover:bg-slate-200 font-semibold text-sm flex items-center gap-2 shadow-2xl cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Resume Synchronized Playback</span>
            </button>
          </div>
        )}

        {/* Honest Player Error Banner (never auto-switches room provider without host action) */}
        {playerErrorMessage && embedUrl && (
          <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-[25] rounded-xl bg-[#0C0F16]/95 border border-rose-500/35 px-4 py-3 flex items-start gap-3 shadow-2xl">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs font-semibold text-rose-100">Playback Sync Warning</p>
              <p className="text-[11px] text-slate-300 leading-snug">{playerErrorMessage}</p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPlayerErrorMessage(null);
                    setIframeReloadNonce((n) => n + 1);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white text-black text-[11px] font-semibold hover:bg-slate-200 cursor-pointer"
                >
                  Reload Player
                </button>
                {isHost && selectedProviderId === 'cinesrc' && (
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    className="px-2.5 py-1 rounded-lg bg-white/10 text-white text-[11px] font-medium hover:bg-white/20 cursor-pointer"
                  >
                    Switch to Fallback
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Floating Navigation HUD while Auto-Fullscreen is active */}
        {isImmersiveAutoFs && isWatchActive && (
          <div data-tv-zone="wp-auto-fs-hud" className="absolute top-3 right-3 z-30 flex items-center gap-1.5 px-2 py-1 rounded-xl bg-black/80 backdrop-blur-md border border-white/15 shadow-xl">
            <button
              type="button"
              onClick={() => selectPage('call')}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Call ({safeParticipants.length})</span>
            </button>
            <button
              type="button"
              onClick={openChatPanel}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chat{unreadChatCount > 0 ? ` (${unreadChatCount})` : ''}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsImmersiveAutoFs(false)}
              className="px-2.5 py-1 rounded-lg bg-white text-black hover:bg-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Minimize className="w-3.5 h-3.5" />
              <span>Exit Fullscreen</span>
            </button>
          </div>
        )}
      </div>

      {/* Movie Control Strip: Timeline Progress, Play/Pause/Seek, Volume, Fullscreen & Reactions */}
      <div className="px-3 sm:px-4 py-2 bg-[#0C0F16] border-t border-white/10 space-y-2 shrink-0">
        {/* Progress & Seek Scrubber */}
        <div data-tv-zone="wp-player-timeline" className="flex items-center gap-2.5">
          <span className="text-[11px] font-mono text-slate-300 tabular-nums shrink-0">
            {formatMediaTimestamp(playbackTime)}
          </span>
          <input
            type="range"
            min={0}
            max={sliderMax}
            value={Math.min(playbackTime, sliderMax)}
            disabled={!canControlPlayback}
            onChange={(e) => {
              const val = Number(e.target.value);
              handleSeekTo(val);
            }}
            aria-label="Playback timeline"
            className={`flex-1 h-1.5 rounded-lg appearance-none bg-white/15 accent-white ${
              canControlPlayback ? 'cursor-pointer' : 'cursor-default opacity-80'
            }`}
          />
          <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
            {playbackDuration > 0 ? formatMediaTimestamp(playbackDuration) : '--:--'}
          </span>
        </div>

        {/* Primary Playback, Volume, Fullscreen & Reactions Row */}
        <div data-tv-zone="wp-player-actions" className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {canControlPlayback ? (
              <>
                <button
                  type="button"
                  onClick={() => handleManualSync(isPlayingLocal ? 'pause' : 'play')}
                  className="px-3 py-1.5 rounded-lg bg-white text-black hover:bg-slate-200 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isPlayingLocal ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSeekTo(Math.max(0, playbackTime - 15))}
                  title="Seek backward 15 seconds"
                  className="px-2 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 text-[11px] font-mono flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>15s</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSeekTo(playbackTime + 15)}
                  title="Seek forward 15 seconds"
                  className="px-2 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 text-[11px] font-mono flex items-center gap-1 cursor-pointer"
                >
                  <span>15s</span>
                  <RotateCw className="w-3 h-3" />
                </button>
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

            {/* Volume Controls */}
            <div className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/[0.04] border border-white/10">
              <button
                type="button"
                onClick={handleTogglePlayerMute}
                title={isPlayerMuted ? 'Unmute player' : 'Mute player'}
                aria-label={isPlayerMuted ? 'Unmute player' : 'Mute player'}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                {isPlayerMuted || playerVolume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isPlayerMuted ? 0 : playerVolume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Player volume"
                className="w-16 h-1 accent-white cursor-pointer"
              />
            </div>

            {/* TV Episode Switcher */}
            {canControlPlayback && party.content?.type === 'tv' && (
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
                >
                  +Ep
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen player'}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen player'}
              className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 cursor-pointer"
            >
              {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto max-w-full">
            {QUICK_REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleSendReaction(emoji)}
                className="p-1.5 rounded-lg hover:bg-white/[0.1] text-base transition-transform hover:scale-110 shrink-0 cursor-pointer"
                title={`React ${emoji}`}
              >
                {emoji}
              </button>
            ))}
            <button
              type="button"
              onClick={handleToggleReactionSfx}
              title={isReactionSfxEnabled ? 'Mute reaction SFX' : 'Enable reaction SFX'}
              aria-label={isReactionSfxEnabled ? 'Mute reaction sound effects' : 'Enable reaction sound effects'}
              className={`ml-1 p-1.5 rounded-lg border shrink-0 cursor-pointer transition-colors ${
                isReactionSfxEnabled
                  ? 'bg-white text-black border-white'
                  : 'border-white/[0.1] text-slate-500 hover:text-white'
              }`}
            >
              {isReactionSfxEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Movie Poster, Metadata & Host Info Bar */}
        <div className="hidden sm:flex items-center justify-between gap-3 pt-1.5 border-t border-white/10 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            {party.content?.posterPath ? (
              <img
                src={resolveTmdbImageUrl(party.content?.posterPath, 'w185')}
                alt={safeTitle}
                referrerPolicy="no-referrer"
                className="w-7 h-10 object-cover rounded bg-slate-800 shrink-0"
              />
            ) : (
              <div className="w-7 h-10 rounded bg-white/[0.06] flex items-center justify-center shrink-0 text-slate-400">
                {party.content?.type === 'tv' ? <Tv className="w-3.5 h-3.5" /> : <Film className="w-3.5 h-3.5" />}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-semibold text-white truncate">
                {safeTitle}
                {party.content?.year ? <span className="text-slate-400 font-normal ml-1.5">({party.content.year})</span> : null}
              </p>
              <div className="text-[11px] text-slate-400 truncate flex items-center gap-1.5">
                <WatchPartyAvatar name={party.hostName || 'Host'} avatar={party.hostAvatar} size="xs" />
                <span>Host: {party.hostName || 'Host'}</span>
                <span>·</span>
                <span className="tabular-nums">
                  {safeParticipants.length.toLocaleString()} / {maxParticipants.toLocaleString()} viewers
                </span>
              </div>
            </div>
          </div>

          <span className="text-[11px] font-mono text-slate-400 shrink-0">
            Room {roomCode} · {displayProviderName} · {party.privacy === 'public' ? 'Public' : 'Private'}
          </span>
        </div>
      </div>
    </section>
  );

  const callSectionElement = (
    <section
      aria-hidden={!isCallActive}
      className={
        isCallActive
          ? 'relative z-10 w-full h-full bg-[#0A0C12] min-w-0 min-h-0 flex flex-col overflow-hidden'
          : 'absolute inset-0 z-0 opacity-0 pointer-events-none w-full h-full bg-[#0A0C12] min-w-0 min-h-0 flex flex-col overflow-hidden'
      }
    >
      <WatchPartyCallOverlay
        partyId={party.id}
        memberId={effectiveSelfId}
        memberName={currentIdentity.name}
        memberAvatar={currentIdentity.avatar}
        participants={safeParticipants}
        maxParticipants={maxParticipants}
        micAllowedByHost={party.settings?.permissions?.globalMicAllowed !== false}
        cameraAllowedByHost={party.settings?.permissions?.globalCameraAllowed !== false}
        unreadChatCount={unreadChatCount}
        expanded={isLargeCallGrid}
        onToggleExpand={() => setIsLargeCallGrid((v) => !v)}
        onOpenChat={openChatPanel}
        onOpenInvite={handleCopyLink}
        onLeaveCall={handleLeaveRoom}
      />
    </section>
  );

  const showReconnectBanner =
    connectionState === 'reconnecting' ||
    connectionState === 'disconnected' ||
    connectionState === 'connection_failed';

  return (
    <div className="wp-desktop-screen-lock w-full bg-[#06070A] text-slate-100 flex flex-col overflow-hidden">
      {/* Compact Cinema Room Header */}
      <header
        data-tv-zone="wp-room-header"
        className="bg-[#0B0D12] border-b border-white/[0.08] px-3 sm:px-5 lg:px-6 py-2.5 flex items-center justify-between gap-3 shrink-0 z-40"
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors shrink-0 cursor-pointer"
            title="Leave Watch Party"
            aria-label="Leave Watch Party"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-semibold text-white truncate">
              {safePartyName} <span className="text-slate-500 font-normal">· {safeTitle}</span>
            </h1>
            <div className="flex items-center gap-2 text-[11px] text-slate-400 tabular-nums mt-0.5">
              <span className="font-mono text-slate-300">{roomCode}</span>
              <span>·</span>
              <span>{safeParticipants.length.toLocaleString()}/{maxParticipants.toLocaleString()}</span>
              <span>·</span>
              <span className="text-[10px] font-semibold tracking-wide text-slate-200">
                {displayProviderName}
              </span>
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
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden xl:flex items-center gap-1.5 text-[11px] text-slate-400 pr-1">
            {connectionState === 'connected' ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            )}
            <span className="capitalize whitespace-nowrap">{connectionState.replace(/_/g, ' ')}</span>
          </div>

          {activePage === 'watch' && (
            <button
              type="button"
              onClick={() => {
                setIsSidePanelOpen((v) => {
                  const next = !v;
                  if (next && sidePanelTab === 'chat') setUnreadChatCount(0);
                  return next;
                });
              }}
              className="hidden lg:inline-flex items-center gap-1.5 p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.08] shrink-0 cursor-pointer"
              title={isSidePanelOpen ? 'Hide side panel' : 'Show side panel'}
              aria-label={isSidePanelOpen ? 'Hide side panel' : 'Show side panel'}
            >
              {isSidePanelOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyLink}
            className="px-3.5 py-1.5 rounded-lg bg-white text-black hover:bg-neutral-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copiedLink ? 'Copied' : 'Invite'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.08] shrink-0 cursor-pointer"
            title="Room Settings"
            aria-label="Room Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Reconnection Banner */}
      {showReconnectBanner && (
        <div
          data-tv-zone="wp-reconnect-banner"
          className="px-4 py-2 bg-amber-500/[0.12] border-b border-amber-500/25 flex items-center justify-between gap-3 text-xs text-amber-100 shrink-0 z-30"
        >
          <span className="flex items-center gap-2 min-w-0">
            <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">
              {connectionState === 'connection_failed'
                ? 'Connection lost. Unable to reach Watch Party server.'
                : 'Reconnecting to Watch Party room...'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => watchPartySocketClient.ensureConnected()}
            className="px-2.5 py-1 rounded-md bg-white text-black font-semibold text-[11px] shrink-0 cursor-pointer"
          >
            Reconnect
          </button>
        </div>
      )}

      {/* Focused Mode Navigation Bar */}
      <nav
        data-tv-zone="wp-page-switcher"
        role="tablist"
        aria-label="Watch Party sections"
        className="shrink-0 grid grid-cols-5 sm:flex sm:items-center sm:gap-1 sm:px-5 lg:px-6 border-b border-white/[0.08] bg-[#0B0D12] z-30"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activePage === 'watch'}
          onClick={() => selectPage('watch')}
          className={`min-h-[42px] sm:px-4 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activePage === 'watch'
              ? 'border-white text-white'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Film className="w-3.5 h-3.5 shrink-0" />
          <span>Watch</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activePage === 'call'}
          onClick={() => selectPage('call')}
          className={`min-h-[42px] sm:px-4 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activePage === 'call'
              ? 'border-white text-white'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Video className="w-3.5 h-3.5 shrink-0" />
          <span className="tabular-nums">Call</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activePage === 'chat'}
          onClick={openChatPanel}
          className={`relative min-h-[42px] sm:px-4 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activePage === 'chat'
              ? 'border-white text-white'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
          <span>Chat</span>
          {unreadChatCount > 0 && !isChatVisible && (
            <span className="px-1.5 py-0.5 rounded-full bg-white text-black text-[10px] font-bold tabular-nums leading-none">
              {unreadChatCount > 99 ? '99+' : unreadChatCount}
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activePage === 'participants'}
          onClick={() => selectPage('participants')}
          className={`min-h-[42px] sm:px-4 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activePage === 'participants'
              ? 'border-white text-white'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span className="tabular-nums">
            Viewers<span className="hidden sm:inline"> ({safeParticipants.length})</span>
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activePage === 'queue'}
          onClick={() => selectPage('queue')}
          className={`min-h-[42px] sm:px-4 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            activePage === 'queue'
              ? 'border-white text-white'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <ListVideo className="w-3.5 h-3.5 shrink-0" />
          <span className="tabular-nums">
            Queue<span className="hidden sm:inline"> ({safeQueue.length})</span>
          </span>
        </button>
      </nav>

      {/* Main Theater Workspace — Desktop split-panel in Watch mode keeps iframe mounted */}
      <main className="relative flex-1 min-w-0 min-h-0 flex overflow-hidden bg-[#06070A]">
        <div className="relative flex-1 min-w-0 min-h-0 overflow-hidden">
          {movieSectionElement}
          {callSectionElement}

          {activePage === 'chat' && (
            <div className="absolute inset-0 z-20 flex flex-col bg-[#080A0F] overflow-hidden">
              <div className="w-full max-w-4xl mx-auto flex-1 min-h-0 flex flex-col lg:border-x lg:border-white/[0.08] overflow-hidden">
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
              </div>
            </div>
          )}

          {activePage === 'participants' && (
            <div className="absolute inset-0 z-20 flex flex-col bg-[#080A0F] overflow-hidden">
              <div className="w-full max-w-4xl mx-auto flex-1 min-h-0 flex flex-col lg:border-x lg:border-white/[0.08] overflow-hidden">
                <WatchPartyParticipants
                  partyId={party.id}
                  currentUserId={effectiveSelfId}
                  isHost={isHost}
                  participants={safeParticipants}
                  waitingRoom={party.waitingRoom || []}
                  maxParticipants={maxParticipants}
                />
              </div>
            </div>
          )}

          {activePage === 'queue' && (
            <div className="absolute inset-0 z-20 flex flex-col bg-[#080A0F] overflow-hidden">
              <div className="w-full max-w-4xl mx-auto flex-1 min-h-0 flex flex-col lg:border-x lg:border-white/[0.08] overflow-hidden">
                <WatchPartyQueue
                  partyId={party.id}
                  currentTitle={safeTitle}
                  currentUserId={effectiveSelfId}
                  isHost={isHost}
                  queue={safeQueue}
                  roomPolicy={roomPolicy}
                />
              </div>
            </div>
          )}
        </div>

        {/* Desktop Collapsible Companion Panel (Live Chat / Viewers / Queue alongside player) */}
        {activePage === 'watch' && isSidePanelOpen && !isImmersiveAutoFs && (
          <aside
            data-tv-zone="wp-side-panel"
            className="hidden lg:flex w-[340px] xl:w-[376px] shrink-0 flex-col border-l border-white/[0.08] bg-[#080A0F] min-h-0 overflow-hidden z-20"
          >
            <div className="grid grid-cols-3 border-b border-white/[0.08] bg-[#0B0D12] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSidePanelTab('chat');
                  setUnreadChatCount(0);
                }}
                className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  sidePanelTab === 'chat'
                    ? 'border-white text-white'
                    : 'border-transparent text-slate-500 hover:text-slate-200'
                }`}
              >
                Chat
              </button>
              <button
                type="button"
                onClick={() => setSidePanelTab('participants')}
                className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                  sidePanelTab === 'participants'
                    ? 'border-white text-white'
                    : 'border-transparent text-slate-500 hover:text-slate-200'
                }`}
              >
                Viewers ({safeParticipants.length})
              </button>
              <button
                type="button"
                onClick={() => setSidePanelTab('queue')}
                className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                  sidePanelTab === 'queue'
                    ? 'border-white text-white'
                    : 'border-transparent text-slate-500 hover:text-slate-200'
                }`}
              >
                Queue ({safeQueue.length})
              </button>
            </div>

            {sidePanelTab === 'chat' && (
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

            {sidePanelTab === 'participants' && (
              <WatchPartyParticipants
                partyId={party.id}
                currentUserId={effectiveSelfId}
                isHost={isHost}
                participants={safeParticipants}
                waitingRoom={party.waitingRoom || []}
                maxParticipants={maxParticipants}
              />
            )}

            {sidePanelTab === 'queue' && (
              <WatchPartyQueue
                partyId={party.id}
                currentTitle={safeTitle}
                currentUserId={effectiveSelfId}
                isHost={isHost}
                queue={safeQueue}
                roomPolicy={roomPolicy}
              />
            )}
          </aside>
        )}
      </main>

      <WatchPartySettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        party={party}
        isHost={isHost}
      />

      <PlaybackProtectionModal
        isOpen={isProtectionModalOpen}
        onClose={() => setIsProtectionModalOpen(false)}
        currentProviderId={selectedProviderId}
        initialTab="help"
      />
    </div>
  );
};
