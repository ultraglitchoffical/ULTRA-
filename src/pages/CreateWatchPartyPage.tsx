// ULTRA+ Watch Party Hub & Directory
// Standalone Socket.IO Room Management — Supports Both Authenticated ULTRA+ Members & Logged-Out Guests

import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Search,
  Plus,
  Globe,
  Lock,
  Users,
  Shield,
  ArrowRight,
  KeyRound,
  Server,
  Wifi,
  WifiOff,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
  Sliders,
  Radio
} from 'lucide-react';
import { ContentItem } from '../types';
import { resolveTmdbImageUrl } from '../utils/mediaUrl';
import {
  WatchPartyPrivacy,
  WatchPartyPublicSummary,
  WatchPartyDirectorySummary,
  WatchPartyConnectionState,
  WatchPartyServerId
} from '../types/watchParty';
import { api } from '../services/api';
import { watchPartyService } from '../services/watchPartyService';
import {
  resolveWatchPartyServerUrl,
  setWatchPartyServerUrlOverride
} from '../services/watchPartySocketClient';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { WATCH_PARTY_SUPPORTED_PROVIDERS } from '../services/playback/watchPartyAdapterFactory';
import { isAvengersDoomsday, AVENGERS_DOOMSDAY_LOCK_MESSAGE } from '../services/playback/playbackService';
import { usePolicyFilteredItems } from '../hooks/usePolicyFilteredCatalog';
import { useClassification } from '../hooks/useCertification';
import { evaluateItemAccess, isPolicyRestricted } from '../services/classification/contentPolicyEnforcer';
import { CertificationBadge } from '../components/ui/CertificationBadge';
import { WatchPartyAvatar } from '../components/ui/WatchPartyAvatar';
import { GuestAvatarSelector } from '../components/watchParty/GuestAvatarSelector';

interface WatchPartyHubProps {
  onNavigate: (path: string) => void;
}

function parseWatchPartyHubQuery(): {
  mediaId?: number;
  type?: 'movie' | 'tv';
  season?: number;
  episode?: number;
  tab?: 'directory' | 'create';
  isCreateRoute: boolean;
} {
  try {
    const hash = window.location.hash || '';
    const isCreateRoute = hash.includes('/party/create') || hash.includes('/watch-party/create');
    const queryStr = hash.includes('?') ? hash.split('?')[1] : window.location.search.replace(/^\?/, '');
    const sp = new URLSearchParams(queryStr);
    const mediaRaw = sp.get('mediaId');
    const typeRaw = sp.get('type');
    const seasonRaw = sp.get('season');
    const episodeRaw = sp.get('episode');
    const tabRaw = sp.get('tab');

    const mediaId = mediaRaw && Number.isInteger(Number(mediaRaw)) && Number(mediaRaw) > 0 ? Number(mediaRaw) : undefined;
    const type = typeRaw === 'movie' || typeRaw === 'tv' ? typeRaw : undefined;
    const season = seasonRaw && Number(seasonRaw) > 0 ? Number(seasonRaw) : undefined;
    const episode = episodeRaw && Number(episodeRaw) > 0 ? Number(episodeRaw) : undefined;
    const tab = tabRaw === 'create' ? 'create' : tabRaw === 'directory' ? 'directory' : undefined;

    return { mediaId, type, season, episode, tab, isCreateRoute };
  } catch {
    return { isCreateRoute: false };
  }
}

export const CreateWatchPartyPage: React.FC<WatchPartyHubProps> = ({ onNavigate }) => {
  usePageSEO({
    title: 'Watch Parties — Host & Join Live Synchronized Rooms | ULTRA+',
    description:
      'Host or join live synchronized Watch Parties as an ULTRA+ member or guest with real-time chat, queue voting, and WebRTC voice & video.',
    path: '/watch-party',
    isPrivate: false,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Watch Parties', path: '/watch-party' }
    ]
  });

  const { user, activeProfile, activeAgePolicy } = useAuth();
  const { showToast } = useToast();

  const initialQuery = useMemo(() => parseWatchPartyHubQuery(), []);
  const [activeTab, setActiveTab] = useState<'directory' | 'create'>(
    initialQuery.tab === 'create' || initialQuery.isCreateRoute || Boolean(initialQuery.mediaId)
      ? 'create'
      : 'directory'
  );

  // Backend Server Connection & Health State
  const [connectionState, setConnectionState] = useState<WatchPartyConnectionState>('idle');
  const [serverHealth, setServerHealth] = useState<{
    checked: boolean;
    reachable: boolean;
    url: string | null;
    storageMode?: string;
    supabasePersistence?: { enabled: boolean; mode: string; jwksConfigured?: boolean };
    error?: string;
  }>({ checked: false, reachable: false, url: resolveWatchPartyServerUrl().url });
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [customServerUrl, setCustomServerUrl] = useState(resolveWatchPartyServerUrl().url || '');

  // Identity (Member OR Guest)
  const [guestDisplayName, setGuestDisplayName] = useState(() => watchPartyService.getStoredGuestName() || '');
  const [guestAvatar, setGuestAvatar] = useState<string | undefined>(() => watchPartyService.getStoredGuestAvatar());

  // Directory State
  const [publicParties, setPublicParties] = useState<WatchPartyPublicSummary[]>([]);
  const [directorySummary, setDirectorySummary] = useState<WatchPartyDirectorySummary>({
    totalRoomsOnline: 0,
    totalPeopleWatching: 0
  });
  const [directorySearch, setDirectorySearch] = useState('');
  const [directoryFilter, setDirectoryFilter] = useState<'all' | 'live' | 'available' | 'passworded'>('all');
  const [directorySort, setDirectorySort] = useState<'populated' | 'recent' | 'spaces'>('populated');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [isLoadingDirectory, setIsLoadingDirectory] = useState(true);
  const [directoryError, setDirectoryError] = useState<string | null>(null);

  // Creation State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ContentItem[]>([]);
  const [selectedContent, setSelectedContent] = useState<ContentItem | null>(null);
  const [isLoadingInitialMedia, setIsLoadingInitialMedia] = useState(false);
  const [seasonNumber, setSeasonNumber] = useState(initialQuery.season || 1);
  const [episodeNumber, setEpisodeNumber] = useState(initialQuery.episode || 1);
  const [partyName, setPartyName] = useState('');
  const [privacy, setPrivacy] = useState<WatchPartyPrivacy>('public');
  const [roomPassword, setRoomPassword] = useState('');
  const [selectedServer, setSelectedServer] = useState<WatchPartyServerId>('vidzen');
  const [maxParticipants, setMaxParticipants] = useState<number>(25);
  const [hostApprovalRequired, setHostApprovalRequired] = useState(false);
  const [followersCanControlPlayback, setFollowersCanControlPlayback] = useState(false);
  const [lockWhenStarted, setLockWhenStarted] = useState(false);
  const [autoFullscreenOnJoin, setAutoFullscreenOnJoin] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const policyRestricted = isPolicyRestricted(activeAgePolicy);

  // Check backend health & subscribe to connection state
  const refreshBackendStatus = async () => {
    const res = await watchPartyService.checkHealth();
    setServerHealth({
      checked: true,
      reachable: res.reachable,
      url: res.url,
      storageMode: res.storageMode,
      supabasePersistence: res.supabasePersistence,
      error: res.error
    });
  };

  useEffect(() => {
    refreshBackendStatus();
    const unsubConn = watchPartyService.subscribeConnectionState(setConnectionState);
    return () => unsubConn();
  }, []);

  // Auto-load pre-selected movie/TV from ?mediaId=...&type=...
  useEffect(() => {
    if (!initialQuery.mediaId || !initialQuery.type) return;
    let active = true;
    setIsLoadingInitialMedia(true);

    const loader =
      initialQuery.type === 'movie'
        ? api.getMovieDetails(initialQuery.mediaId, activeAgePolicy.ratingRegion)
        : api.getTVDetails(initialQuery.mediaId, activeAgePolicy.ratingRegion);

    loader
      .then((details) => {
        if (!active || !details) return;
        setSelectedContent(details);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingInitialMedia(false);
      });

    return () => {
      active = false;
    };
  }, [initialQuery.mediaId, initialQuery.type, activeAgePolicy.ratingRegion]);

  // Age Policy Filtering for Search & Public Directory
  const { filteredItems: filteredSearchResults, isCheckingPolicy: isCheckingSearchPolicy } =
    usePolicyFilteredItems(searchResults, searchResults.length > 0);

  const publicPartyContents = useMemo(() => publicParties.map((p) => p.content), [publicParties]);
  const { filteredItems: allowedPublicContents, isCheckingPolicy: isCheckingDirectoryPolicy } =
    usePolicyFilteredItems(publicPartyContents, publicParties.length > 0);

  const visiblePublicParties = useMemo(() => {
    let base = publicParties;
    if (policyRestricted) {
      if (isCheckingDirectoryPolicy) return [];
      const allowedSet = new Set(allowedPublicContents.map((c) => `${c.type}:${c.tmdbId || c.id}`));
      base = base.filter((p) => allowedSet.has(`${p.content.type}:${p.content.tmdbId || p.content.id}`));
    }

    const q = directorySearch.trim().toLowerCase();
    if (q) {
      base = base.filter(
        (p) =>
          p.partyName.toLowerCase().includes(q) ||
          p.content.title.toLowerCase().includes(q) ||
          p.hostName.toLowerCase().includes(q) ||
          p.roomCode.toLowerCase().includes(q)
      );
    }

    if (directoryFilter === 'live') {
      base = base.filter((p) => p.playbackState?.playing || p.status === 'LIVE');
    } else if (directoryFilter === 'available') {
      base = base.filter((p) => p.participantCount < p.maxParticipants && p.status !== 'LOCKED');
    } else if (directoryFilter === 'passworded') {
      base = base.filter((p) => p.hasPassword);
    }

    const sorted = [...base];
    if (directorySort === 'populated') {
      sorted.sort((a, b) => b.participantCount - a.participantCount || b.updatedAt.localeCompare(a.updatedAt));
    } else if (directorySort === 'spaces') {
      sorted.sort(
        (a, b) =>
          b.maxParticipants - b.participantCount - (a.maxParticipants - a.participantCount) ||
          b.participantCount - a.participantCount
      );
    } else {
      sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return sorted;
  }, [
    policyRestricted,
    isCheckingDirectoryPolicy,
    allowedPublicContents,
    publicParties,
    directorySearch,
    directoryFilter,
    directorySort
  ]);

  const liveDirectoryStats = useMemo<WatchPartyDirectorySummary>(() => {
    if (policyRestricted) {
      return {
        totalRoomsOnline: visiblePublicParties.length,
        totalPeopleWatching: visiblePublicParties.reduce((sum, p) => sum + Math.max(0, p.participantCount || 0), 0)
      };
    }
    return directorySummary;
  }, [policyRestricted, visiblePublicParties, directorySummary]);

  const { classification: selectedClassification, isLoading: isSelectedClassLoading } = useClassification(
    selectedContent?.type,
    selectedContent?.tmdbId || selectedContent?.id,
    activeAgePolicy.ratingRegion,
    selectedContent?.classification,
    selectedContent?.certification,
    { skipFetch: !selectedContent }
  );

  const selectedAccess = useMemo(() => {
    if (!selectedContent) return { allowed: true, reason: '' };
    if (policyRestricted && isSelectedClassLoading) {
      return { allowed: false, reason: 'Verifying age classification for your active profile...' };
    }
    return evaluateItemAccess(
      selectedClassification ? { ...selectedContent, classification: selectedClassification } : selectedContent,
      activeAgePolicy
    );
  }, [selectedContent, selectedClassification, isSelectedClassLoading, policyRestricted, activeAgePolicy]);

  // Subscribe to Realtime Public Parties & Live Summary
  useEffect(() => {
    setIsLoadingDirectory(true);
    setDirectoryError(null);

    if (!watchPartyService.isBackendConfigured()) {
      setPublicParties([]);
      setDirectorySummary({ totalRoomsOnline: 0, totalPeopleWatching: 0 });
      setIsLoadingDirectory(false);
      return;
    }

    const unsubscribe = watchPartyService.subscribeToPublicParties(
      (parties) => {
        setPublicParties(parties);
        setIsLoadingDirectory(false);
        setDirectoryError(null);
      },
      (err) => {
        setIsLoadingDirectory(false);
        setDirectoryError(err.message);
      },
      (summary) => {
        setDirectorySummary(summary);
      }
    );

    return () => unsubscribe();
  }, [serverHealth.url]);

  const handleSaveServerOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = setWatchPartyServerUrlOverride(customServerUrl.trim() || null);
    if (!ok) {
      showToast('Enter a valid HTTPS (or localhost HTTP) Watch Party server URL.', 'error');
      return;
    }
    await refreshBackendStatus();
    setShowServerConfig(false);
    showToast('Watch Party server endpoint updated.', 'success');
  };

  // Handle Quick Join by Code or URL (preserves ?invite= token if present)
  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = joinCodeInput.trim();
    if (!raw) return;

    let code = raw;
    let inviteParam = '';
    if (raw.includes('invite=')) {
      const m = raw.match(/[?&]invite=([a-zA-Z0-9_-]+)/);
      if (m?.[1]) inviteParam = m[1];
    }

    if (code.includes('code=')) {
      code = code.split('code=')[1].split('&')[0];
    } else if (code.includes('/watch-party/')) {
      code = code.split('/watch-party/')[1].split('?')[0];
    } else if (code.includes('/party/')) {
      code = code.split('/party/')[1].split('?')[0];
    }

    code = code.replace(/[^a-zA-Z0-9_-]/g, '');
    if (code) {
      onNavigate(inviteParam ? `/watch-party/${code}?invite=${encodeURIComponent(inviteParam)}` : `/watch-party/${code}`);
    }
  };

  // Handle Content Search Input
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const results = await api.searchContent(searchQuery.trim());
        setSearchResults(results.slice(0, 6));
      } catch {
        setSearchResults([]);
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Create Watch Party (Members & Guests Supported)
  const handleCreateParty = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!watchPartyService.isBackendConfigured()) {
      showToast('Configure your Watch Party backend server URL first before launching a room.', 'error');
      setShowServerConfig(true);
      return;
    }

    if (!selectedContent) {
      showToast('Select a movie or television series to watch together.', 'error');
      return;
    }

    if (
      isAvengersDoomsday(
        selectedContent.tmdbId || selectedContent.id,
        selectedContent.title,
        (selectedContent as any).imdbId,
        selectedContent.type
      )
    ) {
      showToast(AVENGERS_DOOMSDAY_LOCK_MESSAGE, 'error');
      return;
    }

    if (!selectedAccess.allowed) {
      showToast(selectedAccess.reason || 'Selected title exceeds this profile’s age rating limit.', 'error');
      return;
    }

    const identity = watchPartyService.resolveMemberIdentity(
      user,
      activeProfile,
      activeAgePolicy,
      guestDisplayName,
      guestAvatar ?? null
    );
    const isGuest = identity.isGuest;
    if (isGuest) {
      if (guestDisplayName.trim()) {
        watchPartyService.saveGuestDisplayName(guestDisplayName.trim());
      }
      watchPartyService.saveGuestAvatar(guestAvatar);
    }
    const hostId = identity.id;
    const hostProfileId = identity.profileId;
    const hostName = identity.name;
    const hostAvatar = identity.avatar;

    setIsCreating(true);
    try {
      const party = await watchPartyService.createParty({
        partyName: partyName.trim() || `${hostName}'s Watch Party`,
        content: selectedClassification
          ? {
              ...selectedContent,
              classification: selectedClassification,
              certification: selectedClassification.officialCode || selectedContent.certification
            }
          : selectedContent,
        hostId,
        hostProfileId,
        hostName,
        hostAvatar,
        isGuest,
        privacy,
        password: roomPassword.trim() || undefined,
        server: selectedServer,
        seasonNumber: selectedContent.type === 'tv' ? seasonNumber : undefined,
        episodeNumber: selectedContent.type === 'tv' ? episodeNumber : undefined,
        hostApprovalRequired,
        followersCanControlPlayback,
        lockWhenStarted,
        autoFullscreenOnJoin,
        maxParticipants,
        hostAgePolicy: activeAgePolicy
      });

      showToast(`Watch Party ${party.roomCode || party.id} ready!`, 'success');
      onNavigate(`/watch-party/${party.roomCode || party.id}`);
    } catch (err: any) {
      showToast(err?.message || 'Unable to create Watch Party room.', 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const identityLabel = user
    ? `Signed in as ${activeProfile?.displayName || activeProfile?.name || user.name || 'ULTRA+ Member'}`
    : 'Guest access enabled — no sign-in required';

  return (
    <div className="wp-full-min-h bg-[#06070A] text-slate-100 px-4 sm:px-6 lg:px-10 py-6 sm:py-10 max-w-[1600px] 2xl:max-w-[1800px] mx-auto space-y-6">
      {/* Backend Infrastructure Status Strip */}
      <div
        data-tv-zone="wp-backend-status"
        className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          serverHealth.reachable
            ? 'bg-emerald-500/[0.06] border-emerald-500/25'
            : 'bg-amber-500/[0.06] border-amber-500/25'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="mt-0.5 sm:mt-0 shrink-0">
            {serverHealth.reachable ? (
              <Wifi className="w-4 h-4 text-emerald-400" />
            ) : (
              <WifiOff className="w-4 h-4 text-amber-400" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white flex items-center gap-2 flex-wrap">
              <span>
                {!serverHealth.url
                  ? 'Watch Party Server Not Configured'
                  : connectionState === 'connection_failed'
                  ? 'Watch Party Socket Connection Failed'
                  : serverHealth.reachable
                  ? 'Watch Party Realtime Server Connected'
                  : 'Watch Party Server Unreachable'}
              </span>
              {serverHealth.storageMode && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-slate-200 uppercase">
                  {serverHealth.supabasePersistence?.enabled ? 'supabase db' : `${serverHealth.storageMode} store`} •{' '}
                  {connectionState.replace(/_/g, ' ')}
                </span>
              )}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {serverHealth.reachable
                ? `Socket.IO active at ${serverHealth.url} • ${identityLabel}`
                : serverHealth.url
                ? `Cannot reach ${serverHealth.url}. Verify the Railway Watch Party backend or endpoint settings.`
                : 'Set VITE_WATCH_PARTY_SERVER_URL to your deployed Railway Watch Party backend URL to host or join live rooms.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={refreshBackendStatus}
            className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-white cursor-pointer"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={() => setShowServerConfig((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-white text-black hover:bg-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Server className="w-3.5 h-3.5" />
            <span>Endpoint</span>
          </button>
        </div>
      </div>

      {/* Collapsible Runtime Endpoint Override for Local / Railway Verification */}
      {showServerConfig && (
        <form
          data-tv-zone="wp-endpoint-config"
          onSubmit={handleSaveServerOverride}
          className="rounded-2xl bg-[#0C0F16] border border-white/15 p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Watch Party Backend Endpoint (Railway / Local Node.js)
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              Source: {resolveWatchPartyServerUrl().source}
            </span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="url"
              value={customServerUrl}
              onChange={(e) => setCustomServerUrl(e.target.value)}
              placeholder="https://your-watch-party-service.up.railway.app"
              className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-black/70 border border-white/15 text-xs text-white focus:outline-none focus:border-white/40"
            />
            <button
              type="submit"
              className="px-5 min-h-[42px] rounded-xl bg-white text-black hover:bg-slate-200 text-xs font-bold cursor-pointer"
            >
              Connect Endpoint
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomServerUrl('');
                setWatchPartyServerUrlOverride(null);
                refreshBackendStatus();
                setShowServerConfig(false);
              }}
              className="px-4 min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-slate-200 cursor-pointer"
            >
              Reset
            </button>
          </div>
        </form>
      )}

      {/* Hero Header & Quick Code Join */}
      <div className="rounded-2xl bg-[#0C0F16] border border-white/10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-mono uppercase tracking-wider px-2.5 py-1 rounded bg-white/[0.07] border border-white/10 text-slate-200">
              ULTRA+ Watch Party 2.0
            </span>
            <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>{identityLabel}</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-tight">
            Synchronized Cinema &amp; Live Watch Rooms
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            Create private or public Watch Parties as an ULTRA+ member or guest. Sync playback, chat live, queue upcoming titles, and join optional WebRTC voice &amp; camera rooms.
          </p>
        </div>

        <form data-tv-zone="wp-join-code" onSubmit={handleJoinByCode} className="w-full lg:w-[420px] space-y-2.5 shrink-0">
          <label className="text-xs font-semibold text-slate-300 block">
            Join With Invite Link or Room Code
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value)}
              placeholder="WP-XXXXXX or invite URL"
              className="flex-1 min-h-[44px] bg-black/70 border border-white/15 rounded-xl px-3.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-white/40"
            />
            <button
              type="submit"
              className="px-5 min-h-[44px] rounded-xl bg-white text-black hover:bg-slate-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <span>Join</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>

      {/* Navigation Tabs + Real-Time Summary */}
      <div data-tv-zone="wp-hub-tabs" className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-white/10 gap-3">
        <div role="tablist" aria-label="Watch Party sections" className="flex gap-6 text-sm font-semibold">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'directory'}
            onClick={() => setActiveTab('directory')}
            className={`pb-3 border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'directory' ? 'border-white text-white' : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Globe className="w-4 h-4" />
            <span>Live Public Rooms ({publicParties.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'create'}
            onClick={() => setActiveTab('create')}
            className={`pb-3 border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'create' ? 'border-white text-white' : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Create Room</span>
          </button>
        </div>

        <div className="flex items-center gap-2.5 pb-2.5 sm:pb-2 text-xs text-slate-300 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-semibold tabular-nums">
            <Radio className="w-3.5 h-3.5" />
            <span>{liveDirectoryStats.totalRoomsOnline} rooms online</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-slate-200 font-semibold tabular-nums">
            <Users className="w-3.5 h-3.5 text-slate-300" />
            <span>{liveDirectoryStats.totalPeopleWatching.toLocaleString()} watching</span>
          </span>
        </div>
      </div>

      {/* Tab 1: Live Public Directory */}
      {activeTab === 'directory' && (
        <div className="space-y-4">
          {/* Discovery Controls: Search, Filter & Sort */}
          <div data-tv-zone="wp-directory-controls" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#0C0F16] border border-white/10 rounded-2xl p-3.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={directorySearch}
                onChange={(e) => setDirectorySearch(e.target.value)}
                placeholder="Search public rooms by title, movie, host, or code..."
                className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-black/70 border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-white/30"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {(
                [
                  { id: 'all', label: 'All Public' },
                  { id: 'live', label: 'Playing Live' },
                  { id: 'available', label: 'Available Spaces' },
                  { id: 'passworded', label: 'Passworded' }
                ] as const
              ).map((flt) => (
                <button
                  key={flt.id}
                  type="button"
                  onClick={() => setDirectoryFilter(flt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    directoryFilter === flt.id
                      ? 'bg-white text-black'
                      : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.1] border border-white/10'
                  }`}
                >
                  {flt.label}
                </button>
              ))}

              <select
                value={directorySort}
                onChange={(e) => setDirectorySort(e.target.value as any)}
                aria-label="Sort public Watch Party rooms"
                className="min-h-[34px] px-3 rounded-lg bg-black/70 border border-white/15 text-xs text-slate-200 focus:outline-none"
              >
                <option value="populated">Sort: Most Populated</option>
                <option value="recent">Sort: Recently Created</option>
                <option value="spaces">Sort: Most Open Seats</option>
              </select>
            </div>
          </div>

          {isLoadingDirectory || (policyRestricted && isCheckingDirectoryPolicy) ? (
            <div className="p-12 text-center rounded-2xl bg-[#0C0F16] border border-white/10 text-slate-400 text-xs">
              Loading live Watch Party directory...
            </div>
          ) : directoryError ? (
            <div data-tv-zone="wp-directory-error" className="p-8 text-center rounded-2xl bg-[#0C0F16] border border-rose-500/25 space-y-3">
              <AlertTriangle className="w-6 h-6 text-rose-400 mx-auto" />
              <p className="text-xs text-rose-200">{directoryError}</p>
              <button
                type="button"
                onClick={refreshBackendStatus}
                className="px-4 py-2 rounded-lg bg-white text-black text-xs font-semibold cursor-pointer"
              >
                Retry Connection
              </button>
            </div>
          ) : visiblePublicParties.length === 0 ? (
            <div data-tv-zone="wp-directory-empty" className="p-12 text-center rounded-2xl bg-[#0C0F16] border border-white/10 space-y-4">
              <p className="text-slate-300 text-sm font-medium">
                {publicParties.length > 0 && policyRestricted
                  ? `No public Watch Parties within your active ULTRA+ ${activeAgePolicy.maxAgeBand} limit match right now.`
                  : publicParties.length > 0
                  ? 'No rooms match your current search or filter.'
                  : !serverHealth.url
                  ? 'Connect a Watch Party backend server URL above to browse or host live rooms.'
                  : 'No public Watch Parties are currently live.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (publicParties.length > 0) {
                    setDirectorySearch('');
                    setDirectoryFilter('all');
                  } else {
                    setActiveTab('create');
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-white text-black hover:bg-slate-200 font-semibold text-xs cursor-pointer"
              >
                {publicParties.length > 0 ? 'Reset Filters' : 'Host a Watch Party'}
              </button>
            </div>
          ) : (
            <div data-tv-group="grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {visiblePublicParties.map((p) => {
                const maxCap = Math.max(2, p.maxParticipants || 12);
                const occupancyPct = Math.min(100, Math.round(((p.participantCount || 0) / maxCap) * 100));
                const isRoomFull = p.participantCount >= maxCap;

                return (
                  <div
                    key={p.id}
                    className="p-5 rounded-2xl bg-[#0C0F16] border border-white/10 hover:border-white/25 flex flex-col justify-between gap-4 transition-colors"
                  >
                    <div className="flex items-start gap-3.5">
                      {p.content.posterPath ? (
                        <img
                          src={resolveTmdbImageUrl(p.content.posterPath, 'w185')}
                          alt={p.content.title}
                          referrerPolicy="no-referrer"
                          className="w-14 h-20 object-cover rounded-xl bg-slate-800 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-20 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0 text-slate-500">
                          <Play className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded uppercase border ${
                              p.playbackState?.playing || p.status === 'LIVE'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : 'bg-white/[0.06] text-slate-300 border-white/10'
                            }`}
                          >
                            {p.playbackState?.playing || p.status === 'LIVE' ? 'Live' : p.status}
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.05] text-slate-300 uppercase">
                            {p.selectedServer}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{p.roomCode}</span>
                          {p.hasPassword && <Lock className="w-3 h-3 text-amber-400" />}
                        </div>
                        <h4 className="text-sm font-bold text-white truncate">{p.partyName}</h4>
                        <p className="text-xs text-slate-400 truncate">
                          {p.content.title}
                          {p.content.type === 'tv' && p.playbackState?.seasonNumber
                            ? ` • S${p.playbackState.seasonNumber}E${p.playbackState.episodeNumber || 1}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 pt-2.5 border-t border-white/10">
                      <div className="flex items-center justify-between text-xs text-slate-300 gap-2">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <WatchPartyAvatar name={p.hostName} avatar={p.hostAvatar} size="xs" />
                          <span className="truncate text-slate-300">{p.hostName}</span>
                        </span>
                        <span className="flex items-center gap-1.5 tabular-nums font-semibold shrink-0 text-white">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          <span>
                            {p.participantCount.toLocaleString()} / {maxCap.toLocaleString()}
                          </span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isRoomFull ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.max(4, occupancyPct)}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      data-tv-grid-item="true"
                      onClick={() => onNavigate(`/watch-party/${p.roomCode || p.id}`)}
                      className="w-full min-h-[42px] rounded-xl bg-white text-black hover:bg-slate-200 text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
                    >
                      <Play className="w-3.5 h-3.5 fill-black" />
                      <span>{isRoomFull ? 'Room Full (Preview)' : 'Join Watch Party'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Create Watch Party Form */}
      {activeTab === 'create' && (
        <form
          onSubmit={handleCreateParty}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <div className="lg:col-span-7 bg-[#0C0F16] border border-white/10 rounded-2xl p-6 space-y-5">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-white" />
              <span>Configure Room &amp; Title</span>
            </h3>

            {/* Guest Display Name + Optional Avatar when logged out */}
            {!user && (
              <div data-tv-zone="wp-create-guest" className="space-y-3 p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-200 flex items-center justify-between">
                    <span>Guest Host Display Name</span>
                    <span className="text-[10px] font-mono text-emerald-400">Guest Mode Active</span>
                  </label>
                  <input
                    type="text"
                    maxLength={48}
                    value={guestDisplayName}
                    onChange={(e) => setGuestDisplayName(e.target.value)}
                    placeholder="Enter display name (optional)..."
                    className="w-full min-h-[40px] bg-black/70 border border-white/15 rounded-lg px-3 text-xs text-white focus:outline-none focus:border-white/40"
                  />
                </div>
                <GuestAvatarSelector
                  displayName={guestDisplayName || 'Guest Host'}
                  value={guestAvatar}
                  onChange={setGuestAvatar}
                  compact
                />
              </div>
            )}

            {/* Content Selector */}
            <div data-tv-zone="wp-create-search" className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                1. Movie or Series
              </label>
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search TMDB movies & series..."
                  className="w-full min-h-[44px] bg-black/70 border border-white/15 rounded-xl pl-10 pr-4 text-xs text-white focus:outline-none focus:border-white/40"
                />

                {(isCheckingSearchPolicy || filteredSearchResults.length > 0) && (
                  <div className="absolute left-0 right-0 top-full mt-2 bg-[#0C0F16] border border-white/15 rounded-xl overflow-hidden z-30 shadow-2xl p-1.5 space-y-1">
                    {isCheckingSearchPolicy ? (
                      <div className="p-3 text-xs text-slate-400">Checking age ratings...</div>
                    ) : (
                      filteredSearchResults.map((item) => (
                        <button
                          key={`${item.type}-${item.id}`}
                          type="button"
                          onClick={() => {
                            setSelectedContent(item);
                            setSearchQuery('');
                            setSearchResults([]);
                          }}
                          className="w-full text-left p-2.5 hover:bg-white/10 rounded-lg flex items-center gap-3 cursor-pointer"
                        >
                          {item.posterPath && (
                            <img src={resolveTmdbImageUrl(item.posterPath, 'w92')} alt={item.title} className="w-8 h-12 object-cover rounded bg-slate-800" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[10px] text-slate-400">
                                {item.year} • {item.type === 'movie' ? 'Movie' : 'Series'}
                              </span>
                              <CertificationBadge
                                certification={item.certification || item.contentRating}
                                classification={item.classification}
                                type={item.type}
                                region={activeAgePolicy.ratingRegion}
                                size="xs"
                              />
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {isLoadingInitialMedia && (
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-slate-400">
                  Loading selected title...
                </div>
              )}

              {selectedContent && (
                <div className="space-y-2">
                  <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/15 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {selectedContent.posterPath && (
                        <img
                          src={resolveTmdbImageUrl(selectedContent.posterPath, 'w185')}
                          alt={selectedContent.title}
                          className="w-10 h-14 object-cover rounded-lg bg-slate-800 shrink-0"
                        />
                      )}
                      <div className="min-w-0 space-y-1">
                        <span className="text-[10px] font-mono uppercase text-slate-400 block">Selected Title</span>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-xs font-bold text-white truncate">{selectedContent.title}</h4>
                          <CertificationBadge
                            certification={selectedContent.certification || selectedContent.contentRating}
                            classification={selectedClassification}
                            type={selectedContent.type}
                            region={activeAgePolicy.ratingRegion}
                            size="xs"
                            showUltraBand
                            showUnrated
                          />
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedContent(null)}
                      className="text-xs text-slate-400 hover:text-white cursor-pointer shrink-0"
                    >
                      Change
                    </button>
                  </div>

                  {selectedContent.type === 'tv' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-400">Season</label>
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={seasonNumber}
                          onChange={(e) => setSeasonNumber(Math.max(1, Number(e.target.value) || 1))}
                          className="w-full min-h-[38px] px-3 rounded-lg bg-black/70 border border-white/15 text-xs text-white"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-400">Episode</label>
                        <input
                          type="number"
                          min={1}
                          max={999}
                          value={episodeNumber}
                          onChange={(e) => setEpisodeNumber(Math.max(1, Number(e.target.value) || 1))}
                          className="w-full min-h-[38px] px-3 rounded-lg bg-black/70 border border-white/15 text-xs text-white"
                        />
                      </div>
                    </div>
                  )}

                  {!selectedAccess.allowed && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-2">
                      <Shield className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{selectedAccess.reason}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Room Title */}
            <div data-tv-zone="wp-create-title" className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                2. Room Title
              </label>
              <input
                type="text"
                maxLength={80}
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="e.g. Friday Night Feature"
                className="w-full min-h-[42px] bg-black/70 border border-white/15 rounded-xl px-3.5 text-xs text-white focus:outline-none focus:border-white/40"
              />
            </div>

            {/* Synchronized Provider Selection + Honest Compatibility Registry */}
            <div data-tv-zone="wp-create-providers" className="space-y-2.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                3. Synchronized Playback Provider
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {WATCH_PARTY_SUPPORTED_PROVIDERS.map((prov) => {
                  const isSelected = selectedServer === prov.id;
                  return (
                    <button
                      key={prov.id}
                      type="button"
                      disabled={!prov.supported}
                      onClick={() => {
                        if (prov.supported) setSelectedServer(prov.id as WatchPartyServerId);
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-colors ${
                        !prov.supported
                          ? 'bg-black/30 border-white/5 text-slate-500 opacity-65 cursor-not-allowed'
                          : isSelected
                          ? 'bg-white text-black border-white cursor-pointer'
                          : 'bg-black/60 border-white/15 text-slate-200 hover:border-white/30 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{prov.name}</span>
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                            !prov.supported
                              ? 'bg-white/5 text-slate-400'
                              : isSelected
                              ? 'bg-black text-white'
                              : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {prov.badge}
                        </span>
                      </div>
                      <p className="text-[11px] opacity-80 mt-1.5 leading-snug">{prov.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Privacy, Security & Controls */}
          <div className="lg:col-span-5 bg-[#0C0F16] border border-white/10 rounded-2xl p-6 space-y-5">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-slate-300" />
              <span>Privacy &amp; Moderation</span>
            </h3>

            <div data-tv-zone="wp-create-privacy" className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPrivacy('public')}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  privacy === 'public'
                    ? 'bg-white text-black border-white font-semibold'
                    : 'bg-black/50 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" /> Public
                </span>
                <span className="text-[11px] opacity-75 mt-1 block">Listed in directory</span>
              </button>

              <button
                type="button"
                onClick={() => setPrivacy('private')}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  privacy === 'private'
                    ? 'bg-white text-black border-white font-semibold'
                    : 'bg-black/50 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" /> Private
                </span>
                <span className="text-[11px] opacity-75 mt-1 block">Invite code only</span>
              </button>
            </div>

            <div data-tv-zone="wp-create-password" className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                <span>Optional Room Password</span>
              </label>
              <input
                type="password"
                maxLength={64}
                value={roomPassword}
                onChange={(e) => setRoomPassword(e.target.value)}
                placeholder="Leave blank for open invite code..."
                className="w-full min-h-[40px] bg-black/70 border border-white/15 rounded-xl px-3 text-xs text-white focus:outline-none focus:border-white/40"
              />
            </div>

            <div data-tv-zone="wp-create-capacity" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-300">Maximum Room Capacity</label>
                <span className="text-[11px] font-mono text-emerald-400 tabular-nums">
                  {maxParticipants.toLocaleString()} max
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[8, 25, 100, 500, 1000].map((presetCap) => (
                  <button
                    key={presetCap}
                    type="button"
                    onClick={() => setMaxParticipants(presetCap)}
                    className={`min-h-[36px] rounded-lg border text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                      maxParticipants === presetCap
                        ? 'bg-white text-black border-white'
                        : 'bg-black/60 border-white/10 text-slate-300 hover:border-white/30'
                    }`}
                  >
                    {presetCap.toLocaleString()}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={2}
                max={1000}
                value={maxParticipants}
                onChange={(e) => {
                  const val = Math.max(2, Math.min(1000, Math.round(Number(e.target.value) || 2)));
                  setMaxParticipants(val);
                }}
                aria-label="Custom maximum participants between 2 and 1000"
                className="w-full min-h-[38px] bg-black/70 border border-white/15 rounded-xl px-3 text-xs text-white focus:outline-none focus:border-white/40"
              />
              <p className="text-[11px] text-slate-400 leading-snug">
                Supports up to 1,000 synchronized viewers, live chat &amp; reactions; live WebRTC voice/camera prioritizes active speakers and presenters.
              </p>
            </div>

            <div data-tv-zone="wp-create-toggles" className="space-y-2.5">
              <label className="p-3 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold text-white">Waiting Room Approval</p>
                  <p className="text-[11px] text-slate-400">Host admits new participants manually</p>
                </div>
                <input
                  type="checkbox"
                  checked={hostApprovalRequired}
                  onChange={(e) => setHostApprovalRequired(e.target.checked)}
                  className="w-4 h-4 accent-white cursor-pointer"
                />
              </label>

              <label className="p-3 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold text-white">Allow Viewers to Control Playback</p>
                  <p className="text-[11px] text-slate-400">Grant play, pause, and seek access to guests</p>
                </div>
                <input
                  type="checkbox"
                  checked={followersCanControlPlayback}
                  onChange={(e) => setFollowersCanControlPlayback(e.target.checked)}
                  className="w-4 h-4 accent-white cursor-pointer"
                />
              </label>

              <label className="p-3 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold text-white">Lock After Playback Starts</p>
                  <p className="text-[11px] text-slate-400">Disable late joins once room begins</p>
                </div>
                <input
                  type="checkbox"
                  checked={lockWhenStarted}
                  onChange={(e) => setLockWhenStarted(e.target.checked)}
                  className="w-4 h-4 accent-white cursor-pointer"
                />
              </label>

              <label className="p-3 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold text-white">Auto-Fullscreen for Joining Users</p>
                  <p className="text-[11px] text-slate-400">Open movie in cinema fullscreen automatically when members join</p>
                </div>
                <input
                  type="checkbox"
                  checked={autoFullscreenOnJoin}
                  onChange={(e) => setAutoFullscreenOnJoin(e.target.checked)}
                  className="w-4 h-4 accent-white cursor-pointer"
                />
              </label>
            </div>

            <div data-tv-zone="wp-create-submit">
              <button
                type="submit"
                disabled={isCreating || (Boolean(selectedContent) && !selectedAccess.allowed)}
                className="w-full min-h-[48px] rounded-xl bg-white text-black hover:bg-slate-200 disabled:opacity-45 disabled:cursor-not-allowed font-bold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isCreating ? 'Creating Room...' : 'Launch Watch Party Room'}</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
