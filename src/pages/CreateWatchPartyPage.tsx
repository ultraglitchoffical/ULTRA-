// ULTRA+ Watch Party Hub & Room Creation Experience
// Cinematic Dark Surface Design — Supports Authenticated ULTRA+ Members & Guests

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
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
  AlertTriangle,
  RefreshCw,
  Clock,
  X,
  Film,
  Tv,
  Check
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
import { watchPartyService, RecentWatchPartyRecord } from '../services/watchPartyService';
import {
  resolveWatchPartyServerUrl,
  setWatchPartyServerUrlOverride
} from '../services/watchPartySocketClient';
import { parseWatchPartyJoinInput } from '../utils/watchPartyUtils';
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

type DirectoryFilter = 'all' | 'live' | 'available' | 'movie' | 'tv' | 'passworded';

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

    const mediaId =
      mediaRaw && Number.isInteger(Number(mediaRaw)) && Number(mediaRaw) > 0 ? Number(mediaRaw) : undefined;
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
    cinesrcSyncSupported?: boolean;
    error?: string;
  }>({ checked: false, reachable: false, url: resolveWatchPartyServerUrl().url });
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [customServerUrl, setCustomServerUrl] = useState(resolveWatchPartyServerUrl().url || '');
  const [directorySubNonce, setDirectorySubNonce] = useState(0);

  // Identity (Member OR Guest)
  const [guestDisplayName, setGuestDisplayName] = useState(() => watchPartyService.getStoredGuestName() || '');
  const [guestAvatar, setGuestAvatar] = useState<string | undefined>(() => watchPartyService.getStoredGuestAvatar());

  // Recently Joined Rooms (real localStorage history only)
  const [recentRooms, setRecentRooms] = useState<RecentWatchPartyRecord[]>(() =>
    watchPartyService.getRecentRooms()
  );

  // Directory State
  const [publicParties, setPublicParties] = useState<WatchPartyPublicSummary[]>([]);
  const [directorySummary, setDirectorySummary] = useState<WatchPartyDirectorySummary>({
    totalRoomsOnline: 0,
    totalPeopleWatching: 0
  });
  const [directorySearch, setDirectorySearch] = useState('');
  const [directoryFilter, setDirectoryFilter] = useState<DirectoryFilter>('all');
  const [directorySort, setDirectorySort] = useState<'populated' | 'recent' | 'spaces'>('populated');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [isLoadingDirectory, setIsLoadingDirectory] = useState(true);
  const [directoryError, setDirectoryError] = useState<string | null>(null);

  // Creation State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ContentItem[]>([]);
  const [isSearchingTitles, setIsSearchingTitles] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [selectedContent, setSelectedContent] = useState<ContentItem | null>(null);
  const [isLoadingInitialMedia, setIsLoadingInitialMedia] = useState(false);
  const [seasonNumber, setSeasonNumber] = useState(initialQuery.season || 1);
  const [episodeNumber, setEpisodeNumber] = useState(initialQuery.episode || 1);
  const [partyName, setPartyName] = useState('');
  const [privacy, setPrivacy] = useState<WatchPartyPrivacy>('public');
  const [roomPassword, setRoomPassword] = useState('');
  const [selectedServer, setSelectedServer] = useState<WatchPartyServerId>('cinesrc');
  const [maxParticipants, setMaxParticipants] = useState<number>(25);
  const [hostApprovalRequired, setHostApprovalRequired] = useState(false);
  const [followersCanControlPlayback, setFollowersCanControlPlayback] = useState(false);
  const [lockWhenStarted, setLockWhenStarted] = useState(false);
  const [autoFullscreenOnJoin, setAutoFullscreenOnJoin] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const policyRestricted = isPolicyRestricted(activeAgePolicy);

  // Check backend health & subscribe to connection state
  const refreshBackendStatus = useCallback(async () => {
    const res = await watchPartyService.checkHealth();
    setServerHealth({
      checked: true,
      reachable: res.reachable,
      url: res.url,
      storageMode: res.storageMode,
      supabasePersistence: res.supabasePersistence,
      cinesrcSyncSupported: res.cinesrcSyncSupported,
      error: res.error
    });
    setDirectorySubNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    refreshBackendStatus();
    const unsubConn = watchPartyService.subscribeConnectionState(setConnectionState);
    return () => unsubConn();
  }, [refreshBackendStatus]);

  // Dismiss title search dropdown on outside click or Escape
  useEffect(() => {
    if (!isSearchOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSearchOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isSearchOpen]);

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
    } else if (directoryFilter === 'movie') {
      base = base.filter((p) => p.content.type === 'movie');
    } else if (directoryFilter === 'tv') {
      base = base.filter((p) => p.content.type === 'tv');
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
  }, [serverHealth.url, directorySubNonce]);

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

  // Handle Quick Join by Code or URL (preserves ?invite= token)
  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseWatchPartyJoinInput(joinCodeInput);
    if (!parsed.code) {
      showToast('Enter a valid room code or invite link.', 'error');
      return;
    }
    onNavigate(
      parsed.inviteToken
        ? `/watch-party/${encodeURIComponent(parsed.code)}?invite=${encodeURIComponent(parsed.inviteToken)}`
        : `/watch-party/${encodeURIComponent(parsed.code)}`
    );
  };

  // Handle Content Search Input with loading/error states
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      setIsSearchingTitles(false);
      setSearchError(null);
      return;
    }

    let cancelled = false;
    setIsSearchingTitles(true);
    setSearchError(null);
    setIsSearchOpen(true);

    const timer = setTimeout(async () => {
      try {
        const results = await api.searchContent(q);
        if (cancelled) return;
        setSearchResults(results.slice(0, 7));
      } catch {
        if (cancelled) return;
        setSearchResults([]);
        setSearchError('Unable to search titles right now. Try again.');
      } finally {
        if (!cancelled) setIsSearchingTitles(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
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
    if (identity.isGuest) {
      if (guestDisplayName.trim()) {
        watchPartyService.saveGuestDisplayName(guestDisplayName.trim());
      }
      watchPartyService.saveGuestAvatar(guestAvatar);
    }

    setIsCreating(true);
    try {
      const party = await watchPartyService.createParty({
        partyName: partyName.trim() || `${identity.name}'s Watch Party`,
        content: selectedClassification
          ? {
              ...selectedContent,
              classification: selectedClassification,
              certification: selectedClassification.officialCode || selectedContent.certification
            }
          : selectedContent,
        hostId: identity.id,
        hostProfileId: identity.profileId,
        hostName: identity.name,
        hostAvatar: identity.avatar,
        isGuest: identity.isGuest,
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

      const code = party.roomCode || party.id;
      watchPartyService.recordRecentRoom({
        roomCode: code,
        partyName: party.partyName,
        title: selectedContent.title,
        mediaType: selectedContent.type === 'tv' ? 'tv' : 'movie',
        posterPath: selectedContent.posterPath ?? null,
        backdropPath: selectedContent.backdropPath ?? null,
        hostName: identity.name
      });
      setRecentRooms(watchPartyService.getRecentRooms());

      showToast(`Watch Party ${code} created.`, 'success');
      onNavigate(`/watch-party/${encodeURIComponent(code)}`);
    } catch (err: any) {
      showToast(err?.message || 'Unable to create Watch Party room.', 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const identityName = user
    ? activeProfile?.displayName || activeProfile?.name || user.name || 'Member'
    : 'Guest';
  const showBackendWarning = serverHealth.checked && (!serverHealth.reachable || !serverHealth.url);
  const selectedBackdrop = selectedContent?.backdropPath
    ? resolveTmdbImageUrl(selectedContent.backdropPath, 'w780')
    : '';
  const selectedPoster = selectedContent?.posterPath
    ? resolveTmdbImageUrl(selectedContent.posterPath, 'w342')
    : '';

  return (
    <div className="wp-full-min-h bg-[#06070A] text-white overflow-x-hidden">
      {/* Subtle Top Atmospheric Gradient */}
      <div className="relative max-w-[1480px] 2xl:max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-10 pt-8 sm:pt-12 pb-16 space-y-10">
        {/* Cinematic Hero Header */}
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 pb-8 border-b border-white/[0.08]">
          <div className="space-y-4 max-w-2xl">
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="font-semibold uppercase tracking-[0.18em] text-slate-200">
                Watch Party
              </span>
              <span>·</span>
              <span>{user ? `Signed in as ${identityName}` : 'Guest access enabled'}</span>
              {serverHealth.checked && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        connectionState === 'connected' || serverHealth.reachable
                          ? 'bg-emerald-400'
                          : 'bg-amber-400'
                      }`}
                    />
                    <span>
                      {connectionState === 'connected' || serverHealth.reachable ? 'Online' : 'Offline'}
                    </span>
                  </span>
                </>
              )}
            </div>

            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08]">
              Watch together, in sync.
            </h1>

            <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-xl">
              Host private screenings or join open rooms with synchronized playback, live chat, queue voting, and optional voice or video.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className="min-h-[44px] px-6 rounded-xl bg-white text-black hover:bg-neutral-200 font-semibold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Host a Room</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('directory')}
                className="min-h-[44px] px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-white font-medium text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="w-4 h-4" />
                <span>Browse Rooms</span>
              </button>
              <button
                type="button"
                onClick={() => setShowServerConfig((v) => !v)}
                className="min-h-[44px] px-3.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.05] text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Watch Party server endpoint"
              >
                <Server className="w-3.5 h-3.5" />
                <span>Server</span>
              </button>
            </div>
          </div>

          {/* Quick Join Box */}
          <form
            data-tv-zone="wp-join-code"
            onSubmit={handleJoinByCode}
            className="w-full lg:w-[380px] shrink-0 space-y-2.5"
          >
            <label htmlFor="wp-quick-join" className="text-xs font-medium text-slate-400 block">
              Have a room code or invite link?
            </label>
            <div className="flex gap-2">
              <input
                id="wp-quick-join"
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                placeholder="Paste code or invite URL"
                className="flex-1 min-w-0 min-h-[44px] bg-[#0E1117] border border-white/[0.12] rounded-xl px-4 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-white/40 transition-colors"
              />
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-white/[0.1] hover:bg-white hover:text-black text-white font-semibold text-sm inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Join</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </header>

        {/* Compact Backend Unreachable Alert (Only Shown When Actually Offline / Unconfigured) */}
        {showBackendWarning && (
          <div
            data-tv-zone="wp-backend-status"
            className="rounded-xl bg-amber-500/[0.07] border border-amber-500/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
              <p className="text-xs text-amber-100/90 leading-relaxed">
                {!serverHealth.url
                  ? 'No Watch Party server endpoint is configured. Set your backend URL to host or join live rooms.'
                  : `Cannot reach the Watch Party server at ${serverHealth.url}. Check your connection or try again.`}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={refreshBackendStatus}
                className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={() => setShowServerConfig(true)}
                className="px-3 py-1.5 rounded-lg bg-white text-black hover:bg-neutral-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Configure
              </button>
            </div>
          </div>
        )}

        {/* Collapsible Endpoint Override Drawer */}
        {showServerConfig && (
          <form
            data-tv-zone="wp-endpoint-config"
            onSubmit={handleSaveServerOverride}
            className="rounded-2xl bg-[#0B0D12] border border-white/[0.1] p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white">Watch Party Server Endpoint</h2>
                <p className="text-xs text-slate-500">
                  Current source: {resolveWatchPartyServerUrl().source}
                  {serverHealth.storageMode ? ` · ${serverHealth.supabasePersistence?.enabled ? 'Supabase' : serverHealth.storageMode}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowServerConfig(false)}
                aria-label="Close server settings"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                value={customServerUrl}
                onChange={(e) => setCustomServerUrl(e.target.value)}
                placeholder="https://your-watch-party-service.up.railway.app"
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-black/60 border border-white/[0.12] text-xs text-white focus:outline-none focus:border-white/40"
              />
              <button
                type="submit"
                className="px-5 min-h-[42px] rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Save Endpoint
              </button>
              <button
                type="button"
                onClick={() => {
                  setCustomServerUrl('');
                  setWatchPartyServerUrlOverride(null);
                  refreshBackendStatus();
                  setShowServerConfig(false);
                }}
                className="px-4 min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
              >
                Reset Default
              </button>
            </div>
          </form>
        )}

        {/* Recently Joined Strip (Real localStorage history only) */}
        {recentRooms.length > 0 && activeTab === 'directory' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5" />
                <span>Recently Visited</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  watchPartyService.clearRecentRooms();
                  setRecentRooms([]);
                }}
                className="text-xs text-slate-500 hover:text-slate-300 cursor-pointer"
              >
                Clear history
              </button>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {recentRooms.map((r) => (
                <div
                  key={r.roomCode}
                  className="group relative flex items-center gap-3 min-w-[240px] max-w-[300px] p-2.5 pr-8 rounded-xl bg-[#0C0E14] border border-white/[0.08] hover:border-white/[0.2] transition-colors shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => onNavigate(`/watch-party/${encodeURIComponent(r.roomCode)}`)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    {r.posterPath ? (
                      <img
                        src={resolveTmdbImageUrl(r.posterPath, 'w92')}
                        alt={r.title}
                        referrerPolicy="no-referrer"
                        className="w-9 h-12 rounded-md object-cover bg-neutral-900 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-12 rounded-md bg-white/[0.05] flex items-center justify-center shrink-0 text-slate-500">
                        {r.mediaType === 'tv' ? <Tv className="w-4 h-4" /> : <Film className="w-4 h-4" />}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{r.partyName}</p>
                      <p className="text-[11px] text-slate-400 truncate">{r.title}</p>
                      <p className="text-[10px] font-mono text-slate-500 mt-0.5">{r.roomCode}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${r.partyName} from recent rooms`}
                    onClick={() => {
                      watchPartyService.removeRecentRoom(r.roomCode);
                      setRecentRooms(watchPartyService.getRecentRooms());
                    }}
                    className="absolute top-2 right-2 p-1 rounded text-slate-600 hover:text-white opacity-70 group-hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Primary Section Tabs & Real-Time Totals */}
        <div
          data-tv-zone="wp-hub-tabs"
          className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-white/[0.08] gap-3"
        >
          <div role="tablist" aria-label="Watch Party sections" className="flex gap-6 text-sm font-medium">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'directory'}
              onClick={() => setActiveTab('directory')}
              className={`pb-3.5 border-b-2 transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'directory'
                  ? 'border-white text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <span>Public Rooms</span>
              <span className="text-xs text-slate-500 tabular-nums">{publicParties.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'create'}
              onClick={() => setActiveTab('create')}
              className={`pb-3.5 border-b-2 transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'create'
                  ? 'border-white text-white'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <span>Create Room</span>
            </button>
          </div>

          <div className="flex items-center gap-3 pb-3 sm:pb-3 text-xs text-slate-400 tabular-nums">
            <span>{liveDirectoryStats.totalRoomsOnline} active rooms</span>
            <span>·</span>
            <span>{liveDirectoryStats.totalPeopleWatching.toLocaleString()} watching</span>
          </div>
        </div>

        {/* TAB 1: Public Room Directory */}
        {activeTab === 'directory' && (
          <div className="space-y-6">
            {/* Search, Filter & Sort Controls */}
            <div
              data-tv-zone="wp-directory-controls"
              className="flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  placeholder="Search rooms, titles, or hosts..."
                  className="w-full min-h-[40px] pl-10 pr-4 rounded-xl bg-[#0C0E14] border border-white/[0.1] text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-white/30"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'live', label: 'Playing' },
                    { id: 'available', label: 'Open Seats' },
                    { id: 'movie', label: 'Movies' },
                    { id: 'tv', label: 'Series' },
                    { id: 'passworded', label: 'Protected' }
                  ] as const
                ).map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setDirectoryFilter(flt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      directoryFilter === flt.id
                        ? 'bg-white text-black'
                        : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    {flt.label}
                  </button>
                ))}

                <select
                  value={directorySort}
                  onChange={(e) => setDirectorySort(e.target.value as any)}
                  aria-label="Sort public Watch Party rooms"
                  className="min-h-[34px] ml-1 px-3 rounded-lg bg-[#0C0E14] border border-white/[0.1] text-xs text-slate-300 focus:outline-none focus:border-white/30"
                >
                  <option value="populated">Most viewers</option>
                  <option value="recent">Newest</option>
                  <option value="spaces">Most open seats</option>
                </select>
              </div>
            </div>

            {isLoadingDirectory || (policyRestricted && isCheckingDirectoryPolicy) ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-[#0B0D12] border border-white/[0.07] overflow-hidden animate-pulse"
                  >
                    <div className="aspect-[16/9] bg-white/[0.04]" />
                    <div className="p-4 space-y-2.5">
                      <div className="h-4 w-2/3 rounded bg-white/[0.06]" />
                      <div className="h-3 w-1/2 rounded bg-white/[0.04]" />
                      <div className="h-9 w-full rounded-lg bg-white/[0.05] mt-3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : directoryError ? (
              <div
                data-tv-zone="wp-directory-error"
                className="p-10 text-center rounded-2xl bg-[#0B0D12] border border-white/[0.08] space-y-4"
              >
                <AlertTriangle className="w-6 h-6 text-amber-400 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-white">Couldn’t load public rooms</p>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">{directoryError}</p>
                </div>
                <button
                  type="button"
                  onClick={refreshBackendStatus}
                  className="px-5 py-2.5 rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-semibold cursor-pointer"
                >
                  Retry Connection
                </button>
              </div>
            ) : visiblePublicParties.length === 0 ? (
              <div
                data-tv-zone="wp-directory-empty"
                className="py-16 px-6 text-center rounded-2xl bg-[#0B0D12] border border-white/[0.07] space-y-4"
              >
                <Globe className="w-7 h-7 text-slate-600 mx-auto" />
                <div className="space-y-1 max-w-md mx-auto">
                  <p className="text-base font-semibold text-white">
                    {publicParties.length > 0 && policyRestricted
                      ? `No rooms fit your ${activeAgePolicy.maxAgeBand} limit`
                      : publicParties.length > 0
                      ? 'No matching rooms found'
                      : !serverHealth.url
                      ? 'Server endpoint required'
                      : 'No public screenings right now'}
                  </p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {publicParties.length > 0
                      ? 'Try clearing your search or switching filters.'
                      : 'Start a screening room and invite friends with a shareable code.'}
                  </p>
                </div>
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
                  className="px-5 py-2.5 rounded-xl bg-white text-black hover:bg-neutral-200 font-semibold text-xs cursor-pointer"
                >
                  {publicParties.length > 0 ? 'Reset Filters' : 'Host a Watch Party'}
                </button>
              </div>
            ) : (
              <div data-tv-group="grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {visiblePublicParties.map((p) => {
                  const maxCap = Math.max(2, p.maxParticipants || 25);
                  const occupancyPct = Math.min(100, Math.round(((p.participantCount || 0) / maxCap) * 100));
                  const isRoomFull = p.participantCount >= maxCap;
                  const isLive = Boolean(p.playbackState?.playing || p.status === 'LIVE');
                  const artwork = p.content.backdropPath
                    ? resolveTmdbImageUrl(p.content.backdropPath, 'w780')
                    : p.content.posterPath
                    ? resolveTmdbImageUrl(p.content.posterPath, 'w500')
                    : '';

                  return (
                    <article
                      key={p.id}
                      className="group rounded-2xl bg-[#0B0D12] border border-white/[0.08] hover:border-white/[0.2] overflow-hidden flex flex-col transition-colors"
                    >
                      {/* Artwork Banner */}
                      <div className="relative aspect-[16/9] bg-neutral-950 overflow-hidden">
                        {artwork ? (
                          <img
                            src={artwork}
                            alt={p.content.title}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="w-full h-full object-cover opacity-80 group-hover:scale-[1.03] transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-700">
                            {p.content.type === 'tv' ? <Tv className="w-8 h-8" /> : <Film className="w-8 h-8" />}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D12] via-[#0B0D12]/25 to-transparent" />

                        <div className="absolute top-3 left-3 flex items-center gap-2 text-[11px] font-medium text-white">
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${isLive ? 'bg-emerald-400' : 'bg-slate-400'}`}
                            />
                            <span>{isLive ? 'Playing' : 'Lobby'}</span>
                          </span>
                          {p.hasPassword && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm text-slate-200">
                              <Lock className="w-3 h-3" />
                            </span>
                          )}
                        </div>

                        <div className="absolute bottom-3 left-4 right-4">
                          <h3 className="text-base font-semibold text-white truncate">{p.partyName}</h3>
                          <p className="text-xs text-slate-300/90 truncate">
                            {p.content.title}
                            {p.content.type === 'tv' && p.playbackState?.seasonNumber
                              ? ` · S${p.playbackState.seasonNumber}E${p.playbackState.episodeNumber || 1}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      {/* Room Info & Join CTA */}
                      <div className="p-4 pt-3 flex-1 flex flex-col justify-between gap-4">
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between text-xs text-slate-400 gap-2">
                            <span className="flex items-center gap-2 min-w-0">
                              <WatchPartyAvatar name={p.hostName} avatar={p.hostAvatar} size="xs" />
                              <span className="truncate text-slate-300">{p.hostName}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums text-slate-300 shrink-0">
                              <Users className="w-3.5 h-3.5 text-slate-500" />
                              {p.participantCount.toLocaleString()}/{maxCap.toLocaleString()}
                            </span>
                          </div>
                          <div className="h-1 w-full rounded-full bg-white/[0.08] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                isRoomFull ? 'bg-rose-400' : 'bg-white/80'
                              }`}
                              style={{ width: `${Math.max(4, occupancyPct)}%` }}
                            />
                          </div>
                          <p className="text-[11px] font-mono text-slate-400">
                            {p.roomCode} ·{' '}
                            {p.selectedServer === 'cinesrc'
                              ? 'CineSRC'
                              : p.selectedServer === 'vidzen'
                              ? 'VidZen'
                              : String(p.selectedServer || 'cinesrc').toUpperCase()}
                          </p>
                        </div>

                        <button
                          type="button"
                          data-tv-grid-item="true"
                          onClick={() => onNavigate(`/watch-party/${encodeURIComponent(p.roomCode || p.id)}`)}
                          className="w-full min-h-[40px] rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>{isRoomFull ? 'Room Full' : 'Join Room'}</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Create Watch Party Room */}
        {activeTab === 'create' && (
          <form onSubmit={handleCreateParty} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: Room Configuration */}
            <div className="lg:col-span-7 space-y-6">
              {/* Guest Host Identity */}
              {!user && (
                <section
                  data-tv-zone="wp-create-guest"
                  className="rounded-2xl bg-[#0B0D12] border border-white/[0.08] p-5 space-y-4"
                >
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300 flex items-center justify-between">
                      <span>Host Display Name</span>
                      <span className="text-[11px] text-slate-500">Guest mode</span>
                    </label>
                    <input
                      type="text"
                      maxLength={48}
                      value={guestDisplayName}
                      onChange={(e) => setGuestDisplayName(e.target.value)}
                      placeholder="Enter your display name (optional)"
                      className="w-full min-h-[42px] bg-black/60 border border-white/[0.12] rounded-xl px-3.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-white/40"
                    />
                  </div>
                  <GuestAvatarSelector
                    displayName={guestDisplayName || 'Guest Host'}
                    value={guestAvatar}
                    onChange={setGuestAvatar}
                    compact
                  />
                </section>
              )}

              {/* Title Picker */}
              <section
                data-tv-zone="wp-create-search"
                className="rounded-2xl bg-[#0B0D12] border border-white/[0.08] p-5 sm:p-6 space-y-4"
              >
                <h2 className="text-sm font-semibold text-white">Choose a Movie or Series</h2>

                <div ref={searchContainerRef} className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onFocus={() => {
                      if (searchQuery.trim()) setIsSearchOpen(true);
                    }}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search TMDB movies & TV series..."
                    className="w-full min-h-[44px] bg-black/60 border border-white/[0.12] rounded-xl pl-10 pr-9 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-white/40"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => {
                        setSearchQuery('');
                        setSearchResults([]);
                        setIsSearchOpen(false);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}

                  {isSearchOpen && searchQuery.trim() && (
                    <div className="absolute left-0 right-0 top-full mt-2 bg-[#0F1219] border border-white/[0.12] rounded-xl overflow-hidden z-30 shadow-2xl p-1.5 max-h-[340px] overflow-y-auto">
                      {isSearchingTitles || isCheckingSearchPolicy ? (
                        <div className="p-4 text-xs text-slate-400">Searching titles...</div>
                      ) : searchError ? (
                        <div className="p-4 text-xs text-amber-300">{searchError}</div>
                      ) : filteredSearchResults.length === 0 ? (
                        <div className="p-4 text-xs text-slate-500">No matching titles found.</div>
                      ) : (
                        filteredSearchResults.map((item) => (
                          <button
                            key={`${item.type}-${item.id}`}
                            type="button"
                            onClick={() => {
                              setSelectedContent(item);
                              setSearchQuery('');
                              setSearchResults([]);
                              setIsSearchOpen(false);
                            }}
                            className="w-full text-left p-2.5 hover:bg-white/[0.08] rounded-lg flex items-center gap-3 cursor-pointer transition-colors"
                          >
                            {item.posterPath ? (
                              <img
                                src={resolveTmdbImageUrl(item.posterPath, 'w92')}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                className="w-8 h-12 object-cover rounded bg-neutral-900 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-12 rounded bg-white/[0.05] flex items-center justify-center shrink-0 text-slate-500">
                                {item.type === 'tv' ? <Tv className="w-3.5 h-3.5" /> : <Film className="w-3.5 h-3.5" />}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-white truncate">{item.title}</p>
                              <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-400">
                                <span>
                                  {item.year ? `${item.year} · ` : ''}
                                  {item.type === 'movie' ? 'Movie' : 'Series'}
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
                  <p className="text-xs text-slate-400">Loading selected title...</p>
                )}

                {selectedContent?.type === 'tv' && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-xs text-slate-400">Season</label>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={seasonNumber}
                        onChange={(e) => setSeasonNumber(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full min-h-[40px] px-3 rounded-xl bg-black/60 border border-white/[0.12] text-sm text-white tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-400">Episode</label>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={episodeNumber}
                        onChange={(e) => setEpisodeNumber(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full min-h-[40px] px-3 rounded-xl bg-black/60 border border-white/[0.12] text-sm text-white tabular-nums"
                      />
                    </div>
                  </div>
                )}

                {selectedContent && !selectedAccess.allowed && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200 flex items-center gap-2">
                    <Shield className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{selectedAccess.reason}</span>
                  </div>
                )}
              </section>

              {/* Room Details & Sync Provider */}
              <section className="rounded-2xl bg-[#0B0D12] border border-white/[0.08] p-5 sm:p-6 space-y-5">
                <div data-tv-zone="wp-create-title" className="space-y-1.5">
                  <label htmlFor="wp-room-title" className="text-sm font-semibold text-white block">
                    Room Name
                  </label>
                  <input
                    id="wp-room-title"
                    type="text"
                    maxLength={80}
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    placeholder={`${identityName}'s Watch Party`}
                    className="w-full min-h-[44px] bg-black/60 border border-white/[0.12] rounded-xl px-3.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-white/40"
                  />
                </div>

                <div data-tv-zone="wp-create-providers" className="space-y-2.5">
                  <label className="text-sm font-semibold text-white block">Playback Sync Provider</label>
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
                              ? 'bg-black/30 border-white/[0.05] text-slate-600 cursor-not-allowed'
                              : isSelected
                              ? 'bg-white text-black border-white cursor-pointer'
                              : 'bg-black/50 border-white/[0.1] text-slate-200 hover:border-white/25 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold flex items-center gap-1.5">
                              {prov.name}
                              <span
                                className={`text-[10px] font-semibold uppercase tracking-wide ${
                                  isSelected
                                    ? 'opacity-75'
                                    : prov.id === 'cinesrc'
                                    ? 'text-emerald-400'
                                    : 'opacity-60'
                                }`}
                              >
                                {prov.badge}
                              </span>
                            </span>
                            {isSelected ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <span className="text-[11px] opacity-60">{prov.supported ? 'Select' : 'No sync'}</span>
                            )}
                          </div>
                          <p className="text-[11px] opacity-75 mt-1 leading-snug">{prov.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                  {serverHealth.checked && serverHealth.reachable && serverHealth.cinesrcSyncSupported === false && (
                    <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2.5 text-[11px] text-amber-200 leading-relaxed">
                      The connected Watch Party server is running an older build that still falls back to{' '}
                      <span className="font-semibold">VidZen</span> and caps new rooms at{' '}
                      <span className="font-semibold">12 viewers</span>. Redeploy{' '}
                      <span className="font-mono">ultra-watch-party-server</span> to activate CineSRC sync and custom room capacities.
                    </div>
                  )}
                </div>
              </section>

              {/* Privacy, Capacity & Permissions */}
              <section className="rounded-2xl bg-[#0B0D12] border border-white/[0.08] p-5 sm:p-6 space-y-5">
                <h2 className="text-sm font-semibold text-white">Access &amp; Controls</h2>

                <div data-tv-zone="wp-create-privacy" className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPrivacy('public')}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      privacy === 'public'
                        ? 'bg-white text-black border-white'
                        : 'bg-black/50 border-white/[0.1] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5" /> Public
                    </span>
                    <span className="text-[11px] opacity-75 mt-1 block">Listed in directory</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPrivacy('private')}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      privacy === 'private'
                        ? 'bg-white text-black border-white'
                        : 'bg-black/50 border-white/[0.1] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" /> Private
                    </span>
                    <span className="text-[11px] opacity-75 mt-1 block">Code or invite pass only</span>
                  </button>
                </div>

                <div data-tv-zone="wp-create-password" className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                    <span>Room Password (optional)</span>
                  </label>
                  <input
                    type="password"
                    maxLength={64}
                    value={roomPassword}
                    onChange={(e) => setRoomPassword(e.target.value)}
                    placeholder="Leave blank for open code entry"
                    className="w-full min-h-[42px] bg-black/60 border border-white/[0.12] rounded-xl px-3.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-white/40"
                  />
                </div>

                <div data-tv-zone="wp-create-capacity" className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-300">Room Capacity</label>
                    <span className="text-xs font-mono text-slate-300 tabular-nums">
                      {maxParticipants.toLocaleString()} viewers
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {[8, 25, 100, 500, 1000].map((presetCap) => (
                      <button
                        key={presetCap}
                        type="button"
                        onClick={() => setMaxParticipants(presetCap)}
                        className={`min-h-[38px] rounded-lg border text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                          maxParticipants === presetCap
                            ? 'bg-white text-black border-white'
                            : 'bg-black/50 border-white/[0.1] text-slate-400 hover:text-white hover:border-white/25'
                        }`}
                      >
                        {presetCap.toLocaleString()}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Chat &amp; sync support up to 1,000 viewers. Voice and camera use a peer-to-peer mesh focused on active speakers.
                  </p>
                </div>

                <div data-tv-zone="wp-create-toggles" className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                  <CreateToggle
                    title="Waiting room approval"
                    desc="Approve each viewer before they enter"
                    checked={hostApprovalRequired}
                    onChange={setHostApprovalRequired}
                  />
                  <CreateToggle
                    title="Shared playback control"
                    desc="Allow viewers to play, pause, and seek"
                    checked={followersCanControlPlayback}
                    onChange={setFollowersCanControlPlayback}
                  />
                  <CreateToggle
                    title="Lock after playback starts"
                    desc="Prevent late joins once the movie starts"
                    checked={lockWhenStarted}
                    onChange={setLockWhenStarted}
                  />
                  <CreateToggle
                    title="Auto-fullscreen on join"
                    desc="Open the movie stage fullscreen for new viewers"
                    checked={autoFullscreenOnJoin}
                    onChange={setAutoFullscreenOnJoin}
                  />
                </div>
              </section>
            </div>

            {/* Right Column: Sticky Live Cinema Preview */}
            <aside className="lg:col-span-5 lg:sticky lg:top-8 space-y-4">
              <div className="rounded-2xl bg-[#0B0D12] border border-white/[0.1] overflow-hidden shadow-2xl">
                <div className="relative aspect-[16/9] bg-neutral-950 overflow-hidden">
                  {selectedBackdrop ? (
                    <img
                      src={selectedBackdrop}
                      alt={selectedContent?.title || ''}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-85"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-600 gap-2">
                      <Film className="w-8 h-8" />
                      <span className="text-xs">Select a title to preview your room</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D12] via-[#0B0D12]/30 to-transparent" />
                </div>

                <div className="p-5 sm:p-6 space-y-4 -mt-8 relative">
                  <div className="flex items-end gap-4">
                    {selectedPoster && (
                      <img
                        src={selectedPoster}
                        alt={selectedContent?.title || ''}
                        referrerPolicy="no-referrer"
                        className="w-16 h-24 rounded-lg object-cover shadow-xl border border-white/10 shrink-0 bg-neutral-900"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-lg font-bold text-white leading-tight truncate">
                        {partyName.trim() || `${identityName}'s Watch Party`}
                      </p>
                      <p className="text-xs text-slate-300 truncate">
                        {selectedContent
                          ? `${selectedContent.title}${
                              selectedContent.type === 'tv' ? ` · S${seasonNumber}E${episodeNumber}` : ''
                            }`
                          : 'No title selected yet'}
                      </p>
                      {selectedContent && (
                        <div className="pt-0.5 flex items-center gap-2">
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
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap text-xs text-slate-400 pt-2 border-t border-white/[0.07] tabular-nums">
                    <span>{privacy === 'public' ? 'Public room' : 'Private room'}</span>
                    <span>·</span>
                    <span>Up to {maxParticipants.toLocaleString()}</span>
                    <span>·</span>
                    <span className="text-slate-200 font-medium">
                      {selectedServer === 'cinesrc' ? 'CineSRC (Primary)' : 'VidZen (Fallback)'}
                    </span>
                    {roomPassword.trim() && (
                      <>
                        <span>·</span>
                        <span>Password set</span>
                      </>
                    )}
                  </div>

                  <div data-tv-zone="wp-create-submit" className="pt-1">
                    <button
                      type="submit"
                      disabled={isCreating || !selectedContent || !selectedAccess.allowed}
                      className="w-full min-h-[48px] rounded-xl bg-white text-black hover:bg-neutral-200 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>{isCreating ? 'Creating Room...' : 'Launch Watch Party'}</span>
                    </button>
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed px-1">
                Private rooms are hidden from the public directory. After launch, you can generate single-use invite passes from Room Settings.
              </p>
            </aside>
          </form>
        )}
      </div>
    </div>
  );
};

interface CreateToggleProps {
  title: string;
  desc: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const CreateToggle: React.FC<CreateToggleProps> = ({ title, desc, checked, onChange }) => (
  <label className="py-3.5 flex items-center justify-between gap-4 cursor-pointer">
    <div className="space-y-0.5 min-w-0">
      <p className="text-xs font-medium text-white">{title}</p>
      <p className="text-[11px] text-slate-500">{desc}</p>
    </div>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="w-4 h-4 accent-white cursor-pointer shrink-0"
    />
  </label>
);
