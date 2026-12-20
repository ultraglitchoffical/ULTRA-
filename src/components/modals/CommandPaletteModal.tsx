// ULTRA+ 2.0 Universal Command Center (Ctrl+K / Cmd+K)
// Profile-scoped Pinned/Recent Quick Actions, live catalog search, contextual title actions, and keyboard navigation.

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Search,
  Film,
  Tv,
  Compass,
  ListOrdered,
  Sparkles,
  Settings,
  Shield,
  Play,
  Bookmark,
  History,
  PartyPopper,
  X,
  ArrowRight,
  RotateCcw,
  Layers,
  Clock,
  BarChart3,
  Calendar,
  Columns3,
  Tv2,
  Flame,
  Grid,
  Pin,
  PinOff,
  Download
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { ContentItem } from '../../types';
import { resolveTmdbImageUrl, getContentDetailPath } from '../../utils/mediaUrl';
import { usePolicyFilteredItems } from '../../hooks/usePolicyFilteredCatalog';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
  onOpenFero?: () => void;
  onOpenQuickWatch?: () => void;
}

interface CommandAction {
  id: string;
  title: string;
  description: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  category: 'Instant & AI' | 'Library & Queue' | 'Discovery & Tools' | 'Preferences & System' | 'Contextual' | 'Admin';
  shortcut?: string;
  action: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
  onOpenFero,
  onOpenQuickWatch
}) => {
  const { user, activeProfile } = useAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ContentItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const profileScope = activeProfile?.id || 'guest';
  const pinnedStorageKey = `ultra_cmd_pinned_${profileScope}`;
  const recentStorageKey = `ultra_cmd_recent_${profileScope}`;

  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(pinnedStorageKey);
      return raw ? JSON.parse(raw) : ['quick_watch', 'fero', 'watch_queue'];
    } catch {
      return ['quick_watch', 'fero', 'watch_queue'];
    }
  });

  const [recentIds, setRecentIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(recentStorageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Re-sync pinned & recent lists when profile changes or modal opens
  useEffect(() => {
    if (!isOpen) return;
    try {
      const rawPinned = localStorage.getItem(pinnedStorageKey);
      setPinnedIds(rawPinned ? JSON.parse(rawPinned) : ['quick_watch', 'fero', 'watch_queue']);
      const rawRecent = localStorage.getItem(recentStorageKey);
      setRecentIds(rawRecent ? JSON.parse(rawRecent) : []);
    } catch {
      setPinnedIds(['quick_watch', 'fero', 'watch_queue']);
      setRecentIds([]);
    }
  }, [isOpen, pinnedStorageKey, recentStorageKey]);

  const recordRecentAction = useCallback(
    (id: string) => {
      setRecentIds((prev) => {
        const next = [id, ...prev.filter((item) => item !== id)].slice(0, 5);
        try {
          localStorage.setItem(recentStorageKey, JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    [recentStorageKey]
  );

  const togglePinAction = useCallback(
    (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      setPinnedIds((prev) => {
        const next = prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev].slice(0, 6);
        try {
          localStorage.setItem(pinnedStorageKey, JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    [pinnedStorageKey]
  );

  // Detect contextual detail route (/movie/:id or /tv/:id)
  const routeContext = useMemo(() => {
    if (!isOpen) return null;
    const hash = window.location.hash.replace(/^#\/?/, '/');
    const movieMatch = hash.match(/^\/movie\/(\d+)/);
    if (movieMatch) {
      return { type: 'movie' as const, id: Number(movieMatch[1]) };
    }
    const tvMatch = hash.match(/^\/(?:tv|series|show)\/(\d+)/);
    if (tvMatch) {
      return { type: 'tv' as const, id: Number(tvMatch[1]) };
    }
    return null;
  }, [isOpen]);

  // Master platform actions & navigation targets
  const allActions = useMemo<CommandAction[]>(() => {
    const base: CommandAction[] = [
      {
        id: 'quick_watch',
        title: 'Quick Watch',
        description: 'Instant 1-click tailored title picker',
        keywords: 'recommendation instant play random surprise quick watch',
        icon: Play,
        category: 'Instant & AI',
        shortcut: 'Q',
        action: () => {
          onClose();
          if (onOpenQuickWatch) {
            onOpenQuickWatch();
          } else {
            onNavigate('/discover');
          }
        }
      },
      {
        id: 'fero',
        title: 'Ask Fero AI',
        description: 'Conversational recommendations & watch planning',
        keywords: 'ai assistant fero chat prompt recommend streaming',
        icon: Sparkles,
        category: 'Instant & AI',
        shortcut: 'F',
        action: () => {
          onClose();
          if (onOpenFero) {
            onOpenFero();
          } else {
            onNavigate('/fero');
          }
        }
      },
      {
        id: 'watch_queue',
        title: 'Watch Queue',
        description: 'Reorder your Up Next viewing sequence',
        keywords: 'queue playlist sequence next up continuous',
        icon: ListOrdered,
        category: 'Library & Queue',
        shortcut: 'W',
        action: () => {
          onClose();
          onNavigate('/queue');
        }
      },
      {
        id: 'double_feature',
        title: 'Double & Triple Features',
        description: 'Build paired movie marathons with verified runtimes',
        keywords: 'double feature triple marathon pair cinema',
        icon: Layers,
        category: 'Discovery & Tools',
        action: () => {
          onClose();
          onNavigate('/double-feature');
        }
      },
      {
        id: 'binge_planner',
        title: 'Binge & Runtime Planner',
        description: 'Schedule episodes or films into available time slots',
        keywords: 'binge planner runtime schedule time hours minutes',
        icon: Clock,
        category: 'Discovery & Tools',
        action: () => {
          onClose();
          onNavigate('/binge-planner');
        }
      },
      {
        id: 'content_compare',
        title: 'Compare Titles',
        description: 'Side-by-side runtime, ratings & genre breakdown',
        keywords: 'compare comparison side-by-side vs evaluate match',
        icon: Columns3,
        category: 'Discovery & Tools',
        action: () => {
          onClose();
          onNavigate('/compare');
        }
      },
      {
        id: 'taste_analytics',
        title: 'Taste Analytics',
        description: 'Verified watch time, ratings & genre breakdown',
        keywords: 'analytics stats statistics ratings graph genres',
        icon: BarChart3,
        category: 'Discovery & Tools',
        action: () => {
          onClose();
          onNavigate('/analytics');
        }
      },
      {
        id: 'year_in_review',
        title: 'Year in ULTRA+',
        description: 'Annual recap of watched titles and top favorites',
        keywords: 'recap year review retrospective annual stats',
        icon: Calendar,
        category: 'Discovery & Tools',
        action: () => {
          onClose();
          onNavigate('/year-in-review');
        }
      },
      {
        id: 'rewatch_center',
        title: 'Rewatch Center',
        description: 'Revisit comfort classics & high-rated favorites',
        keywords: 'rewatch comfort repeat favorites revisited',
        icon: RotateCcw,
        category: 'Library & Queue',
        action: () => {
          onClose();
          onNavigate('/rewatch');
        }
      },
      {
        id: 'franchise_tracker',
        title: 'Franchise & Universe Tracker',
        description: 'Chronological & release viewing order progress',
        keywords: 'franchise mcu marvel star wars universe timeline collection',
        icon: Compass,
        category: 'Discovery & Tools',
        action: () => {
          onClose();
          onNavigate('/franchises');
        }
      },
      {
        id: 'discover',
        title: 'Discover Catalog',
        description: 'Filter by mood, decade, genre, and rating',
        keywords: 'discover browse moods decades hidden gems explore',
        icon: Compass,
        category: 'Discovery & Tools',
        action: () => {
          onClose();
          onNavigate('/discover');
        }
      },
      {
        id: 'watch_party',
        title: 'Watch Party Hub',
        description: 'Create or join synchronized cinema rooms',
        keywords: 'party group watch together friends room chat sync',
        icon: PartyPopper,
        category: 'Discovery & Tools',
        action: () => {
          onClose();
          onNavigate('/party');
        }
      },
      {
        id: 'continue_watching',
        title: 'Continue Watching',
        description: 'Resume movies & episodes in progress',
        keywords: 'continue resume progress watching finish',
        icon: History,
        category: 'Library & Queue',
        action: () => {
          onClose();
          onNavigate('/continue-watching');
        }
      },
      {
        id: 'watchlist',
        title: 'My Watchlist',
        description: 'View bookmarked movies and television series',
        keywords: 'watchlist list mylist bookmark saved',
        icon: Bookmark,
        category: 'Library & Queue',
        action: () => {
          onClose();
          onNavigate('/my-list');
        }
      },
      {
        id: 'movies',
        title: 'Movies Catalog',
        description: 'Browse feature films',
        keywords: 'movies films cinema',
        icon: Film,
        category: 'Discovery & Tools',
        action: () => {
          onClose();
          onNavigate('/movies');
        }
      },
      {
        id: 'tv_series',
        title: 'TV Series Catalog',
        description: 'Browse television series and episodes',
        keywords: 'tv television shows series episodes seasons',
        icon: Tv,
        category: 'Discovery & Tools',
        action: () => {
          onClose();
          onNavigate('/tv');
        }
      },
      {
        id: 'browse_providers',
        title: 'Browse by Streaming Provider',
        description: 'Explore complete Netflix, Disney+, Prime Video, Hulu & regional catalogues',
        keywords: 'providers streaming netflix disney prime hulu max apple tv crunchyroll country',
        icon: Compass,
        category: 'Discovery & Tools',
        action: () => {
          onClose();
          onNavigate('/browse-providers');
        }
      },
      {
        id: 'genres',
        title: 'Genre Explorer',
        description: 'Explore randomized & combined movie and TV genre catalogues',
        keywords: 'genres categories action comedy drama horror scifi thriller shuffle',
        icon: Grid,
        category: 'Discovery & Tools',
        action: () => {
          onClose();
          onNavigate('/genres');
        }
      },
      {
        id: 'trending',
        title: 'Trending Worldwide',
        description: 'Popular premieres and daily chart leaders',
        keywords: 'trending popular charts today',
        icon: Flame,
        category: 'Discovery & Tools',
        action: () => {
          onClose();
          onNavigate('/trending');
        }
      },
      {
        id: 'tv_screensaver',
        title: 'Ambient Screensaver',
        description: 'Full-screen cinema idle display & clock',
        keywords: 'screensaver idle ambient tv clock',
        icon: Tv2,
        category: 'Preferences & System',
        action: () => {
          onClose();
          onNavigate('/screensaver');
        }
      },
      {
        id: 'install_app',
        title: 'Install ULTRA+ App',
        description: 'Dedicated app installation & PWA setup',
        keywords: 'install app pwa desktop mobile download',
        icon: Download,
        category: 'Preferences & System',
        action: () => {
          onClose();
          onNavigate('/install');
        }
      },
      {
        id: 'settings',
        title: 'Settings & Theme Studio',
        description: 'Profile preferences, playback defaults & accent themes',
        keywords: 'settings theme appearance color accent preferences',
        icon: Settings,
        category: 'Preferences & System',
        action: () => {
          onClose();
          onNavigate('/settings');
        }
      }
    ];

    if (routeContext) {
      base.unshift(
        {
          id: 'ctx_compare_current',
          title: 'Compare This Title',
          description: 'Open side-by-side comparison with the current title preloaded',
          keywords: 'compare current title vs',
          icon: Columns3,
          category: 'Contextual',
          action: () => {
            onClose();
            onNavigate(`/compare?id=${routeContext.id}&type=${routeContext.type}`);
          }
        },
        {
          id: 'ctx_fero_current',
          title: 'Ask Fero About This Title',
          description: 'Get watch-worth breakdown & similar picks from Fero',
          keywords: 'ask fero similar this title',
          icon: Sparkles,
          category: 'Contextual',
          action: () => {
            onClose();
            onNavigate(`/fero?prompt=${encodeURIComponent('Find great titles similar to what I am viewing right now and tell me why they match.')}`);
          }
        }
      );
    }

    if (user?.role === 'admin') {
      base.push({
        id: 'admin',
        title: 'Admin Console',
        description: 'Users, system health & platform diagnostics',
        keywords: 'admin console dashboard users health logs',
        icon: Shield,
        category: 'Admin',
        action: () => {
          onClose();
          onNavigate('/admin');
        }
      });
    }

    return base;
  }, [onClose, onNavigate, onOpenFero, onOpenQuickWatch, routeContext, user?.role]);

  // Sort actions when query is empty: Contextual -> Pinned -> Recent -> Default order
  const orderedActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return allActions.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          a.keywords.includes(q)
      );
    }

    const pinnedSet = new Set(pinnedIds);
    const recentRank = new Map(recentIds.map((id, idx) => [id, idx]));

    return [...allActions].sort((a, b) => {
      if (a.category === 'Contextual' && b.category !== 'Contextual') return -1;
      if (b.category === 'Contextual' && a.category !== 'Contextual') return 1;
      const aPinned = pinnedSet.has(a.id);
      const bPinned = pinnedSet.has(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      const aRecent = recentRank.get(a.id);
      const bRecent = recentRank.get(b.id);
      if (aRecent !== undefined && bRecent !== undefined) return aRecent - bRecent;
      if (aRecent !== undefined) return -1;
      if (bRecent !== undefined) return 1;
      return 0;
    });
  }, [allActions, query, pinnedIds, recentIds]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setResults([]);
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  // Debounced TMDB search when typing
  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(async () => {
      try {
        const data = await api.searchMulti(query.trim(), 1, controller.signal);
        setResults(Array.isArray(data) ? data.slice(0, 6) : []);
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.error('Command palette search failed:', err);
        }
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [query]);

  const { filteredItems: filteredPaletteResults, isCheckingPolicy: isCheckingPalettePolicy } =
    usePolicyFilteredItems(results, isOpen && Boolean(query.trim()) && !loading);

  const visibleActions = orderedActions.slice(0, query.trim() ? 6 : 12);
  const visibleResults = query.trim() ? filteredPaletteResults : [];

  const executeAction = useCallback(
    (action: CommandAction) => {
      recordRecentAction(action.id);
      action.action();
    },
    [recordRecentAction]
  );

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen || e.defaultPrevented) return;

      const totalItems = visibleActions.length + visibleResults.length;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (totalItems > 0) {
          setSelectedIndex((prev) => (prev + 1) % totalItems);
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (totalItems > 0) {
          setSelectedIndex((prev) => (prev - 1 + totalItems) % totalItems);
        }
      } else if (e.key === 'Home') {
        if (totalItems > 0) {
          e.preventDefault();
          setSelectedIndex(0);
        }
      } else if (e.key === 'End') {
        if (totalItems > 0) {
          e.preventDefault();
          setSelectedIndex(totalItems - 1);
        }
      } else if (e.key === 'Enter') {
        const activeEl = document.activeElement as HTMLElement | null;
        if (activeEl && activeEl.tagName === 'BUTTON') {
          return;
        }
        e.preventDefault();
        if (selectedIndex < visibleActions.length) {
          const act = visibleActions[selectedIndex];
          if (act) executeAction(act);
        } else {
          const contentIndex = selectedIndex - visibleActions.length;
          const item = visibleResults[contentIndex];
          if (item) {
            onClose();
            onNavigate(getContentDetailPath(item));
          }
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, visibleActions, visibleResults, selectedIndex, onClose, onNavigate, executeAction]);

  // Keep selected option scrolled into view
  useEffect(() => {
    if (!isOpen) return;
    const el = document.querySelector<HTMLElement>(`[data-cmd-index="${selectedIndex}"]`);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [isOpen, selectedIndex]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Universal Command Center"
      data-tv-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-xl flex items-start justify-center pt-14 sm:pt-20 px-4 animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-[var(--ultra-border-strong)] bg-[var(--ultra-surface-modal)] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.9)] overflow-hidden flex flex-col max-h-[82vh] animate-scaleUp"
      >
        {/* Search Header Bar */}
        <div className="p-4 border-b border-[var(--ultra-border-subtle)] flex items-center gap-3 bg-[var(--ultra-surface-primary)]">
          <Search className="w-5 h-5 text-[var(--ultra-accent)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Search titles or jump to Quick Watch, Fero, Analytics, Compare..."
            className="flex-1 bg-transparent text-[var(--ultra-text-primary)] placeholder-[var(--ultra-text-tertiary)] text-sm sm:text-base outline-none font-medium"
          />
          <kbd className="text-[10px] font-mono font-semibold text-[var(--ultra-text-tertiary)] bg-[var(--ultra-bg-primary)] px-2 py-1 rounded-md border border-[var(--ultra-border-subtle)] shrink-0">
            ESC
          </kbd>
          <button
            onClick={onClose}
            data-tv-modal-close="true"
            aria-label="Close command center"
            className="p-1.5 rounded-lg text-[var(--ultra-text-tertiary)] hover:text-[var(--ultra-text-primary)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Results / Suggestions List */}
        <div role="listbox" aria-label="Command palette results" className="overflow-y-auto p-2.5 space-y-3 flex-1 custom-scrollbar">
          {/* Matched Actions/Commands */}
          {visibleActions.length > 0 && (
            <div>
              <div className="px-3 py-1.5 text-[11px] font-semibold text-[var(--ultra-text-tertiary)] flex items-center justify-between">
                <span>{query.trim() ? 'Matching Actions' : 'Pinned, Recent & Quick Actions'}</span>
                <span className="font-mono tabular-nums text-[10px]">{visibleActions.length} shown</span>
              </div>
              <div className="space-y-1">
                {visibleActions.map((action, idx) => {
                  const isSelected = idx === selectedIndex;
                  const isPinned = pinnedIds.includes(action.id);
                  const Icon = action.icon;
                  return (
                    <div
                      key={action.id}
                      role="option"
                      aria-selected={isSelected}
                      data-cmd-index={idx}
                      data-tv-focusable="true"
                      tabIndex={0}
                      onFocus={() => setSelectedIndex(idx)}
                      onClick={() => executeAction(action)}
                      onKeyDown={(e) => {
                        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                          e.preventDefault();
                          e.stopPropagation();
                          executeAction(action);
                        }
                      }}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={`p-2.5 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[var(--ultra-accent-surface)] border border-[var(--ultra-accent)]/40 text-[var(--ultra-text-primary)]'
                          : 'border border-transparent hover:bg-[var(--ultra-surface-secondary)] text-[var(--ultra-text-primary)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2 rounded-lg bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-accent)] shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-semibold truncate">{action.title}</div>
                          <div className="text-[11px] text-[var(--ultra-text-tertiary)] truncate">{action.description}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:inline text-[11px] text-[var(--ultra-text-tertiary)]">
                          {action.category}
                        </span>
                        {action.shortcut && (
                          <kbd className="px-1.5 py-0.5 rounded bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] font-mono text-[10px] text-[var(--ultra-text-secondary)]">
                            {action.shortcut}
                          </kbd>
                        )}
                        <button
                          type="button"
                          onClick={(e) => togglePinAction(e, action.id)}
                          aria-label={isPinned ? `Unpin ${action.title}` : `Pin ${action.title}`}
                          title={isPinned ? 'Unpin action' : 'Pin action'}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            isPinned
                              ? 'text-[var(--ultra-accent)] bg-[var(--ultra-bg-primary)]'
                              : 'text-[var(--ultra-text-tertiary)] hover:text-[var(--ultra-text-primary)]'
                          }`}
                        >
                          {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TMDB Catalog Search Results */}
          {query.trim() && (
            <div>
              <div className="px-3 py-1.5 text-[11px] font-semibold text-[var(--ultra-text-tertiary)] flex items-center justify-between">
                <span>Titles & Catalog</span>
                {(loading || isCheckingPalettePolicy) && <span className="text-[10px] text-[var(--ultra-accent)]">Searching...</span>}
              </div>

              {visibleResults.length > 0 ? (
                <div className="space-y-1">
                  {visibleResults.map((item, idx) => {
                    const globalIdx = idx + visibleActions.length;
                    const isSelected = globalIdx === selectedIndex;
                    const posterSrc = resolveTmdbImageUrl(item.posterPath, 'w92');
                    const yearLabel = item.releaseDate ? new Date(item.releaseDate).getFullYear() : item.year;

                    return (
                      <div
                        key={`cmd_res_${item.type}_${item.id}_${idx}`}
                        role="option"
                        aria-selected={isSelected}
                        data-cmd-index={globalIdx}
                        data-tv-focusable="true"
                        tabIndex={0}
                        onFocus={() => setSelectedIndex(globalIdx)}
                        onClick={() => {
                          onClose();
                          onNavigate(getContentDetailPath(item));
                        }}
                        onKeyDown={(e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                            e.preventDefault();
                            e.stopPropagation();
                            onClose();
                            onNavigate(getContentDetailPath(item));
                          }
                        }}
                        onMouseEnter={() => setSelectedIndex(globalIdx)}
                        className={`p-2.5 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[var(--ultra-accent-surface)] border border-[var(--ultra-accent)]/40 text-[var(--ultra-text-primary)]'
                            : 'border border-transparent hover:bg-[var(--ultra-surface-secondary)] text-[var(--ultra-text-primary)]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-12 rounded bg-[var(--ultra-bg-primary)] overflow-hidden shrink-0">
                            {posterSrc ? (
                              <img
                                src={posterSrc}
                                alt={item.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[var(--ultra-text-tertiary)]">
                                <Film className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-semibold truncate">{item.title}</div>
                            <div className="text-[11px] text-[var(--ultra-text-secondary)] flex items-center gap-1.5 tabular-nums">
                              <span className="uppercase">{item.type === 'tv' ? 'Series' : 'Film'}</span>
                              {yearLabel ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{yearLabel}</span>
                                </>
                              ) : null}
                              {item.rating > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>★ {item.rating.toFixed(1)}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 opacity-50 shrink-0" />
                      </div>
                    );
                  })}
                </div>
              ) : !loading && visibleActions.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--ultra-text-tertiary)]">
                  No matching titles or actions found for &quot;{query}&quot;.
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="p-3 border-t border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] flex items-center justify-between text-[11px] text-[var(--ultra-text-tertiary)]">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] font-mono text-[10px]">
                ↑↓
              </kbd>
              <span>Navigate</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] font-mono text-[10px]">
                ↵
              </kbd>
              <span>Open</span>
            </span>
            <span className="hidden sm:flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[var(--ultra-bg-primary)] border border-[var(--ultra-border-subtle)] font-mono text-[10px]">
                /
              </kbd>
              <span>Search overlay</span>
            </span>
          </div>
          <span className="font-semibold text-[var(--ultra-text-secondary)]">
            {activeProfile?.displayName || activeProfile?.name || 'Profile'} Shortcuts
          </span>
        </div>
      </div>
    </div>
  );
};
