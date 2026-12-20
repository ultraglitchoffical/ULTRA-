// ULTRA+ Instant Search & Multi-Filter Overlay Component
// Re-engineered with high contrast displays, randomized trending lists, and optimized search hierarchies

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  X,
  Clock,
  TrendingUp,
  SlidersHorizontal,
  ChevronRight,
  RefreshCw,
  Mic,
  MicOff,
  AlertCircle
} from 'lucide-react';
import { ContentItem, Genre } from '../../types/index';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useUserData } from '../../context/UserDataContext';
import { useAtmosphereActions } from '../../context/HeroAtmosphereContext';
import { ContentCard } from '../cards/ContentCard';
import { CardSkeleton } from '../ui/RatingBadge';
import { EASINGS, MOTION_DURATIONS } from '../../utils/motion';
import { useArrowNavigation } from '../../hooks/useArrowNavigation';
import { usePolicyFilteredItems } from '../../hooks/usePolicyFilteredCatalog';
import { animeDetectionService } from '../../services/anime/animeDetectionService';
import { scoreContentItemForUser } from '../../services/personalizationEngine';

interface SearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

export const SearchOverlay: React.FC<SearchOverlayProps> = ({ isOpen, onClose, onNavigate }) => {
  const { activeProfile } = useAuth();
  const { tasteProfile, searchQueries, addSearchQuery, clearSearchHistory } = useUserData();
  const { clearInteractionAtmosphere } = useAtmosphereActions();
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ContentItem[]>([]);
  const [trendingPool, setTrendingPool] = useState<ContentItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [activeTypeTab, setActiveTypeTab] = useState<'all' | 'movie' | 'tv' | 'anime'>('all');
  const [selectedGenre, setSelectedGenre] = useState<number | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [searchPrompt, setSearchPrompt] = useState('What do you feel like watching tonight?');
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  const isSpeechSupported = typeof window !== 'undefined' &&
    (Boolean((window as any).SpeechRecognition) || Boolean((window as any).webkitSpeechRecognition));

  const stopVoiceSearch = () => {
    if (recognitionRef.current) {
      try {
        if (typeof recognitionRef.current.abort === 'function') {
          recognitionRef.current.abort();
        } else if (typeof recognitionRef.current.stop === 'function') {
          recognitionRef.current.stop();
        }
      } catch {}
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  const startVoiceSearch = () => {
    if (!isSpeechSupported) {
      setSpeechError('Voice search is not supported in this browser.');
      setTimeout(() => setSpeechError(null), 4000);
      return;
    }

    stopVoiceSearch();
    setSpeechError(null);

    try {
      const SpeechRecognitionClass =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognitionClass();
      recognitionRef.current = recognition;

      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = navigator.language || 'en-US';

      recognition.onstart = () => {
        setIsListening(true);
        setSpeechError(null);
      };

      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (transcript.trim()) {
          setQuery(transcript);
        }
      };

      recognition.onerror = (event: any) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setSpeechError('Microphone permission was denied. Please allow microphone access in your browser.');
        } else if (event.error === 'no-speech') {
          setSpeechError('No speech was detected. Please try again.');
        } else if (event.error === 'audio-capture') {
          setSpeechError('No microphone detected or audio capture failed.');
        } else if (event.error !== 'aborted') {
          setSpeechError(`Voice input error (${event.error || 'unknown'}).`);
        }
        setTimeout(() => setSpeechError(null), 4500);
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognition.start();
    } catch (err) {
      setIsListening(false);
      setSpeechError('Could not start microphone recording. Please check browser permissions.');
      setTimeout(() => setSpeechError(null), 4000);
    }
  };

  const toggleVoiceSearch = () => {
    if (isListening) {
      stopVoiceSearch();
    } else {
      startVoiceSearch();
    }
  };

  useEffect(() => {
    // Generate time/profile aware search prompt
    const hour = new Date().getHours();
    const isEvening = hour >= 17 || hour <= 4;
    const name = activeProfile?.displayName || activeProfile?.name;

    const eveningPrompts = [
      "What do you feel like watching tonight?",
      "What should we put on?",
      "Anything you've been wanting to check out?",
      "What's calling your name?",
      "What sounds good to you right now?",
      "What are we thinking for tonight?",
      "What's the vibe for tonight?",
      "What do you wanna see?",
      "Any genres you're leaning toward?",
      "Do you want to pick tonight, or should I scroll?"
    ];

    const daytimePrompts = [
      "What are you in the mood for?",
      "Looking for something specific?",
      "What's on your watchlist today?",
      "Let's find something good."
    ];

    const profileEveningPrompts = name ? [
      `${name}, what are you in the mood for?`,
      `What should ${name} watch?`,
      `${name}, what sounds good right now?`,
      `What are we putting on, ${name}?`,
      `${name}, what do you want to discover?`
    ] : [];

    let selectedPrompt = 'Search for movies & TV shows';
    
    const rand = Math.random();
    if (isEvening) {
      if (name && rand > 0.5) {
        selectedPrompt = profileEveningPrompts[Math.floor(Math.random() * profileEveningPrompts.length)];
      } else {
        selectedPrompt = eveningPrompts[Math.floor(Math.random() * eveningPrompts.length)];
      }
    } else {
      selectedPrompt = daytimePrompts[Math.floor(Math.random() * daytimePrompts.length)];
    }
    
    setSearchPrompt(selectedPrompt);
  }, [activeProfile]);

  const loadRandomizedTrending = () => {
    Promise.all([
      api.getTrending('all', 'day').catch(() => []),
      api.getTrending('movie', 'week').catch(() => []),
      api.getTrending('tv', 'week').catch(() => [])
    ]).then(([dayAll, weekMovies, weekTV]) => {
      const combined = [...dayAll, ...weekMovies, ...weekTV];
      const uniqueMap = new Map<string, ContentItem>();
      combined.forEach(item => {
        if (item && item.id) uniqueMap.set(`${item.type}_${item.id}`, item);
      });
      const uniqueList = Array.from(uniqueMap.values());
      const shuffled = [...uniqueList].sort(() => Math.random() - 0.5);
      setTrendingPool(shuffled.slice(0, 40));
    }).catch(() => {});
  };

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 150);
      api.getGenres().then(setGenres).catch(() => {});
      loadRandomizedTrending();
    } else {
      stopVoiceSearch();
      clearInteractionAtmosphere();
      setQuery('');
      setResults([]);
      setSpeechError(null);
    }
    return () => {
      stopVoiceSearch();
    };
  }, [isOpen, activeProfile?.id, clearInteractionAtmosphere]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        if (isListening) {
          stopVoiceSearch();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, isListening]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setIsLoading(false);
      return;
    }

    const requestProfileId = activeProfile?.id || null;
    setIsLoading(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(async () => {
      try {
        const data = await api.searchMulti(query, 1, controller.signal);
        if ((activeProfile?.id || null) === requestProfileId) {
          setResults(Array.isArray(data) ? data : []);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setResults([]);
        }
      } finally {
        setIsLoading(false);
      }
    }, 200);

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [query, activeProfile?.id]);

  const handleSelectQuery = (q: string) => {
    setQuery(q);
    addSearchQuery(q);
  };

  const handleClearHistory = () => {
    clearSearchHistory();
  };

  const handleResultClick = (path: string) => {
    if (query.trim().length >= 2) {
      addSearchQuery(query.trim());
    }
    onClose();
    onNavigate(path);
  };

  const trendingPolicy = usePolicyFilteredItems(trendingPool, isOpen && !query.trim());
  const resultsPolicy = usePolicyFilteredItems(results, isOpen && Boolean(query.trim()) && !isLoading);

  const trendingTitles = React.useMemo(() => {
    const base = trendingPolicy.filteredItems.filter(
      (it) => !tasteProfile.notInterestedTitles?.includes(it.id)
    );
    if (tasteProfile.personalizationSettings?.enabled === false || tasteProfile.totalSignalsCount === 0) {
      return base.slice(0, 15);
    }
    return [...base]
      .sort(
        (a, b) =>
          scoreContentItemForUser(b, tasteProfile, 'search_trending') -
          scoreContentItemForUser(a, tasteProfile, 'search_trending')
      )
      .slice(0, 15);
  }, [trendingPolicy.filteredItems, tasteProfile]);

  const filteredResults = React.useMemo(() => {
    const qLower = query.trim().toLowerCase();
    const matched = resultsPolicy.filteredItems.filter((item) => {
      if (tasteProfile.notInterestedTitles?.includes(item.id)) return false;
      if (activeTypeTab === 'anime') {
        if (animeDetectionService.detectFromItem(item).classification !== 'anime') return false;
      } else if (activeTypeTab !== 'all' && item.type !== activeTypeTab) {
        return false;
      }
      if (selectedGenre && (!item.genres || !item.genres.some((g) => g && g.id === selectedGenre))) return false;
      return true;
    });

    if (tasteProfile.personalizationSettings?.enabled === false || tasteProfile.totalSignalsCount === 0 || !qLower) {
      return matched;
    }

    // Preserve exact/prefix title relevance while letting Personalisation 2.0 tie-break ambiguous hits
    return [...matched].sort((a, b) => {
      const aExact = a.title?.toLowerCase() === qLower ? 100 : a.title?.toLowerCase().startsWith(qLower) ? 45 : 0;
      const bExact = b.title?.toLowerCase() === qLower ? 100 : b.title?.toLowerCase().startsWith(qLower) ? 45 : 0;
      const aScore = aExact + scoreContentItemForUser(a, tasteProfile, 'search_results') * 0.25;
      const bScore = bExact + scoreContentItemForUser(b, tasteProfile, 'search_results') * 0.25;
      return bScore - aScore;
    });
  }, [resultsPolicy.filteredItems, activeTypeTab, selectedGenre, tasteProfile, query]);

  const trendingNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: trendingTitles.length
  });

  const resultsNav = useArrowNavigation<HTMLDivElement>({
    orientation: 'grid',
    itemCount: filteredResults.length
  });

  if (!isOpen) return null;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Search ULTRA+"
      data-tv-modal="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: MOTION_DURATIONS.NORMAL, ease: EASINGS.smoothOut }}
      className="fixed inset-0 z-30 flex flex-col bg-[#060709]/62 backdrop-blur-2xl overflow-y-auto"
    >
      {/* Top spacing to account for Sticky Header Topbar */}
      <div className="h-16 sm:h-20 md:h-28 shrink-0" />

      {/* Hero Header & Search Placement Section */}
      <div className="w-full max-w-4xl mx-auto px-4 sm:px-8 pb-4 sm:pb-8 flex flex-col items-center text-center space-y-3 sm:space-y-6 shrink-0">
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: EASINGS.smoothOut }}
          className="space-y-2 sm:space-y-4 max-w-2xl"
        >
          <h2 className="text-xl sm:text-3xl md:text-5xl font-black tracking-tight text-white/95 leading-tight select-none">
            {searchPrompt}
          </h2>
        </motion.div>

        {/* Search Place (Input bar, filters, close button underneath prompt text) */}
        <motion.div
          initial={{ opacity: 0, scale: 0.98, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1, ease: EASINGS.smoothOut }}
          className="w-full max-w-3xl space-y-4"
        >
          <div className="flex items-center gap-3 sm:gap-4 w-full">
            <div className="relative flex-1 flex items-center">
              <Search className="absolute left-4 w-5 h-5 text-slate-400 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && query.trim().length >= 2) {
                    addSearchQuery(query.trim());
                  } else if (e.key === 'ArrowDown') {
                    if (query.trim() && filteredResults.length > 0) {
                      e.preventDefault();
                      resultsNav.focusIndex(0);
                    } else if (!query.trim() && trendingTitles.length > 0) {
                      e.preventDefault();
                      trendingNav.focusIndex(0);
                    }
                  }
                }}
                placeholder={isListening ? "Listening... Speak movie, TV title or actor now..." : "Search movies, TV shows, actors, directors, genres..."}
                className={`w-full pl-12 pr-20 py-3.5 rounded-full bg-white/[0.06] border text-white placeholder:text-slate-500 text-sm sm:text-base outline-none shadow-inner transition-all ${
                  isListening
                    ? 'border-rose-500/60 bg-rose-950/20 shadow-[0_0_25px_rgba(244,63,94,0.25)]'
                    : 'border-white/10 focus:border-white/40 focus:bg-white/[0.09] focus:shadow-[0_0_25px_rgba(255,255,255,0.15)]'
                }`}
              />
              <div className="absolute right-3 flex items-center gap-1.5">
                {query && (
                  <button
                    onClick={() => {
                      setQuery('');
                      if (isListening) stopVoiceSearch();
                    }}
                    className="p-1 rounded-full text-slate-400 hover:text-white cursor-pointer hover:bg-white/10 transition-colors"
                    title="Clear search text"
                    aria-label="Clear search text"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}

                {/* Voice-to-Text Microphone Trigger */}
                <button
                  id="search-voice-trigger"
                  type="button"
                  onClick={toggleVoiceSearch}
                  className={`p-2 rounded-full transition-all cursor-pointer flex items-center justify-center ${
                    isListening
                      ? 'bg-rose-500 text-white shadow-[0_0_16px_rgba(244,63,94,0.6)] animate-pulse ring-2 ring-rose-400/40'
                      : 'text-slate-400 hover:text-white hover:bg-white/10'
                  }`}
                  title={isListening ? "Stop listening (or press Esc)" : "Search by voice (Microphone)"}
                  aria-label={isListening ? "Stop listening" : "Search by voice"}
                  aria-pressed={isListening}
                >
                  <Mic className={`w-4 h-4 ${isListening ? 'animate-bounce text-white' : ''}`} />
                </button>
              </div>
            </div>

            {/* Filter Panel Toggle */}
            <button
              onClick={() => setShowFilters((prev) => !prev)}
              className={`px-4 py-3.5 rounded-full border text-xs font-bold flex items-center gap-2 transition-all cursor-pointer active:scale-[0.97] ${
                showFilters || selectedGenre || activeTypeTab !== 'all'
                  ? 'bg-white text-black border-white shadow-[0_0_15px_rgba(255,255,255,0.3)]'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-slate-200'
              }`}
              title="Toggle Filter Panel"
            >
              <SlidersHorizontal className="w-4 h-4 text-inherit" />
              <span className="hidden sm:inline">Filters</span>
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              data-tv-modal-close="true"
              className="p-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-slate-400 hover:text-white active:scale-[0.97] cursor-pointer shrink-0"
              aria-label="Close search"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Voice Listening Active Waveform & Status Indicator */}
          <AnimatePresence>
            {isListening && (
              <motion.div
                initial={{ opacity: 0, height: 0, y: -4 }}
                animate={{ opacity: 1, height: 'auto', y: 0 }}
                exit={{ opacity: 0, height: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASINGS.smoothOut }}
                className="flex items-center justify-center gap-3 py-1.5 px-4 rounded-full bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300 font-medium select-none"
              >
                <div className="flex items-center gap-1.5">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                  </span>
                  <span className="font-bold tracking-wide">Listening... Speak now</span>
                </div>

                {/* Animated sound wave bars */}
                <div className="flex items-center gap-1 h-3 px-1">
                  <span className="w-0.5 h-2 bg-rose-400 rounded-full animate-[pulse_0.5s_ease-in-out_infinite]" />
                  <span className="w-0.5 h-3.5 bg-rose-400 rounded-full animate-[pulse_0.35s_ease-in-out_infinite]" />
                  <span className="w-0.5 h-2.5 bg-rose-400 rounded-full animate-[pulse_0.6s_ease-in-out_infinite]" />
                  <span className="w-0.5 h-4 bg-rose-400 rounded-full animate-[pulse_0.4s_ease-in-out_infinite]" />
                  <span className="w-0.5 h-2 bg-rose-400 rounded-full animate-[pulse_0.55s_ease-in-out_infinite]" />
                </div>

                <button
                  type="button"
                  onClick={stopVoiceSearch}
                  className="text-[11px] font-bold text-slate-400 hover:text-white underline underline-offset-2 transition-colors cursor-pointer"
                >
                  Stop
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Voice Search Error Alert Notification */}
          <AnimatePresence>
            {speechError && (
              <motion.div
                initial={{ opacity: 0, height: 0, y: -4 }}
                animate={{ opacity: 1, height: 'auto', y: 0 }}
                exit={{ opacity: 0, height: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASINGS.smoothOut }}
                className="flex items-center justify-between gap-2.5 px-4 py-2 rounded-xl bg-rose-950/60 border border-rose-500/30 text-rose-200 text-xs font-medium max-w-lg mx-auto select-none"
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="truncate">{speechError}</span>
                </div>
                <button
                  onClick={() => setSpeechError(null)}
                  className="text-rose-400 hover:text-white p-0.5 rounded cursor-pointer shrink-0"
                  aria-label="Dismiss error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Expanded Filters panel */}
          <AnimatePresence>
            {showFilters && (
              <motion.div
                initial={{ opacity: 0, height: 0, y: -6 }}
                animate={{ opacity: 1, height: 'auto', y: 0 }}
                exit={{ opacity: 0, height: 0, y: -6 }}
                transition={{ duration: MOTION_DURATIONS.NORMAL, ease: EASINGS.smoothOut }}
                className="flex flex-wrap items-center justify-center gap-2.5 overflow-hidden py-1.5 border-t border-white/[0.05]"
              >
                {/* Type Tabs */}
                <div className="flex items-center p-1 rounded-full bg-black/60 border border-white/10">
                  <button
                    onClick={() => setActiveTypeTab('all')}
                    className={`px-4 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer ${
                      activeTypeTab === 'all' ? 'bg-white text-black shadow-md' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    All
                  </button>
                  <button
                    onClick={() => setActiveTypeTab('movie')}
                    className={`px-4 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer ${
                      activeTypeTab === 'movie' ? 'bg-white text-black shadow-md' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Movies
                  </button>
                  <button
                    onClick={() => setActiveTypeTab('tv')}
                    className={`px-4 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer ${
                      activeTypeTab === 'tv' ? 'bg-white text-black shadow-md' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    TV Series
                  </button>
                  <button
                    onClick={() => setActiveTypeTab('anime')}
                    className={`px-4 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer ${
                      activeTypeTab === 'anime' ? 'bg-sky-400 text-black shadow-md' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Anime
                  </button>
                </div>

                {/* Genre Selector Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 max-w-full">
                  <button
                    onClick={() => setSelectedGenre(null)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition-all cursor-pointer ${
                      selectedGenre === null
                        ? 'bg-white/25 text-white border border-white/30 shadow-sm'
                        : 'bg-black/40 border border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    All Genres
                  </button>
                  {genres.slice(0, 10).map((g) => (
                    <button
                      key={g.id}
                      onClick={() => setSelectedGenre(selectedGenre === g.id ? null : g.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition-all cursor-pointer ${
                        selectedGenre === g.id
                          ? 'bg-white text-black border border-white shadow-[0_0_12px_rgba(255,255,255,0.4)]'
                          : 'bg-black/40 border border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {g.name}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      {/* Main Results / Suggestions Area */}
      <div className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 pb-16 flex flex-col">
        {!query && (
          <div className="w-full space-y-10">
            {searchQueries.length > 0 && (
              <div className="w-full max-w-lg mx-auto space-y-3">
                <div className="flex items-center justify-between px-2">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Recent Searches</span>
                  </h3>
                  <button 
                    onClick={handleClearHistory}
                    className="text-[10px] text-slate-500 hover:text-white transition-colors cursor-pointer font-bold"
                  >
                    Clear History
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {searchQueries.map((term, i) => (
                    <button
                      key={`recent_${i}_${term}`}
                      onClick={() => handleSelectQuery(term)}
                      className="px-3.5 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-300 hover:text-white text-xs font-bold transition-all cursor-pointer"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Randomized Trending Catalog block with Shuffle refresh controls */}
            {trendingTitles.length > 0 && (
              <div className="w-full space-y-4 pt-4">
                <div className="flex items-center justify-between px-2">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2 select-none">
                    <TrendingUp className="w-3.5 h-3.5 text-amber-400" />
                    <span>Trending Searches</span>
                  </h3>
                  <button 
                    onClick={loadRandomizedTrending}
                    className="text-[10px] text-slate-400 hover:text-white transition-all cursor-pointer font-bold flex items-center gap-1 bg-white/5 border border-white/10 px-2.5 py-1 rounded-full hover:bg-white/10"
                  >
                    <RefreshCw className="w-3 h-3 animate-pulse" />
                    <span>Shuffle List</span>
                  </button>
                </div>
                
                <div
                  ref={trendingNav.containerRef}
                  {...trendingNav.containerProps}
                  data-tv-group="grid"
                  role="list"
                  aria-label="Trending searches"
                  className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4"
                >
                  {trendingTitles.map((item, index) => (
                    <ContentCard
                      key={`trending_${item.id}`}
                      item={item}
                      variant="poster"
                      tabIndex={trendingNav.getItemTabIndex(index)}
                      onNavigate={(path) => {
                        onClose();
                        onNavigate(path);
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Dynamic Results Grid */}
        {query && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-400">
                {isLoading || resultsPolicy.isCheckingPolicy
                  ? 'Searching live catalog...'
                  : `Found ${filteredResults.length} title${filteredResults.length === 1 ? '' : 's'} for "${query}"`}
              </p>
            </div>

            {isLoading || resultsPolicy.isCheckingPolicy ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                {Array.from({ length: 10 }).map((_, i) => (
                  <CardSkeleton key={i} />
                ))}
              </div>
            ) : filteredResults.length > 0 ? (
              <div
                ref={resultsNav.containerRef}
                {...resultsNav.containerProps}
                data-tv-group="grid"
                role="list"
                aria-label="Search results"
                className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4"
              >
                {filteredResults.map((item, index) => (
                  <ContentCard
                    key={`search_${item.type}_${item.id}_${index}`}
                    item={item}
                    variant="poster"
                    tabIndex={resultsNav.getItemTabIndex(index)}
                    onNavigate={handleResultClick}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-16 max-w-md mx-auto space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-white/[0.05] border border-white/10 text-slate-400 flex items-center justify-center mx-auto shadow-lg">
                  <Search className="w-5 h-5" />
                </div>
                <h3 className="text-base font-black text-white">No results found for "{query}"</h3>
                <p className="text-xs text-slate-500 leading-relaxed font-medium">
                  Try checking for spelling errors, using fewer keywords, or searching by actor, director, or genre.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
};
export default SearchOverlay;
