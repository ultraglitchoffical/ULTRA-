// ULTRA+ Fero 2.0 — Conversational AI Cinema Studio
// ChatGPT-inspired workspace in ULTRA+ identity: collapsible history sidebar, real SSE streaming,
// multi-turn memory, Supabase profile-scoped persistence, and strictly TMDB-verified inline cards.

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
  ExternalLink
} from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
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
  resolveTmdbImageUrl,
  getContentDetailPath,
  getWatchPath
} from '../utils/mediaUrl';
import {
  batchResolveClassifications,
  filterCatalogForPolicy,
  isPolicyRestricted
} from '../services/classification/contentPolicyEnforcer';
import { CertificationBadge } from '../components/ui/CertificationBadge';

type SynapticAccent = 'blue' | 'amber' | 'violet' | 'emerald';

const ACCENT_THEMES: Record<
  SynapticAccent,
  { name: string; dot: string; ring: string; button: string; subtleText: string }
> = {
  blue: {
    name: 'Cobalt',
    dot: '#3B82F6',
    ring: 'focus-within:border-blue-500/60',
    button: 'bg-blue-600 hover:bg-blue-500 text-white',
    subtleText: 'text-blue-400'
  },
  amber: {
    name: 'Amber',
    dot: '#F59E0B',
    ring: 'focus-within:border-amber-500/60',
    button: 'bg-amber-500 hover:bg-amber-400 text-black',
    subtleText: 'text-amber-400'
  },
  violet: {
    name: 'Violet',
    dot: '#8B5CF6',
    ring: 'focus-within:border-violet-500/60',
    button: 'bg-violet-600 hover:bg-violet-500 text-white',
    subtleText: 'text-violet-400'
  },
  emerald: {
    name: 'Emerald',
    dot: '#10B981',
    ring: 'focus-within:border-emerald-500/60',
    button: 'bg-emerald-500 hover:bg-emerald-400 text-black',
    subtleText: 'text-emerald-400'
  }
};

const MODE_OPTIONS: { id: FeroMode; label: string; icon: React.ReactNode; prompt: string; desc: string }[] = [
  {
    id: 'tonight',
    label: "Tonight's Picks",
    icon: <Clock className="w-4 h-4" />,
    prompt: 'What should I watch tonight? Give me curated movie and series options with quick reasoning.',
    desc: 'Tailored film and series options for this evening'
  },
  {
    id: 'hidden_gems',
    label: 'Hidden Gems',
    icon: <Compass className="w-4 h-4" />,
    prompt: 'Recommend underrated, lesser-known hidden gem movies with strong writing and high craft.',
    desc: 'Acclaimed cinema that flew under the mainstream radar'
  },
  {
    id: 'weekend',
    label: 'Weekend Watch Plan',
    icon: <Tv className="w-4 h-4" />,
    prompt: 'Build a structured weekend marathon or double-feature watch plan with viewing order.',
    desc: 'Sequential double features and multi-title marathons'
  },
  {
    id: 'different',
    label: 'Step Outside Comfort Zone',
    icon: <RefreshCw className="w-4 h-4" />,
    prompt: 'Surprise me with critically respected films outside my usual genres.',
    desc: 'Fresh perspectives across international and prestige cinema'
  }
];

function formatRuntime(minutes?: number): string | null {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export const FeroPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'Fero 2.0 — AI Cinema Assistant — ULTRA+',
    description:
      'Conversational cinema intelligence grounded in verified TMDB metadata and your active ULTRA+ profile.',
    path: '/fero',
    isPrivate: false
  });

  const { user, activeProfile, isKidsMode, activeAgePolicy } = useAuth();
  const {
    tasteProfile,
    myList,
    history,
    continueWatching,
    ratings,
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
  const [selectedAccent, setSelectedAccent] = useState<SynapticAccent>('blue');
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

  const abortControllerRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const handledUrlSeedRef = useRef<string | null>(null);
  const activeAccent = ACCENT_THEMES[selectedAccent];

  // Auto-resize multi-line composer
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [composerText]);

  // Build real userContext scoped strictly to active profile & age policy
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
      contextContent: seedOverride || null
    }),
    [activeProfile, user?.name, isKidsMode, activeAgePolicy, myList, history, continueWatching, ratings]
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

  // Scroll to bottom smoothly when new content arrives
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamStatus]);

  const startNewChat = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setStreamStatus(null);
    setActiveConversationId(null);
    setMessages([]);
    setActiveMode(null);
    setMobileDrawerOpen(false);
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
  }, []);

  const stopGenerating = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setStreamStatus(null);
    // Remove incomplete streaming message rather than saving partial/corrupted output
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

      // Determine conversation record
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

      // Compute prior completed turns for multi-turn memory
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
        .map((m) => ({
          role: m.sender === 'user' ? ('user' as const) : ('assistant' as const),
          content: m.text
        }));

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

      setMessages(nextThreadAfterUser);
      setComposerText('');
      setIsStreaming(true);
      setStreamStatus('Reasoning over your request...');

      // Ensure conversation exists in state & persistence, and save the completed user message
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
        `Recommend movies and shows similar in tone and appeal to "${seedTitle}" (${seedType === 'tv' ? 'TV Series' : 'Movie'}) and explain what makes them great companion watches.`;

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

    // Walk backward to find the user prompt that triggered this assistant message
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

  const renderSidebarGroup = (label: string, items: FeroConversation[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        <p className="px-2.5 pt-3 pb-1 text-[11px] font-semibold text-slate-500">
          {label}
        </p>
        {items.map((conv) => {
          const isActive = conv.id === activeConversationId;
          const isRenaming = renamingId === conv.id;
          const isConfirmDelete = confirmDeleteId === conv.id;

          return (
            <div
              key={conv.id}
              className={`group relative flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs transition-colors ${
                isActive
                  ? 'bg-white/[0.09] text-white font-semibold'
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
                  className="flex-1 bg-black/50 border border-white/20 rounded-lg px-2 py-1 text-xs text-white focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => selectConversation(conv)}
                  className="flex-1 flex items-center gap-2 text-left min-w-0 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{conv.title}</span>
                </button>
              )}

              {!isRenaming && (
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleTogglePin(conv)}
                    className="p-1 rounded-md hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                    title={conv.isPinned ? 'Unpin conversation' : 'Pin conversation'}
                    aria-label={conv.isPinned ? 'Unpin conversation' : 'Pin conversation'}
                  >
                    {conv.isPinned ? <PinOff className="w-3 h-3 text-amber-400" /> : <Pin className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(conv.id);
                      setRenameDraft(conv.title);
                    }}
                    className="p-1 rounded-md hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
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
                        ? 'bg-rose-500/25 text-rose-300 font-semibold px-1.5'
                        : 'hover:bg-rose-500/15 text-slate-400 hover:text-rose-400'
                    }`}
                    title={isConfirmDelete ? 'Click again to delete' : 'Delete conversation'}
                    aria-label="Delete conversation"
                  >
                    {isConfirmDelete ? <span className="text-[10px]">Delete?</span> : <Trash2 className="w-3 h-3" />}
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
    <div className="flex flex-col h-full bg-[#090B10] border-r border-white/[0.07]">
      {/* Sidebar Top Controls */}
      <div className="p-3 space-y-2.5 border-b border-white/[0.06]">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={startNewChat}
            className="flex-1 min-h-[40px] px-3 rounded-xl bg-white text-black hover:bg-slate-200 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Chat</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              setMobileDrawerOpen(false);
            }}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* Conversation Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            className="w-full min-h-[36px] pl-8 pr-7 rounded-xl bg-white/[0.04] border border-white/[0.08] focus:border-white/25 text-xs text-white placeholder-slate-500 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Grouped Conversation History */}
      <div className="flex-1 overflow-y-auto px-2 pb-4 custom-scrollbar">
        {loadingConversations ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-9 rounded-xl bg-white/[0.04] animate-pulse" />
            ))}
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="px-3 py-8 text-center space-y-1.5">
            <p className="text-xs font-medium text-slate-400">
              {searchQuery ? 'No matching chats found' : 'No saved conversations yet'}
            </p>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {searchQuery
                ? 'Try a different keyword.'
                : 'Start a chat to save recommendations and cinema discussions to this profile.'}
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
      <div className="p-3 border-t border-white/[0.06] space-y-2">
        <button
          type="button"
          onClick={() => setIsTasteModalOpen(true)}
          className="w-full min-h-[40px] px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-slate-200 flex items-center justify-between transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate">
              {activeProfile?.displayName || activeProfile?.name || 'Guest'} · Taste Map
            </span>
          </span>
          <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
            {tasteProfile.totalSignalsCount}
          </span>
        </button>

        {!isRemoteBacked && user && !user.id.startsWith('usr_') && (
          <p className="text-[10px] text-slate-500 px-1 leading-snug">
            Session history cached locally until database migration is applied.
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="h-[calc(100vh-4rem)] mt-16 w-full bg-[#06070A] text-slate-100 flex overflow-hidden relative">
      {/* Desktop Collapsible Sidebar */}
      {sidebarOpen && (
        <aside className="hidden lg:block w-[272px] shrink-0 h-full">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Slide-Over Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Conversational Canvas */}
      <div className="flex-1 flex flex-col min-w-0 h-full relative">
        {/* Clean Workspace Top Bar */}
        <div className="shrink-0 h-14 px-3 sm:px-6 border-b border-white/[0.07] bg-[#06070A]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="hidden lg:flex min-h-[36px] min-w-[36px] rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-slate-300 hover:text-white items-center justify-center transition-colors cursor-pointer"
                title="Open conversations sidebar"
                aria-label="Open conversations sidebar"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden min-h-[36px] min-w-[36px] rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              title="Open conversations"
              aria-label="Open conversations"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
                <Sparkles className={`w-3.5 h-3.5 ${activeAccent.subtleText}`} />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm font-semibold text-white truncate">
                  {conversations.find((c) => c.id === activeConversationId)?.title || 'Fero 2.0'}
                </h1>
              </div>
            </div>
          </div>

          {/* Right Workspace Actions */}
          <div className="flex items-center gap-3 shrink-0">
            {(isKidsMode || isPolicyRestricted(activeAgePolicy)) && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
                <Shield className="w-3.5 h-3.5" />
                <span>
                  {isKidsMode
                    ? `Kids Safe · ${activeAgePolicy.maxAgeBand}`
                    : `Filtered · ULTRA+ ${activeAgePolicy.maxAgeBand} (${activeAgePolicy.ratingRegion})`}
                </span>
              </span>
            )}

            <span className="hidden md:inline text-xs text-slate-400 tabular-nums">
              {hasSignals
                ? `${tasteProfile.totalSignalsCount} taste signals`
                : 'Explore Mode · No history yet'}
            </span>

            {/* Subtle Accent Color Dots */}
            <div className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/[0.03] border border-white/[0.07]">
              {(Object.keys(ACCENT_THEMES) as SynapticAccent[]).map((accKey) => (
                <button
                  key={accKey}
                  type="button"
                  onClick={() => setSelectedAccent(accKey)}
                  style={{ backgroundColor: ACCENT_THEMES[accKey].dot }}
                  className={`w-3.5 h-3.5 rounded-full transition-transform cursor-pointer ${
                    selectedAccent === accKey
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#06070A] scale-110'
                      : 'opacity-50 hover:opacity-100'
                  }`}
                  title={`${ACCENT_THEMES[accKey].name} accent`}
                  aria-label={`Select ${ACCENT_THEMES[accKey].name} accent`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={startNewChat}
              className="lg:hidden min-h-[36px] px-3 rounded-lg bg-white text-black font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </div>
        </div>

        {/* Scrollable Message Stream */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-6 custom-scrollbar">
          {messages.length === 0 ? (
            /* Clean Empty Conversation Welcome Stage */
            <div className="max-w-3xl mx-auto min-h-full flex flex-col justify-center py-6 space-y-8">
              <div className="space-y-3 text-center sm:text-left">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400">
                  <Bot className={`w-4 h-4 ${activeAccent.subtleText}`} />
                  <span>ULTRA+ Cinema Intelligence</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
                  What are you in the mood to watch{activeProfile?.displayName || activeProfile?.name ? `, ${activeProfile?.displayName || activeProfile?.name}` : ''}?
                </h2>
                <p className="text-sm text-slate-400 max-w-2xl leading-relaxed">
                  {hasSignals
                    ? `Grounded in your real ULTRA+ profile (${tasteProfile.totalSignalsCount} signals across ratings, history, and My List). Every recommendation is verified directly against TMDB.`
                    : 'This profile does not have watch history or ratings logged yet. Tell me genres, directors, moods, or titles you enjoy—every pick is verified directly against TMDB.'}
                </p>
              </div>

              {/* 4 Starter Discovery Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {MODE_OPTIONS.map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      setActiveMode(mode.id);
                      void sendMessage(mode.prompt, { modeOverride: mode.id });
                    }}
                    className="p-4 rounded-2xl bg-[#0D1017] hover:bg-[#131722] border border-white/[0.08] hover:border-white/20 text-left transition-colors flex items-start gap-3.5 cursor-pointer group"
                  >
                    <div className="w-9 h-9 rounded-xl bg-white/[0.05] text-slate-300 group-hover:text-white flex items-center justify-center shrink-0">
                      {mode.icon}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-white">{mode.label}</p>
                      <p className="text-xs text-slate-400 leading-relaxed">{mode.desc}</p>
                    </div>
                  </button>
                ))}
              </div>

              {/* Example Starter Prompts */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500">Try asking Fero</p>
                <div className="flex flex-wrap gap-2">
                  {[
                    'Underrated 90s sci-fi movie with sharp writing',
                    'Dark slow-burn mystery series under 2 seasons',
                    'What do you know about my taste so far?',
                    'Plan a mind-bending double feature for tonight'
                  ].map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => void sendMessage(example)}
                      className="px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-slate-300 hover:text-white transition-colors cursor-pointer text-left"
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* Active Conversation Thread */
            <div className="max-w-3xl mx-auto space-y-8 pb-6">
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
                  <div key={msg.id} className="space-y-4">
                    {isFero ? (
                      /* Assistant Message */
                      <div className="flex items-start gap-3.5 sm:gap-4">
                        <div className="w-8 h-8 rounded-full bg-[#111521] border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                          <Bot className={`w-4 h-4 ${activeAccent.subtleText}`} />
                        </div>

                        <div className="flex-1 min-w-0 space-y-4">
                          {/* Error State */}
                          {msg.error ? (
                            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 space-y-3">
                              <div className="flex items-start gap-2.5 text-xs text-rose-200">
                                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                                <div className="space-y-1">
                                  <p className="font-semibold">Unable to complete response</p>
                                  <p className="text-rose-200/80">{msg.error}</p>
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
                                  className="px-3.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Retry</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {/* Prose Response + Live Streaming Cursor */}
                              <div className="text-[15px] leading-relaxed text-slate-100 whitespace-pre-line">
                                {msg.text}
                                {msg.isStreaming && (
                                  <span className="inline-block w-2 h-4 ml-1 bg-white/80 align-middle animate-pulse" />
                                )}
                              </div>

                              {msg.isStreaming && streamStatus && (
                                <p className="text-xs text-slate-400">{streamStatus}</p>
                              )}

                              {/* Collapsible Reasoning Summary */}
                              {!msg.isStreaming && msg.thought && (
                                <div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedThoughtId(
                                        expandedThoughtId === msg.id ? null : msg.id
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                                  >
                                    {expandedThoughtId === msg.id ? (
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    )}
                                    <span>
                                      {expandedThoughtId === msg.id
                                        ? 'Hide recommendation notes'
                                        : 'View recommendation notes'}
                                    </span>
                                  </button>
                                  {expandedThoughtId === msg.id && (
                                    <div className="mt-2 p-3.5 rounded-xl bg-[#0C0F16] border border-white/[0.07] text-xs text-slate-300 leading-relaxed whitespace-pre-line">
                                      {msg.thought}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Grounded Verified TMDB Recommendations Grid */}
                          {visibleRecs.length > 0 && (
                            <div className="space-y-3 pt-1">
                              <p className="text-xs font-semibold text-slate-400 tabular-nums">
                                Verified Recommendations ({visibleRecs.length})
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                {visibleRecs.map((rec) => {
                                  const item = rec.item;
                                  const imgSrc = resolveTmdbImageUrl(
                                    item.backdropPath || item.posterPath,
                                    'w780'
                                  );
                                  const inList = isInMyList(item.id);
                                  const inQueue = isInWatchQueue(item.id, item.type);
                                  const runtimeStr = formatRuntime(item.runtime);
                                  const detailPath = getContentDetailPath(item);
                                  const watchPath = getWatchPath(item);

                                  return (
                                    <div
                                      key={`${item.type}_${item.id}`}
                                      className="rounded-2xl bg-[#0C0F16] border border-white/[0.08] hover:border-white/20 overflow-hidden flex flex-col justify-between transition-colors group"
                                    >
                                      {/* Clean Media Frame */}
                                      <button
                                        type="button"
                                        onClick={() => onNavigate(detailPath)}
                                        className="relative aspect-video w-full bg-[#121622] overflow-hidden block text-left cursor-pointer"
                                      >
                                        {imgSrc ? (
                                          <img
                                            src={imgSrc}
                                            alt={item.title}
                                            referrerPolicy="no-referrer"
                                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                                          />
                                        ) : (
                                          <div className="w-full h-full flex items-center justify-center px-4 text-center text-xs font-medium text-slate-400">
                                            {item.title}
                                          </div>
                                        )}
                                        <div className="absolute inset-0 bg-gradient-to-t from-[#0C0F16] via-transparent to-black/25" />
                                        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-medium text-white/90">
                                          <span className="truncate">{rec.highlightTag}</span>
                                          <span className="tabular-nums shrink-0 ml-2">
                                            {Math.round((rec.confidence || 0.85) * 100)}% match
                                          </span>
                                        </div>
                                      </button>

                                      <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3">
                                        <div className="space-y-1.5">
                                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 tabular-nums">
                                            <span>{item.type === 'tv' ? 'Series' : 'Movie'}</span>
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
                                              region={activeAgePolicy.ratingRegion}
                                              size="xs"
                                            />
                                          </div>

                                          <button
                                            type="button"
                                            onClick={() => onNavigate(detailPath)}
                                            className="text-left text-sm font-semibold text-white hover:underline block w-full truncate cursor-pointer"
                                          >
                                            {item.title}
                                          </button>

                                          <p className="text-xs text-slate-300 leading-relaxed">
                                            {rec.matchReason}
                                          </p>
                                        </div>

                                        {/* Action Bar */}
                                        <div className="pt-2.5 border-t border-white/[0.06] flex flex-wrap items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => onNavigate(watchPath)}
                                            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${activeAccent.button}`}
                                          >
                                            <Play className="w-3 h-3 fill-current" />
                                            <span>Watch</span>
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() => onNavigate(detailPath)}
                                            className="min-h-[34px] px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <span>Details</span>
                                            <ExternalLink className="w-3 h-3" />
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() =>
                                              inList ? removeFromMyList(item.id) : addToMyList(item)
                                            }
                                            className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                                              inList
                                                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                                                : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.08] text-slate-300'
                                            }`}
                                            title={inList ? 'Remove from My List' : 'Save to My List'}
                                          >
                                            {inList ? (
                                              <BookmarkCheck className="w-3.5 h-3.5" />
                                            ) : (
                                              <BookmarkPlus className="w-3.5 h-3.5" />
                                            )}
                                            <span>{inList ? 'Saved' : 'List'}</span>
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() =>
                                              inQueue
                                                ? removeFromWatchQueue(item.id)
                                                : addToWatchQueue(item)
                                            }
                                            className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                                              inQueue
                                                ? 'bg-blue-500/15 border-blue-500/35 text-blue-300'
                                                : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.08] text-slate-300'
                                            }`}
                                            title={inQueue ? 'In Watch Queue' : 'Add to Watch Queue'}
                                          >
                                            <ListPlus className="w-3.5 h-3.5" />
                                            <span>{inQueue ? 'Queued' : 'Queue'}</span>
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() =>
                                              void sendMessage(
                                                `Recommend more titles like "${item.title}" and explain what connects them.`
                                              )
                                            }
                                            disabled={isStreaming}
                                            className="min-h-[34px] px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-300 hover:text-white cursor-pointer disabled:opacity-40"
                                            title="Ask Fero for more like this"
                                          >
                                            Similar
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() => {
                                              void markNotInterested(item);
                                              setDismissedIds((prev) => new Set(prev).add(item.id));
                                              showToast(`Dismissed "${item.title}"`, 'info');
                                            }}
                                            className="min-h-[34px] min-w-[34px] ml-auto rounded-lg bg-white/[0.04] hover:bg-rose-500/15 text-slate-500 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                                            title="Not interested"
                                            aria-label={`Mark ${item.title} not interested`}
                                          >
                                            <ThumbsDown className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Structured Watch Plan */}
                          {!msg.isStreaming && visibleWatchPlan.length > 0 && (
                            <div className="p-4 rounded-2xl bg-[#0C0F16] border border-white/[0.08] space-y-3">
                              <p className="text-xs font-semibold text-white">
                                Suggested Viewing Order
                              </p>
                              <div className="space-y-2.5">
                                {visibleWatchPlan.map((step, idx) => (
                                  <div
                                    key={idx}
                                    className="flex items-start justify-between gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/[0.05]"
                                  >
                                    <div className="min-w-0 space-y-0.5">
                                      <p className="text-xs font-semibold text-white">
                                        {idx + 1}. {step.content.title}
                                        {step.content.year ? ` (${step.content.year})` : ''}
                                      </p>
                                      <p className="text-xs text-slate-400">{step.phaseTitle}</p>
                                      <p className="text-xs text-slate-300 leading-relaxed">
                                        {step.rationale}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => onNavigate(getWatchPath(step.content))}
                                      className="shrink-0 min-h-[32px] px-3 rounded-lg bg-white text-black hover:bg-slate-200 text-xs font-semibold cursor-pointer"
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
                            <div className="flex items-center gap-3 text-xs text-slate-400">
                              <button
                                type="button"
                                onClick={() => void handleCopyMessage(msg)}
                                className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
                              >
                                {copiedMessageId === msg.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    <span className="text-emerald-400">Copied</span>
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
                                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Regenerate</span>
                                </button>
                              )}
                            </div>
                          )}

                          {/* Follow-up Suggestion Chips on Latest Message */}
                          {isLatestFero && !msg.isStreaming && !msg.error && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {(msg.suggestedPrompts && msg.suggestedPrompts.length > 0
                                ? msg.suggestedPrompts
                                : ['Tell me more about the top pick', 'Find similar but darker']
                              ).map((sug) => (
                                <button
                                  key={sug}
                                  type="button"
                                  onClick={() => void sendMessage(sug)}
                                  disabled={isStreaming}
                                  className="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-slate-300 hover:text-white transition-colors cursor-pointer disabled:opacity-40 text-left"
                                >
                                  {sug}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      /* User Message */
                      <div className="flex justify-end">
                        <div className="max-w-[85%] sm:max-w-[75%] px-4 py-3 rounded-2xl bg-[#161B26] border border-white/10 text-sm text-white leading-relaxed whitespace-pre-line">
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

        {/* Bottom Docked Auto-Expanding Multi-Line Composer */}
        <div className="shrink-0 px-3 sm:px-6 pb-4 pt-2 bg-gradient-to-t from-[#06070A] via-[#06070A] to-transparent">
          <div className="max-w-3xl mx-auto space-y-2">
            {/* Active Mode Filter Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {MODE_OPTIONS.map((m) => {
                const isSelected = activeMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActiveMode(isSelected ? null : m.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-white text-black border-white'
                        : 'bg-white/[0.03] hover:bg-white/[0.07] text-slate-400 hover:text-white border-white/[0.08]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div
              className={`rounded-2xl bg-[#0D1017] border border-white/15 ${activeAccent.ring} p-2 sm:p-2.5 flex items-end gap-2 shadow-2xl transition-colors`}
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
                placeholder="Ask Fero anything about movies or series... (Shift+Enter for new line)"
                className="flex-1 bg-transparent px-2.5 py-2 text-sm text-white placeholder-slate-500 resize-none focus:outline-none max-h-[168px] leading-relaxed"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={stopGenerating}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white text-black hover:bg-slate-200 font-semibold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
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
                  className={`min-h-[40px] min-w-[40px] px-3.5 rounded-xl font-semibold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${activeAccent.button}`}
                  aria-label="Send message"
                >
                  <ArrowUp className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Dynamic Taste Map Modal */}
      <TasteProfileModal isOpen={isTasteModalOpen} onClose={() => setIsTasteModalOpen(false)} />
    </div>
  );
};
