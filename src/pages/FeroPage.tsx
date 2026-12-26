// ULTRA+ Fero — Conversational AI Discovery Studio (Movies, TV Series & Anime)
// ChatGPT-style workspace in ULTRA+ visual identity: responsive viewport lock, collapsible
// history rail, real SSE streaming, multi-turn memory, markdown formatting, and verified TMDB cards.

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Sparkles,
  Plus,
  Search,
  Pin,
  PinOff,
  Pencil,
  Trash2,
  PanelLeftClose,
  PanelLeftOpen,
  Square,
  ArrowUp,
  ArrowDown,
  Copy,
  Check,
  RotateCcw,
  Play,
  BookmarkPlus,
  BookmarkCheck,
  ListPlus,
  Compass,
  Clock,
  Tv,
  RefreshCw,
  Bot,
  SlidersHorizontal,
  X,
  ThumbsDown,
  Shield,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  ExternalLink,
  Loader2,
  Zap
} from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import {
  FeroMode,
  FeroMessage,
  FeroConversation,
  FeroUserContext,
  ContentItem
} from '../types/index';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { TasteProfileModal } from '../components/personalization/TasteProfileModal';
import { FeroMarkdown } from '../components/fero/FeroMarkdown';
import {
  listFeroConversations,
  createOrSaveFeroConversation,
  persistFeroMessage,
  renameFeroConversation,
  togglePinFeroConversation,
  deleteFeroConversation,
  groupConversationsByDate,
  generateConversationTitle,
  clearAllFeroLocalCache
} from '../services/feroConversationService';
import {
  getContentDetailPath,
  getWatchPath
} from '../utils/mediaUrl';
import {
  useBackdropQuality,
  getOptimizedImageUrl,
  recordBackdropLoadMetric
} from '../utils/performance';
import {
  batchResolveClassifications,
  filterCatalogForPolicy,
  isPolicyRestricted
} from '../services/classification/contentPolicyEnforcer';
import { CertificationBadge } from '../components/ui/CertificationBadge';
import { TMDB_GENRE_NAMES } from '../services/personalization/tasteAnalyticsHelpers';

interface StarterCardOption {
  id: string;
  mode: FeroMode;
  label: string;
  icon: React.ReactNode;
  prompt: string;
  desc: string;
}

const STARTER_CARDS: StarterCardOption[] = [
  {
    id: 'tonight',
    mode: 'tonight',
    label: "Tonight's Picks",
    icon: <Clock className="w-4 h-4" />,
    prompt: 'What should I watch tonight? Give me curated movie, series, and anime options with quick reasoning.',
    desc: 'Tailored films, series, and anime for tonight'
  },
  {
    id: 'hidden_gems',
    mode: 'hidden_gems',
    label: 'Hidden Gems',
    icon: <Compass className="w-4 h-4" />,
    prompt: 'Recommend underrated, lesser-known hidden gem movies or series with strong writing and craft.',
    desc: 'Acclaimed cinema that flew under the mainstream radar'
  },
  {
    id: 'anime_spotlight',
    mode: 'discovery',
    label: 'Anime Spotlight',
    icon: <Sparkles className="w-4 h-4" />,
    prompt: 'Recommend standout anime series or anime films tailored to my taste with distinct atmosphere and animation.',
    desc: 'Acclaimed anime series and films matched to your taste'
  },
  {
    id: 'weekend',
    mode: 'weekend',
    label: 'Weekend Watch Plan',
    icon: <Tv className="w-4 h-4" />,
    prompt: 'Build a structured weekend marathon or double-feature watch plan with viewing order.',
    desc: 'Sequential double features and multi-title marathons'
  }
];

const MODE_FILTER_CHIPS: { id: FeroMode; label: string }[] = [
  { id: 'tonight', label: "Tonight's Picks" },
  { id: 'hidden_gems', label: 'Hidden Gems' },
  { id: 'binge', label: 'Binge Series' },
  { id: 'quick_watch', label: 'Quick Watch' },
  { id: 'weekend', label: 'Weekend Plan' },
  { id: 'surprise_me', label: 'Surprise Me' },
  { id: 'different', label: 'Outside Comfort Zone' }
];

const EXAMPLE_STARTER_PROMPTS = [
  'Underrated 90s sci-fi movie with sharp writing',
  'Dark psychological anime thriller similar to Monster',
  'What do you know about my taste profile so far?',
  'Slow-burn mystery series I can finish in a weekend'
];

function formatRuntime(minutes?: number): string | null {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function getDisplayMediaType(item: ContentItem): string {
  const isAnime =
    Boolean(item.animeFormat) ||
    item.keywords?.some((k) => k.toLowerCase() === 'anime') ||
    (Boolean(item.genreIds?.includes(16)) && item.originalLanguage === 'ja');

  if (isAnime) {
    return item.type === 'movie' ? 'Anime Film' : 'Anime Series';
  }
  return item.type === 'tv' ? 'Series' : 'Movie';
}

function serializeHistoryMessage(msg: FeroMessage): { role: 'user' | 'assistant'; content: string } {
  if (msg.sender === 'user') {
    return { role: 'user', content: msg.text };
  }
  const baseText = msg.text.trim();
  const recTitles = (msg.recommendations || [])
    .slice(0, 8)
    .map((r) => `${r.item.title}${r.item.year ? ` (${r.item.year})` : ''}`)
    .filter(Boolean);

  if (recTitles.length === 0) {
    return { role: 'assistant', content: baseText };
  }
  return {
    role: 'assistant',
    content: `${baseText}\n[Recommended titles: ${recTitles.join(', ')}]`
  };
}

interface FeroRecommendationCardProps {
  item: ContentItem;
  matchReason: string;
  confidence: number;
  highlightTag: string;
  resolvedQuality: 'normal' | 'hd' | '4k';
  isLight: boolean;
  ratingRegion: string;
  inList: boolean;
  inQueue: boolean;
  isStreaming: boolean;
  onNavigate: (path: string) => void;
  onToggleList: () => void;
  onToggleQueue: () => void;
  onAskSimilar: () => void;
  onNotInterested: () => void;
}

const FeroRecommendationCard: React.FC<FeroRecommendationCardProps> = ({
  item,
  matchReason,
  confidence,
  highlightTag,
  resolvedQuality,
  isLight,
  ratingRegion,
  inList,
  inQueue,
  isStreaming,
  onNavigate,
  onToggleList,
  onToggleQueue,
  onAskSimilar,
  onNotInterested
}) => {
  const rawImg = item.backdropPath || item.posterPath;
  const imgSrc = getOptimizedImageUrl(rawImg, 'backdrop', resolvedQuality);
  const [imgFailed, setImgFailed] = useState(false);
  const loadStartRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : 0);

  useEffect(() => {
    setImgFailed(false);
    loadStartRef.current = typeof performance !== 'undefined' ? performance.now() : 0;
  }, [imgSrc]);

  const runtimeStr = formatRuntime(item.runtime);
  const detailPath = getContentDetailPath(item);
  const watchPath = getWatchPath(item);
  const mediaLabel = getDisplayMediaType(item);

  return (
    <div
      data-tv-zone="fero-rec-card"
      className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-colors group ${
        isLight
          ? 'bg-[var(--ultra-surface-primary)] border-black/10 hover:border-black/25 shadow-sm'
          : 'bg-[var(--ultra-surface-primary)] border-white/[0.08] hover:border-white/20'
      }`}
    >
      {/* Media Frame */}
      <button
        type="button"
        onClick={() => onNavigate(detailPath)}
        className={`relative aspect-video w-full overflow-hidden block text-left cursor-pointer ${
          isLight ? 'bg-neutral-200' : 'bg-[#121622]'
        }`}
      >
        {imgSrc && !imgFailed ? (
          <img
            src={imgSrc}
            alt={item.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => {
              const elapsed =
                typeof performance !== 'undefined' ? performance.now() - loadStartRef.current : 0;
              recordBackdropLoadMetric({ url: imgSrc, durationMs: elapsed, success: true });
            }}
            onError={() => {
              const elapsed =
                typeof performance !== 'undefined' ? performance.now() - loadStartRef.current : 0;
              recordBackdropLoadMetric({ url: imgSrc, durationMs: elapsed, success: false });
              setImgFailed(true);
            }}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div
            className={`w-full h-full flex items-center justify-center px-4 text-center text-xs font-medium ${
              isLight
                ? 'bg-gradient-to-br from-neutral-200 to-neutral-300 text-neutral-700'
                : 'bg-gradient-to-br from-[#121622] to-[#080A0F] text-slate-300'
            }`}
          >
            {item.title}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-[11px] font-medium text-white">
          <span className="truncate">{highlightTag}</span>
          <span className="tabular-nums shrink-0 opacity-90">
            {Math.round((confidence || 0.85) * 100)}% match
          </span>
        </div>
      </button>

      <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3">
        <div className="space-y-1.5 min-w-0">
          <div
            className={`flex flex-wrap items-center gap-1.5 text-xs tabular-nums ${
              isLight ? 'text-neutral-600' : 'text-slate-400'
            }`}
          >
            <span>{mediaLabel}</span>
            {item.year && (
              <>
                <span aria-hidden="true">·</span>
                <span>{item.year}</span>
              </>
            )}
            {runtimeStr && (
              <>
                <span aria-hidden="true">·</span>
                <span>{runtimeStr}</span>
              </>
            )}
            {item.rating > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{item.rating.toFixed(1)} TMDB</span>
              </>
            )}
            <CertificationBadge
              certification={item.certification || item.contentRating}
              classification={item.classification}
              type={item.type}
              region={ratingRegion}
              size="xs"
            />
          </div>

          <button
            type="button"
            onClick={() => onNavigate(detailPath)}
            className={`text-left text-sm font-semibold hover:underline block w-full truncate cursor-pointer ${
              isLight ? 'text-neutral-950' : 'text-white'
            }`}
          >
            {item.title}
          </button>

          <p
            className={`text-xs leading-relaxed line-clamp-3 ${
              isLight ? 'text-neutral-700' : 'text-slate-300'
            }`}
          >
            {matchReason}
          </p>
        </div>

        {/* Action Bar */}
        <div
          className={`pt-2.5 border-t flex flex-wrap items-center gap-1.5 ${
            isLight ? 'border-black/8' : 'border-white/[0.06]'
          }`}
        >
          <button
            type="button"
            onClick={() => onNavigate(watchPath)}
            className="min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)]"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>Watch</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate(detailPath)}
            className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              isLight
                ? 'bg-neutral-100 hover:bg-neutral-200 border-black/10 text-neutral-800'
                : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.08] text-slate-200'
            }`}
          >
            <span>Details</span>
            <ExternalLink className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={onToggleList}
            className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              inList
                ? isLight
                  ? 'bg-emerald-50 border-emerald-600/35 text-emerald-700'
                  : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                : isLight
                ? 'bg-neutral-100 hover:bg-neutral-200 border-black/10 text-neutral-700'
                : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.08] text-slate-300'
            }`}
            title={inList ? 'Remove from My List' : 'Save to My List'}
          >
            {inList ? <BookmarkCheck className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
            <span>{inList ? 'Saved' : 'List'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleQueue}
            className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              inQueue
                ? isLight
                  ? 'bg-blue-50 border-blue-600/35 text-blue-700'
                  : 'bg-blue-500/15 border-blue-500/35 text-blue-300'
                : isLight
                ? 'bg-neutral-100 hover:bg-neutral-200 border-black/10 text-neutral-700'
                : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.08] text-slate-300'
            }`}
            title={inQueue ? 'Remove from Watch Queue' : 'Add to Watch Queue'}
          >
            <ListPlus className="w-3.5 h-3.5" />
            <span>{inQueue ? 'Queued' : 'Queue'}</span>
          </button>

          <button
            type="button"
            onClick={onAskSimilar}
            disabled={isStreaming}
            className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors ${
              isLight
                ? 'bg-neutral-100 hover:bg-neutral-200 border-black/10 text-neutral-700'
                : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.08] text-slate-300 hover:text-white'
            }`}
            title="Ask Fero for more like this"
          >
            Similar
          </button>

          <button
            type="button"
            onClick={onNotInterested}
            className={`min-h-[34px] min-w-[34px] ml-auto rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
              isLight
                ? 'bg-neutral-100 hover:bg-rose-50 text-neutral-500 hover:text-rose-600'
                : 'bg-white/[0.04] hover:bg-rose-500/15 text-slate-500 hover:text-rose-300'
            }`}
            title="Not interested"
            aria-label={`Mark ${item.title} not interested`}
          >
            <ThumbsDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const FeroPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'Fero — AI Cinema, TV & Anime Assistant — ULTRA+',
    description:
      'Conversational movie, TV series, and anime discovery grounded in verified TMDB metadata and your active ULTRA+ profile.',
    path: '/fero',
    isPrivate: false
  });

  const { user, activeProfile, isKidsMode, activeAgePolicy } = useAuth();
  const { resolvedMode } = useTheme();
  const isLight = resolvedMode === 'white' || resolvedMode === 'pearl';
  const { resolvedQuality } = useBackdropQuality();

  const {
    tasteProfile,
    myList,
    history,
    continueWatching,
    ratings,
    notInterested,
    isInMyList,
    addToMyList,
    removeFromMyList,
    isInWatchQueue,
    addToWatchQueue,
    removeFromWatchQueue,
    markNotInterested
  } = useUserData();
  const { showToast } = useToast();

  const userId = user?.id || 'guest';
  const profileId = activeProfile?.id || 'guest';

  // Sidebar & UI state
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMode, setActiveMode] = useState<FeroMode | null>(null);
  const [isTasteModalOpen, setIsTasteModalOpen] = useState(false);

  // Conversations & active thread state
  const [conversations, setConversations] = useState<FeroConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<FeroMessage[]>([]);
  const [isRemoteBacked, setIsRemoteBacked] = useState(true);
  const [loadingConversations, setLoadingConversations] = useState(true);

  // Inline sidebar rename / delete states
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Composer & streaming state
  const [composerText, setComposerText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamStatus, setStreamStatus] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [expandedThoughtId, setExpandedThoughtId] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<Set<number>>(new Set());
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef<boolean>(true);
  const handledUrlSeedRef = useRef<string | null>(null);

  // Auto-resize multi-line composer cleanly up to 160px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [composerText]);

  // Build userContext scoped strictly to active profile & age policy
  const buildUserContext = useCallback(
    (seedOverride?: FeroUserContext['contextContent']): FeroUserContext => ({
      profileName: activeProfile?.displayName || activeProfile?.name || user?.name || 'Guest',
      isKids: Boolean(isKidsMode || activeAgePolicy.isKids),
      profileType: activeAgePolicy.profileType,
      maxAgeBand: activeAgePolicy.maxAgeBand,
      ratingRegion: activeAgePolicy.ratingRegion,
      unknownRatingPolicy: activeAgePolicy.unknownRatingPolicy,
      blockedTmdbIds: activeAgePolicy.blockedTmdbIds,
      myListTitles: myList.slice(0, 15).map((m) => m.title),
      watchHistoryTitles: history.slice(0, 15).map((h) => h.title),
      continueWatchingTitles: continueWatching.slice(0, 8).map((c) => c.title),
      ratingsSummary: ratings.slice(0, 12).map((r) => ({
        title: r.title,
        rating: r.rating,
        type: r.type
      })),
      dislikedTitles: Array.from(
        new Set([
          ...ratings.filter((r) => r.rating <= 4).map((r) => r.title),
          ...notInterested.map((n) => n.title)
        ])
      ).slice(0, 15),
      abandonedTitles: continueWatching
        .filter((c) => (c.percentage || 0) > 0 && (c.percentage || 0) < 20)
        .slice(0, 10)
        .map((c) => c.title),
      interestClusterLabels: (tasteProfile.interestClusters || []).slice(0, 5).map((c) => c.label),
      animeAffinityPercent: tasteProfile.formatBreakdown?.animeAffinityScore,
      preferredLanguageNames: (tasteProfile.weightedLanguages || []).slice(0, 4).map((l) => l.label),
      onboardingGenres: (tasteProfile.onboardingPreferences?.genreIds || [])
        .map((gid) => TMDB_GENRE_NAMES[gid])
        .filter(Boolean),
      contextContent: seedOverride || null
    }),
    [
      activeProfile,
      user?.name,
      isKidsMode,
      activeAgePolicy,
      myList,
      history,
      continueWatching,
      ratings,
      notInterested,
      tasteProfile
    ]
  );

  // Load conversations when user or activeProfile changes
  useEffect(() => {
    let cancelled = false;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setStreamStatus(null);
    setDismissedIds(new Set());
    setActiveConversationId(null);
    setMessages([]);
    setLoadingConversations(true);

    listFeroConversations(user?.id, activeProfile?.id).then(({ conversations: list, isRemoteBacked: remote }) => {
      if (cancelled) return;
      setConversations(list);
      setIsRemoteBacked(remote);
      setLoadingConversations(false);
    });

    return () => {
      cancelled = true;
    };
  }, [user?.id, activeProfile?.id]);

  // Reset completely on logout
  useEffect(() => {
    const handleLogout = () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      clearAllFeroLocalCache();
      setConversations([]);
      setActiveConversationId(null);
      setMessages([]);
      setComposerText('');
      setIsStreaming(false);
      setStreamStatus(null);
      setDismissedIds(new Set());
    };
    window.addEventListener('ultra:logout', handleLogout);
    return () => window.removeEventListener('ultra:logout', handleLogout);
  }, []);

  const handleMessageScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 140;
    isNearBottomRef.current = nearBottom;
    setShowScrollBottom(!nearBottom && el.scrollHeight > el.clientHeight + 200);
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    isNearBottomRef.current = true;
    setShowScrollBottom(false);
    messagesEndRef.current?.scrollIntoView({ behavior });
  }, []);

  // Only auto-scroll when the user is near the bottom
  useEffect(() => {
    if (isNearBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
    }
  }, [messages, streamStatus, isStreaming]);

  const startNewChat = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setStreamStatus(null);
    setActiveConversationId(null);
    setMessages([]);
    setActiveMode(null);
    setMobileDrawerOpen(false);
    setShowScrollBottom(false);
    isNearBottomRef.current = true;
    setTimeout(() => textareaRef.current?.focus(), 50);
  }, []);

  const selectConversation = useCallback((conv: FeroConversation) => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setStreamStatus(null);
    setActiveConversationId(conv.id);
    setMessages(conv.messages || []);
    setActiveMode(conv.mode || null);
    setMobileDrawerOpen(false);
    isNearBottomRef.current = true;
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }, 30);
  }, []);

  const stopGenerating = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setStreamStatus(null);
    setMessages((prev) => prev.filter((m) => !m.isStreaming));
  }, []);

  const sendMessage = useCallback(
    async (
      rawText: string,
      options?: {
        modeOverride?: FeroMode | null;
        replaceFromMessageId?: string;
        seedContextContent?: FeroUserContext['contextContent'];
      }
    ) => {
      const cleanPrompt = (rawText || '').trim();
      if (!cleanPrompt || isStreaming) return;

      const modeToUse = options?.modeOverride !== undefined ? options.modeOverride : activeMode;
      const nowIso = new Date().toISOString();

      let targetConvId = activeConversationId;
      let currentConversation = conversations.find((c) => c.id === targetConvId) || null;

      if (!targetConvId || !currentConversation) {
        targetConvId = `fero_conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        currentConversation = {
          id: targetConvId,
          userId,
          profileId,
          title: generateConversationTitle(cleanPrompt),
          isPinned: false,
          mode: modeToUse || null,
          lastMessageAt: nowIso,
          createdAt: nowIso,
          updatedAt: nowIso,
          messages: []
        };
        setActiveConversationId(targetConvId);
      }

      // Compute prior completed turns for multi-turn memory & title deduplication
      let baseMessages = messages;
      if (options?.replaceFromMessageId) {
        const idx = messages.findIndex((m) => m.id === options.replaceFromMessageId);
        if (idx !== -1) {
          baseMessages = messages.slice(0, idx);
        }
      }

      const conversationHistory = baseMessages
        .filter((m) => !m.isStreaming && !m.error && m.text.trim().length > 0)
        .slice(-12)
        .map(serializeHistoryMessage);

      const userMsg: FeroMessage = {
        id: `msg_u_${Date.now()}`,
        sender: 'user',
        text: cleanPrompt,
        timestamp: nowIso,
        discoveryMode: modeToUse || undefined
      };

      const streamingMsgId = `msg_a_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const placeholderAssistantMsg: FeroMessage = {
        id: streamingMsgId,
        sender: 'fero',
        text: '',
        timestamp: nowIso,
        isStreaming: true
      };

      const isReplacing = Boolean(options?.replaceFromMessageId);
      const nextThreadAfterUser = isReplacing
        ? [...baseMessages, placeholderAssistantMsg]
        : [...baseMessages, userMsg, placeholderAssistantMsg];

      isNearBottomRef.current = true;
      setMessages(nextThreadAfterUser);
      setComposerText('');
      setIsStreaming(true);
      setStreamStatus('Analyzing your request...');

      const updatedConvBeforeReply: FeroConversation = {
        ...currentConversation,
        lastMessageAt: nowIso,
        updatedAt: nowIso,
        messages: isReplacing ? baseMessages : [...baseMessages, userMsg]
      };

      setConversations((prev) => [
        updatedConvBeforeReply,
        ...prev.filter((c) => c.id !== updatedConvBeforeReply.id)
      ]);

      await createOrSaveFeroConversation(updatedConvBeforeReply);
      if (!isReplacing) {
        await persistFeroMessage({
          conversationId: targetConvId,
          userId,
          profileId,
          message: userMsg
        });
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      let accumulatedText = '';
      let completedSuccessfully = false;

      try {
        await api.askFeroStream(
          {
            prompt: cleanPrompt,
            mode: modeToUse || undefined,
            tasteProfile,
            userContext: buildUserContext(options?.seedContextContent),
            conversationHistory
          },
          {
            onStatus: (_phase, message) => {
              setStreamStatus(message);
            },
            onDelta: (delta) => {
              accumulatedText += delta;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === streamingMsgId ? { ...m, text: accumulatedText } : m
                )
              );
            },
            onComplete: async (result) => {
              completedSuccessfully = true;
              const finishedIso = new Date().toISOString();
              let safeRecommendations = result.recommendations || [];
              let safeWatchPlan = result.watchPlan || [];

              if (isPolicyRestricted(activeAgePolicy)) {
                const candidateItems = [
                  ...safeRecommendations.map((r) => r.item),
                  ...safeWatchPlan.map((w) => w.content)
                ];
                if (candidateItems.length > 0) {
                  const lookup = await batchResolveClassifications(candidateItems, activeAgePolicy.ratingRegion);
                  const allowedRecsItems = filterCatalogForPolicy(
                    safeRecommendations.map((r) => r.item),
                    activeAgePolicy,
                    lookup
                  );
                  const allowedRecKeys = new Set(
                    allowedRecsItems.map((it) => `${it.type}:${it.tmdbId || it.id}`)
                  );
                  safeRecommendations = safeRecommendations
                    .filter((rec) => allowedRecKeys.has(`${rec.item.type}:${rec.item.tmdbId || rec.item.id}`))
                    .map((rec) => {
                      const enriched = allowedRecsItems.find(
                        (it) => it.type === rec.item.type && (it.tmdbId || it.id) === (rec.item.tmdbId || rec.item.id)
                      );
                      return enriched ? { ...rec, item: enriched } : rec;
                    });

                  const allowedPlanItems = filterCatalogForPolicy(
                    safeWatchPlan.map((w) => w.content),
                    activeAgePolicy,
                    lookup
                  );
                  const allowedPlanKeys = new Set(
                    allowedPlanItems.map((it) => `${it.type}:${it.tmdbId || it.id}`)
                  );
                  safeWatchPlan = safeWatchPlan
                    .filter((step) => allowedPlanKeys.has(`${step.content.type}:${step.content.tmdbId || step.content.id}`))
                    .map((step, idx) => {
                      const enriched = allowedPlanItems.find(
                        (it) =>
                          it.type === step.content.type &&
                          (it.tmdbId || it.id) === (step.content.tmdbId || step.content.id)
                      );
                      return { ...step, order: idx + 1, content: enriched || step.content };
                    });
                }
              }

              const finalMsg: FeroMessage = {
                id: streamingMsgId,
                sender: 'fero',
                text: result.answerText || accumulatedText,
                thought: result.thought,
                recommendations: safeRecommendations,
                watchPlan: safeWatchPlan,
                suggestedPrompts: result.suggestedPrompts,
                timestamp: finishedIso,
                isStreaming: false
              };

              setMessages((prev) =>
                prev.map((m) => (m.id === streamingMsgId ? finalMsg : m))
              );

              setConversations((prev) =>
                prev.map((c) =>
                  c.id === targetConvId
                    ? {
                        ...c,
                        lastMessageAt: finishedIso,
                        updatedAt: finishedIso,
                        messages: [
                          ...(isReplacing ? baseMessages : [...baseMessages, userMsg]),
                          finalMsg
                        ]
                      }
                    : c
                )
              );

              await persistFeroMessage({
                conversationId: targetConvId!,
                userId,
                profileId,
                message: finalMsg
              });
            }
          },
          controller.signal
        );

        if (!completedSuccessfully && !controller.signal.aborted) {
          throw new Error('Response stream ended unexpectedly before completion.');
        }
      } catch (err: any) {
        if (controller.signal.aborted || err?.name === 'AbortError') {
          return;
        }
        const errMsg = err?.message || 'Unable to reach Fero right now. Please try again.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === streamingMsgId
              ? {
                  ...m,
                  text: accumulatedText || '',
                  error: errMsg,
                  failedPrompt: cleanPrompt,
                  isStreaming: false
                }
              : m
          )
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsStreaming(false);
        setStreamStatus(null);
      }
    },
    [
      isStreaming,
      activeMode,
      activeConversationId,
      conversations,
      userId,
      profileId,
      messages,
      tasteProfile,
      buildUserContext,
      activeAgePolicy
    ]
  );

  // Handle inbound query params (/fero?prompt=... or /fero?title=...) once
  useEffect(() => {
    if (loadingConversations || typeof window === 'undefined') return;
    const rawHash = window.location.hash || '';
    const qIdx = rawHash.indexOf('?');
    if (qIdx === -1) return;

    const queryStr = rawHash.slice(qIdx + 1);
    if (handledUrlSeedRef.current === queryStr) return;

    const searchParams = new URLSearchParams(queryStr);
    const seedPrompt = searchParams.get('prompt');
    const seedTitle = searchParams.get('title');
    const seedType = searchParams.get('type') === 'tv' ? 'tv' : 'movie';
    const seedId = Number(searchParams.get('id') || '0');

    if (seedPrompt || seedTitle) {
      handledUrlSeedRef.current = queryStr;
      window.history.replaceState(null, '', '#/fero');
      const finalPrompt =
        seedPrompt ||
        `Recommend movies, series, or anime similar in tone and appeal to "${seedTitle}" (${
          seedType === 'tv' ? 'Series' : 'Movie'
        }) and explain what makes them great companion watches.`;

      void sendMessage(finalPrompt, {
        seedContextContent: seedTitle
          ? { id: seedId || 0, title: seedTitle, type: seedType }
          : null
      });
    }
  }, [loadingConversations, sendMessage]);

  const handleCopyMessage = async (msg: FeroMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedMessageId(msg.id);
      setTimeout(() => setCopiedMessageId(null), 1800);
    } catch {
      showToast('Copy not permitted in this browser context', 'warning');
    }
  };

  const handleRegenerateMessage = (msgId: string) => {
    if (isStreaming) return;
    const msgIdx = messages.findIndex((m) => m.id === msgId);
    if (msgIdx <= 0) return;

    for (let i = msgIdx - 1; i >= 0; i--) {
      if (messages[i].sender === 'user') {
        void sendMessage(messages[i].text, { replaceFromMessageId: msgId });
        return;
      }
    }
  };

  const handleConfirmRename = async (convId: string) => {
    const clean = renameDraft.trim();
    setRenamingId(null);
    if (!clean) return;
    setConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, title: clean } : c))
    );
    await renameFeroConversation(userId, profileId, convId, clean);
  };

  const handleDeleteConversation = async (convId: string) => {
    if (confirmDeleteId !== convId) {
      setConfirmDeleteId(convId);
      return;
    }
    setConfirmDeleteId(null);
    if (activeConversationId === convId) {
      startNewChat();
    }
    setConversations((prev) => prev.filter((c) => c.id !== convId));
    await deleteFeroConversation(userId, profileId, convId);
    showToast('Conversation deleted', 'info');
  };

  const handleTogglePin = async (conv: FeroConversation) => {
    const nextPinned = !conv.isPinned;
    setConversations((prev) =>
      prev.map((c) => (c.id === conv.id ? { ...c, isPinned: nextPinned } : c))
    );
    await togglePinFeroConversation(userId, profileId, conv.id, nextPinned);
  };

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [conversations, searchQuery]);

  const groupedConversations = useMemo(
    () => groupConversationsByDate(filteredConversations),
    [filteredConversations]
  );

  const hasSignals =
    tasteProfile.totalSignalsCount > 0 ||
    history.length > 0 ||
    myList.length > 0 ||
    ratings.length > 0;

  const activeConversationTitle =
    conversations.find((c) => c.id === activeConversationId)?.title || 'Fero';

  const renderSidebarGroup = (label: string, items: FeroConversation[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-0.5">
        <p
          className={`px-2.5 pt-3 pb-1 text-[11px] font-semibold ${
            isLight ? 'text-neutral-500' : 'text-slate-500'
          }`}
        >
          {label}
        </p>
        {items.map((conv) => {
          const isActive = conv.id === activeConversationId;
          const isRenaming = renamingId === conv.id;
          const isConfirmDelete = confirmDeleteId === conv.id;

          return (
            <div
              key={conv.id}
              className={`group relative flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs transition-colors ${
                isActive
                  ? isLight
                    ? 'bg-black/8 text-neutral-950 font-semibold'
                    : 'bg-white/[0.09] text-white font-semibold'
                  : isLight
                  ? 'text-neutral-700 hover:bg-black/5 hover:text-neutral-950'
                  : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              {isRenaming ? (
                <input
                  type="text"
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => void handleConfirmRename(conv.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleConfirmRename(conv.id);
                    if (e.key === 'Escape') setRenamingId(null);
                  }}
                  className={`flex-1 min-w-0 rounded-lg px-2 py-1 text-xs focus:outline-none border ${
                    isLight
                      ? 'bg-white border-black/20 text-neutral-950'
                      : 'bg-black/50 border-white/20 text-white'
                  }`}
                />
              ) : (
                <button
                  type="button"
                  data-tv-active={isActive ? 'true' : undefined}
                  onClick={() => selectConversation(conv)}
                  className="flex-1 flex items-center gap-2 text-left min-w-0 cursor-pointer"
                >
                  <MessageSquare
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isLight ? 'text-neutral-500' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{conv.title}</span>
                </button>
              )}

              {!isRenaming && (
                <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleTogglePin(conv)}
                    className={`p-1 rounded-md cursor-pointer ${
                      isLight
                        ? 'hover:bg-black/10 text-neutral-500 hover:text-neutral-900'
                        : 'hover:bg-white/10 text-slate-400 hover:text-white'
                    }`}
                    title={conv.isPinned ? 'Unpin conversation' : 'Pin conversation'}
                    aria-label={conv.isPinned ? 'Unpin conversation' : 'Pin conversation'}
                  >
                    {conv.isPinned ? (
                      <PinOff className="w-3 h-3 text-amber-500" />
                    ) : (
                      <Pin className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(conv.id);
                      setRenameDraft(conv.title);
                    }}
                    className={`p-1 rounded-md cursor-pointer ${
                      isLight
                        ? 'hover:bg-black/10 text-neutral-500 hover:text-neutral-900'
                        : 'hover:bg-white/10 text-slate-400 hover:text-white'
                    }`}
                    title="Rename conversation"
                    aria-label="Rename conversation"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteConversation(conv.id)}
                    onBlur={() => {
                      if (isConfirmDelete) setConfirmDeleteId(null);
                    }}
                    className={`p-1 rounded-md transition-colors cursor-pointer ${
                      isConfirmDelete
                        ? 'bg-rose-500/20 text-rose-500 font-semibold px-1.5'
                        : isLight
                        ? 'hover:bg-rose-500/10 text-neutral-500 hover:text-rose-600'
                        : 'hover:bg-rose-500/15 text-slate-400 hover:text-rose-400'
                    }`}
                    title={isConfirmDelete ? 'Click again to delete' : 'Delete conversation'}
                    aria-label="Delete conversation"
                  >
                    {isConfirmDelete ? (
                      <span className="text-[10px]">Delete?</span>
                    ) : (
                      <Trash2 className="w-3 h-3" />
                    )}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const sidebarContent = (
    <div
      className={`flex flex-col h-full border-r ${
        isLight
          ? 'bg-[var(--ultra-bg-secondary)] border-black/10 text-neutral-900'
          : 'bg-[var(--ultra-bg-secondary)] border-white/[0.07] text-slate-100'
      }`}
    >
      {/* Sidebar Top Controls */}
      <div
        className={`p-3 space-y-2.5 border-b ${
          isLight ? 'border-black/8' : 'border-white/[0.06]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={startNewChat}
            className="flex-1 min-h-[40px] px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>New Chat</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              setMobileDrawerOpen(false);
            }}
            className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isLight
                ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/10 text-neutral-700'
                : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/10 text-slate-300 hover:text-white'
            }`}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* Conversation Search */}
        <div className="relative">
          <Search
            className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
              isLight ? 'text-neutral-500' : 'text-slate-500'
            }`}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats..."
            className={`w-full min-h-[36px] pl-8 pr-7 rounded-xl border text-xs focus:outline-none ${
              isLight
                ? 'bg-white border-black/10 focus:border-black/30 text-neutral-900 placeholder-neutral-500'
                : 'bg-white/[0.04] border-white/[0.08] focus:border-white/25 text-white placeholder-slate-500'
            }`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className={`absolute right-2 top-1/2 -translate-y-1/2 ${
                isLight ? 'text-neutral-500 hover:text-neutral-900' : 'text-slate-400 hover:text-white'
              }`}
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Grouped Conversation History */}
      <div className="flex-1 overflow-y-auto px-2 pb-4 custom-scrollbar min-h-0">
        {loadingConversations ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className={`h-9 rounded-xl animate-pulse ${
                  isLight ? 'bg-black/[0.05]' : 'bg-white/[0.04]'
                }`}
              />
            ))}
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="px-3 py-8 text-center space-y-1.5">
            <p className={`text-xs font-medium ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
              {searchQuery ? 'No matching chats found' : 'No saved conversations yet'}
            </p>
            <p className={`text-[11px] leading-relaxed ${isLight ? 'text-neutral-500' : 'text-slate-500'}`}>
              {searchQuery
                ? 'Try a different keyword.'
                : 'Start a conversation to save your movie, TV, and anime picks to this profile.'}
            </p>
          </div>
        ) : (
          <>
            {renderSidebarGroup('Pinned', groupedConversations.pinned)}
            {renderSidebarGroup('Today', groupedConversations.today)}
            {renderSidebarGroup('Yesterday', groupedConversations.yesterday)}
            {renderSidebarGroup('Previous 7 Days', groupedConversations.previous7Days)}
            {renderSidebarGroup('Earlier', groupedConversations.earlier)}
          </>
        )}
      </div>

      {/* Sidebar Footer: Active Profile & Taste Map */}
      <div
        className={`p-3 border-t space-y-2 ${
          isLight ? 'border-black/8' : 'border-white/[0.06]'
        }`}
      >
        <button
          type="button"
          onClick={() => setIsTasteModalOpen(true)}
          className={`w-full min-h-[40px] px-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            isLight
              ? 'bg-white hover:bg-neutral-100 border-black/10 text-neutral-900'
              : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-slate-200'
          }`}
        >
          <span className="flex items-center gap-2 truncate min-w-0">
            <SlidersHorizontal className="w-3.5 h-3.5 opacity-70 shrink-0" />
            <span className="truncate">
              {activeProfile?.displayName || activeProfile?.name || 'Guest'} · Taste Map
            </span>
          </span>
          <span className="text-[11px] opacity-70 tabular-nums shrink-0">
            {tasteProfile.totalSignalsCount}
          </span>
        </button>

        {!isRemoteBacked && user && !user.id.startsWith('usr_') && (
          <p className={`text-[10px] px-1 leading-snug ${isLight ? 'text-neutral-500' : 'text-slate-500'}`}>
            Saved locally on this device.
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div
      className="h-[calc(100dvh-5rem)] mt-20 md:h-[calc((100dvh/var(--ultra-zoom,1))-5.25rem)] md:mt-[5.25rem] w-full max-w-full bg-[var(--ultra-bg-primary)] text-[var(--ultra-text-primary)] flex overflow-hidden relative"
    >
      {/* Desktop Collapsible Sidebar */}
      {sidebarOpen && (
        <aside data-tv-group="sidebar" className="hidden lg:block w-[272px] shrink-0 h-full min-h-0">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Slide-Over Drawer */}
      {mobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-tv-modal="true"
          aria-label="Fero conversations"
          className="lg:hidden fixed inset-0 z-50 flex"
        >
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Conversational Canvas */}
      <div
        data-tv-group="sidebar-panel"
        className="flex-1 flex flex-col min-w-0 min-h-0 h-full relative"
      >
        {/* Clean 3-Zone Workspace Bar */}
        <div
          data-tv-zone="fero-topbar"
          className={`shrink-0 h-13 px-3 sm:px-6 border-b backdrop-blur-md flex items-center justify-between gap-4 ${
            isLight
              ? 'border-black/8 bg-[var(--ultra-bg-primary)]/90'
              : 'border-white/[0.07] bg-[var(--ultra-bg-primary)]/90'
          }`}
        >
          {/* Zone 1: Sidebar Toggle + Thread Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className={`hidden lg:flex min-h-[36px] min-w-[36px] rounded-lg border items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  isLight
                    ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/10 text-neutral-700'
                    : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/10 text-slate-300 hover:text-white'
                }`}
                title="Open conversations sidebar"
                aria-label="Open conversations sidebar"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className={`lg:hidden min-h-[36px] min-w-[36px] rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                isLight
                  ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/10 text-neutral-700'
                  : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/10 text-slate-300 hover:text-white'
              }`}
              title="Open conversations"
              aria-label="Open conversations"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>

            <h1 className="text-sm font-semibold truncate whitespace-nowrap">
              {activeConversationTitle}
            </h1>
          </div>

          {/* Zone 2: Quiet Context Readout */}
          <div
            className={`hidden md:flex items-center gap-2 text-xs tabular-nums whitespace-nowrap shrink-0 ${
              isLight ? 'text-neutral-600' : 'text-slate-400'
            }`}
          >
            {(isKidsMode || isPolicyRestricted(activeAgePolicy)) && (
              <>
                <span className="inline-flex items-center gap-1 font-medium text-amber-500">
                  <Shield className="w-3.5 h-3.5" />
                  <span>
                    {isKidsMode
                      ? `Kids Safe · ${activeAgePolicy.maxAgeBand}`
                      : `${activeAgePolicy.maxAgeBand} (${activeAgePolicy.ratingRegion})`}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>
              {hasSignals
                ? `${tasteProfile.totalSignalsCount} taste signals`
                : 'Explore mode'}
            </span>
          </div>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={startNewChat}
              className={`min-h-[36px] px-3 rounded-lg border font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                isLight
                  ? 'bg-neutral-900 hover:bg-neutral-800 border-neutral-900 text-white'
                  : 'bg-white/[0.07] hover:bg-white/[0.12] border-white/12 text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>
          </div>
        </div>

        {/* Scrollable Message Stream */}
        <div
          ref={scrollContainerRef}
          onScroll={handleMessageScroll}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 sm:px-6 py-5 sm:py-7 custom-scrollbar relative"
        >
          {messages.length === 0 ? (
            /* Clean Empty Conversation Welcome Stage */
            <div className="max-w-3xl mx-auto min-h-full flex flex-col justify-center py-4 sm:py-6 space-y-7">
              <div className="space-y-2.5 text-center sm:text-left">
                <p
                  className={`text-xs font-medium inline-flex items-center gap-2 ${
                    isLight ? 'text-neutral-600' : 'text-slate-400'
                  }`}
                >
                  <Bot className="w-4 h-4 text-[var(--ultra-accent)]" />
                  <span>ULTRA+ Movie, Series & Anime Assistant</span>
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                  What are you in the mood to watch
                  {activeProfile?.displayName || activeProfile?.name
                    ? `, ${activeProfile?.displayName || activeProfile?.name}`
                    : ''}
                  ?
                </h2>
                <p
                  className={`text-sm max-w-2xl leading-relaxed ${
                    isLight ? 'text-neutral-600' : 'text-slate-400'
                  }`}
                >
                  {hasSignals
                    ? `Grounded in your active profile (${tasteProfile.totalSignalsCount} signals across ratings, history, and My List). Every recommendation is verified directly against TMDB.`
                    : 'This profile does not have watch history or ratings logged yet. Tell me genres, moods, anime, series, or movies you enjoy—every pick is verified against TMDB.'}
                </p>
              </div>

              {/* 4 Starter Discovery Cards */}
              <div data-tv-group="grid" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STARTER_CARDS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    data-tv-grid-item="true"
                    onClick={() => {
                      setActiveMode(card.mode);
                      void sendMessage(card.prompt, { modeOverride: card.mode });
                    }}
                    className={`p-4 rounded-2xl border text-left transition-colors flex items-start gap-3.5 cursor-pointer group ${
                      isLight
                        ? 'bg-[var(--ultra-surface-primary)] hover:bg-[var(--ultra-surface-secondary)] border-black/10 hover:border-black/20'
                        : 'bg-[var(--ultra-surface-primary)] hover:bg-[var(--ultra-surface-secondary)] border-white/[0.08] hover:border-white/20'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isLight
                          ? 'bg-neutral-100 text-neutral-700 group-hover:text-neutral-950'
                          : 'bg-white/[0.05] text-slate-300 group-hover:text-white'
                      }`}
                    >
                      {card.icon}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold">{card.label}</p>
                      <p
                        className={`text-xs leading-relaxed ${
                          isLight ? 'text-neutral-600' : 'text-slate-400'
                        }`}
                      >
                        {card.desc}
                      </p>
                    </div>
                  </button>
                ))}
              </div>

              {/* Example Starter Prompts */}
              <div data-tv-zone="fero-examples" className="space-y-2">
                <p className={`text-xs font-medium ${isLight ? 'text-neutral-500' : 'text-slate-500'}`}>
                  Try asking Fero
                </p>
                <div className="flex flex-wrap gap-2">
                  {EXAMPLE_STARTER_PROMPTS.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => void sendMessage(example)}
                      className={`px-3.5 py-2 rounded-xl border text-xs transition-colors cursor-pointer text-left ${
                        isLight
                          ? 'bg-neutral-100 hover:bg-neutral-200 border-black/8 text-neutral-800'
                          : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-slate-300 hover:text-white'
                      }`}
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* Active Conversation Thread */
            <div className="max-w-3xl mx-auto space-y-7 pb-4 min-w-0">
              {messages.map((msg, msgIdx) => {
                const isFero = msg.sender === 'fero';
                const isLatestFero = isFero && msgIdx === messages.length - 1;
                const rawRecs = (msg.recommendations || []).filter(
                  (rec) => !dismissedIds.has(rec.item.id)
                );
                const allowedRecKeys = isPolicyRestricted(activeAgePolicy)
                  ? new Set(
                      filterCatalogForPolicy(
                        rawRecs.map((r) => r.item),
                        activeAgePolicy
                      ).map((it) => `${it.type}:${it.tmdbId || it.id}`)
                    )
                  : null;
                const visibleRecs = allowedRecKeys
                  ? rawRecs.filter((rec) =>
                      allowedRecKeys.has(`${rec.item.type}:${rec.item.tmdbId || rec.item.id}`)
                    )
                  : rawRecs;

                const rawWatchPlan = msg.watchPlan || [];
                const allowedPlanKeys = isPolicyRestricted(activeAgePolicy)
                  ? new Set(
                      filterCatalogForPolicy(
                        rawWatchPlan.map((w) => w.content),
                        activeAgePolicy
                      ).map((it) => `${it.type}:${it.tmdbId || it.id}`)
                    )
                  : null;
                const visibleWatchPlan = allowedPlanKeys
                  ? rawWatchPlan.filter((step) =>
                      allowedPlanKeys.has(`${step.content.type}:${step.content.tmdbId || step.content.id}`)
                    )
                  : rawWatchPlan;

                return (
                  <div key={msg.id} className="space-y-4 min-w-0">
                    {isFero ? (
                      /* Assistant Turn */
                      <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                            isLight
                              ? 'bg-neutral-100 border-black/10 text-neutral-800'
                              : 'bg-[var(--ultra-surface-secondary)] border-white/10 text-[var(--ultra-accent)]'
                          }`}
                        >
                          <Bot className="w-4 h-4" />
                        </div>

                        <div className="flex-1 min-w-0 space-y-4">
                          {/* Error State */}
                          {msg.error ? (
                            <div
                              data-tv-zone="fero-msg-retry"
                              className={`p-4 rounded-2xl border space-y-3 ${
                                isLight
                                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                                  : 'bg-rose-500/10 border-rose-500/30 text-rose-100'
                              }`}
                            >
                              <div className="flex items-start gap-2.5 text-xs">
                                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                                <div className="space-y-1 min-w-0">
                                  <p className="font-semibold">Unable to complete response</p>
                                  <p className="opacity-85 break-words">{msg.error}</p>
                                </div>
                              </div>
                              {msg.failedPrompt && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void sendMessage(msg.failedPrompt!, {
                                      replaceFromMessageId: msg.id
                                    })
                                  }
                                  className={`px-3.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                                    isLight
                                      ? 'bg-white hover:bg-rose-100 border-rose-300 text-rose-800'
                                      : 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/30 text-white'
                                  }`}
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Retry</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-3 min-w-0">
                              {/* Thinking / Verifying Status Banner before or during prose */}
                              {msg.isStreaming && !msg.text && (
                                <div
                                  className={`inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
                                    isLight
                                      ? 'bg-neutral-100 border-black/8 text-neutral-700'
                                      : 'bg-[var(--ultra-surface-primary)] border-white/[0.08] text-slate-300'
                                  }`}
                                >
                                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-[var(--ultra-accent)]" />
                                  <span>{streamStatus || 'Thinking...'}</span>
                                </div>
                              )}

                              {/* Formatted Markdown Prose */}
                              {(msg.text || msg.isStreaming) && msg.text && (
                                <FeroMarkdown
                                  content={msg.text}
                                  isLight={isLight}
                                  isStreaming={Boolean(msg.isStreaming)}
                                />
                              )}

                              {msg.isStreaming && msg.text && streamStatus && (
                                <p
                                  className={`inline-flex items-center gap-2 text-xs ${
                                    isLight ? 'text-neutral-500' : 'text-slate-400'
                                  }`}
                                >
                                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                                  <span>{streamStatus}</span>
                                </p>
                              )}

                              {/* Collapsible Reasoning Summary */}
                              {!msg.isStreaming && msg.thought && (
                                <div data-tv-zone="fero-msg-thought">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedThoughtId(
                                        expandedThoughtId === msg.id ? null : msg.id
                                      )
                                    }
                                    className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                      isLight
                                        ? 'text-neutral-500 hover:text-neutral-900'
                                        : 'text-slate-400 hover:text-slate-200'
                                    }`}
                                  >
                                    {expandedThoughtId === msg.id ? (
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    )}
                                    <span>
                                      {expandedThoughtId === msg.id
                                        ? 'Hide reasoning notes'
                                        : 'View reasoning notes'}
                                    </span>
                                  </button>
                                  {expandedThoughtId === msg.id && (
                                    <div
                                      className={`mt-2 p-3.5 rounded-xl border text-xs leading-relaxed whitespace-pre-line ${
                                        isLight
                                          ? 'bg-neutral-50 border-black/10 text-neutral-700'
                                          : 'bg-[var(--ultra-surface-primary)] border-white/[0.07] text-slate-300'
                                      }`}
                                    >
                                      {msg.thought}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Verified Recommendations Grid */}
                          {visibleRecs.length > 0 && (
                            <div className="space-y-3 pt-1">
                              <p
                                className={`text-xs font-semibold tabular-nums ${
                                  isLight ? 'text-neutral-600' : 'text-slate-400'
                                }`}
                              >
                                Verified Recommendations ({visibleRecs.length})
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                {visibleRecs.map((rec) => {
                                  const item = rec.item;
                                  return (
                                    <FeroRecommendationCard
                                      key={`${item.type}_${item.id}`}
                                      item={item}
                                      matchReason={rec.matchReason}
                                      confidence={rec.confidence}
                                      highlightTag={rec.highlightTag}
                                      resolvedQuality={resolvedQuality}
                                      isLight={isLight}
                                      ratingRegion={activeAgePolicy.ratingRegion}
                                      inList={isInMyList(item.id, item.type)}
                                      inQueue={isInWatchQueue(item.id, item.type)}
                                      isStreaming={isStreaming}
                                      onNavigate={onNavigate}
                                      onToggleList={() =>
                                        isInMyList(item.id, item.type)
                                          ? removeFromMyList(item.id, item.type)
                                          : addToMyList(item)
                                      }
                                      onToggleQueue={() =>
                                        isInWatchQueue(item.id, item.type)
                                          ? removeFromWatchQueue(item.id, item.type)
                                          : addToWatchQueue(item)
                                      }
                                      onAskSimilar={() =>
                                        void sendMessage(
                                          `Recommend more titles like "${item.title}" and explain what connects them.`
                                        )
                                      }
                                      onNotInterested={() => {
                                        void markNotInterested(item);
                                        setDismissedIds((prev) => new Set(prev).add(item.id));
                                        showToast(`Dismissed "${item.title}"`, 'info');
                                      }}
                                    />
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Structured Watch Plan */}
                          {!msg.isStreaming && visibleWatchPlan.length > 0 && (
                            <div
                              data-tv-zone="fero-watch-plan"
                              className={`p-4 rounded-2xl border space-y-3 ${
                                isLight
                                  ? 'bg-[var(--ultra-surface-primary)] border-black/10'
                                  : 'bg-[var(--ultra-surface-primary)] border-white/[0.08]'
                              }`}
                            >
                              <p className="text-xs font-semibold">Suggested Viewing Order</p>
                              <div className="space-y-2.5">
                                {visibleWatchPlan.map((step, idx) => (
                                  <div
                                    key={idx}
                                    className={`flex items-start justify-between gap-3 p-3 rounded-xl border ${
                                      isLight
                                        ? 'bg-neutral-50 border-black/6'
                                        : 'bg-white/[0.02] border-white/[0.05]'
                                    }`}
                                  >
                                    <div className="min-w-0 space-y-0.5">
                                      <p className="text-xs font-semibold tabular-nums">
                                        {idx + 1}. {step.content.title}
                                        {step.content.year ? ` (${step.content.year})` : ''}
                                      </p>
                                      <p
                                        className={`text-xs ${
                                          isLight ? 'text-neutral-500' : 'text-slate-400'
                                        }`}
                                      >
                                        {step.phaseTitle}
                                      </p>
                                      <p
                                        className={`text-xs leading-relaxed ${
                                          isLight ? 'text-neutral-700' : 'text-slate-300'
                                        }`}
                                      >
                                        {step.rationale}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => onNavigate(getWatchPath(step.content))}
                                      className="shrink-0 min-h-[32px] px-3 rounded-lg bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] hover:opacity-90 text-xs font-semibold cursor-pointer whitespace-nowrap"
                                    >
                                      Watch
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Assistant Action Bar (Copy & Regenerate) */}
                          {!msg.isStreaming && !msg.error && msg.text && (
                            <div
                              data-tv-zone="fero-msg-actions"
                              className={`flex items-center gap-4 text-xs ${
                                isLight ? 'text-neutral-500' : 'text-slate-400'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => void handleCopyMessage(msg)}
                                className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                  isLight ? 'hover:text-neutral-950' : 'hover:text-white'
                                }`}
                              >
                                {copiedMessageId === msg.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                                    <span className="text-emerald-500">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>

                              {isLatestFero && (
                                <button
                                  type="button"
                                  onClick={() => handleRegenerateMessage(msg.id)}
                                  disabled={isStreaming}
                                  className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 ${
                                    isLight ? 'hover:text-neutral-950' : 'hover:text-white'
                                  }`}
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Regenerate</span>
                                </button>
                              )}
                            </div>
                          )}

                          {/* Follow-up Suggestion Chips on Latest Message */}
                          {isLatestFero && !msg.isStreaming && !msg.error && (
                            <div data-tv-zone="fero-suggestions" className="flex flex-wrap gap-2 pt-1">
                              {(msg.suggestedPrompts && msg.suggestedPrompts.length > 0
                                ? msg.suggestedPrompts
                                : ['Tell me more about #1', 'Find similar but darker']
                              ).map((sug) => (
                                <button
                                  key={sug}
                                  type="button"
                                  onClick={() => void sendMessage(sug)}
                                  disabled={isStreaming}
                                  className={`px-3 py-1.5 rounded-xl border text-xs transition-colors cursor-pointer disabled:opacity-40 text-left ${
                                    isLight
                                      ? 'bg-neutral-100 hover:bg-neutral-200 border-black/10 text-neutral-800'
                                      : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.08] text-slate-300 hover:text-white'
                                  }`}
                                >
                                  {sug}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      /* User Turn */
                      <div className="flex justify-end">
                        <div
                          className={`max-w-[88%] sm:max-w-[76%] px-4 py-3 rounded-2xl border text-[14.5px] sm:text-[15px] leading-relaxed whitespace-pre-wrap break-words ${
                            isLight
                              ? 'bg-[var(--ultra-surface-secondary)] border-black/10 text-neutral-950'
                              : 'bg-[var(--ultra-surface-secondary)] border-white/10 text-white'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Floating Scroll-to-Latest Button */}
        {showScrollBottom && (
          <div className="pointer-events-none absolute bottom-32 inset-x-0 flex justify-center z-20">
            <button
              type="button"
              onClick={() => scrollToBottom('smooth')}
              className={`pointer-events-auto min-h-[34px] px-3 rounded-full border shadow-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-transform hover:scale-105 ${
                isLight
                  ? 'bg-white border-black/15 text-neutral-900'
                  : 'bg-[var(--ultra-surface-elevated)] border-white/15 text-white'
              }`}
              aria-label="Scroll to latest message"
            >
              <ArrowDown className="w-3.5 h-3.5" />
              <span>Latest</span>
            </button>
          </div>
        )}

        {/* Bottom Docked Auto-Expanding Multi-Line Composer */}
        <div
          className={`shrink-0 px-3 sm:px-6 pb-3 sm:pb-4 pt-2 border-t ${
            isLight
              ? 'border-black/6 bg-[var(--ultra-bg-primary)]'
              : 'border-white/[0.05] bg-[var(--ultra-bg-primary)]'
          }`}
        >
          <div className="max-w-3xl mx-auto space-y-2">
            {/* Active Mode Filter Strip */}
            <div data-tv-zone="fero-modes" className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {MODE_FILTER_CHIPS.map((m) => {
                const isSelected = activeMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setActiveMode(isSelected ? null : m.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] border-[var(--ultra-accent)]'
                        : isLight
                        ? 'bg-neutral-100 hover:bg-neutral-200 text-neutral-700 border-black/8'
                        : 'bg-white/[0.03] hover:bg-white/[0.07] text-slate-400 hover:text-white border-white/[0.08]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div
              data-tv-zone="fero-composer"
              className={`rounded-2xl border p-2 sm:p-2.5 flex items-end gap-2 shadow-lg transition-colors ${
                isLight
                  ? 'bg-[var(--ultra-surface-primary)] border-black/15 focus-within:border-black/40'
                  : 'bg-[var(--ultra-surface-primary)] border-white/15 focus-within:border-white/35'
              }`}
            >
              <textarea
                ref={textareaRef}
                rows={1}
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (!isStreaming && composerText.trim()) {
                      void sendMessage(composerText);
                    }
                  }
                }}
                placeholder="Ask Fero about movies, TV series, or anime..."
                className={`flex-1 min-w-0 bg-transparent px-2.5 py-2 text-sm resize-none focus:outline-none max-h-[160px] leading-relaxed ${
                  isLight
                    ? 'text-neutral-950 placeholder-neutral-500'
                    : 'text-white placeholder-slate-500'
                }`}
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={stopGenerating}
                  className={`min-h-[40px] px-3.5 rounded-xl font-semibold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap ${
                    isLight ? 'bg-neutral-900 text-white' : 'bg-white text-black'
                  }`}
                  aria-label="Stop generating"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void sendMessage(composerText)}
                  disabled={!composerText.trim()}
                  className="min-h-[40px] min-w-[40px] px-3.5 rounded-xl font-semibold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 transition-opacity cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] hover:opacity-90"
                  aria-label="Send message"
                >
                  <ArrowUp className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              )}
            </div>

            <div
              className={`hidden sm:flex items-center justify-between text-[11px] px-1 ${
                isLight ? 'text-neutral-500' : 'text-slate-500'
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <Zap className="w-3 h-3" />
                <span>Verified against live TMDB metadata for movies, TV, and anime</span>
              </span>
              <span>Enter to send · Shift+Enter for new line</span>
            </div>
          </div>
        </div>
      </div>

      {/* Dynamic Taste Map Modal */}
      <TasteProfileModal isOpen={isTasteModalOpen} onClose={() => setIsTasteModalOpen(false)} />
    </div>
  );
};
