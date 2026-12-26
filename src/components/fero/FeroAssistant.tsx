// ULTRA+ Fero Embedded Discovery Assistant
// Conversational AI grounded in user Taste Profile and real TMDB metadata (Movies, Series & Anime)

import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Send,
  Play,
  Check,
  Plus,
  Star,
  Tv,
  Compass,
  Zap,
  Flame,
  Clock,
  Award,
  Layers,
  ThumbsDown,
  RefreshCw,
  Bot,
  Loader2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { useUserData } from '../../context/UserDataContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useModal } from '../../context/ModalContext';
import { api } from '../../services/api';
import { FeroMode, FeroMessage, ContentItem } from '../../types/index';
import { getWatchPath } from '../../utils/mediaUrl';
import { useBackdropQuality, getOptimizedImageUrl } from '../../utils/performance';
import { FeroMarkdown } from './FeroMarkdown';

const FERO_MODES: { id: FeroMode; label: string; icon: React.ReactNode; desc: string }[] = [
  { id: 'tonight', label: "Tonight's Picks", icon: <Clock className="w-3.5 h-3.5" />, desc: 'Curated for this evening' },
  { id: 'weekend', label: 'Weekend Marathon', icon: <Flame className="w-3.5 h-3.5" />, desc: 'Epic cinema & binge-ready shows' },
  { id: 'quick_watch', label: 'Quick Watch (<95m)', icon: <Zap className="w-3.5 h-3.5" />, desc: 'Fast, high-impact stories' },
  { id: 'binge', label: 'Binge-Worthy Series', icon: <Tv className="w-3.5 h-3.5" />, desc: 'Hooked from episode one' },
  { id: 'hidden_gems', label: 'Hidden Gems', icon: <Compass className="w-3.5 h-3.5" />, desc: 'Overlooked masterworks' },
  { id: 'critically_acclaimed', label: 'Critically Acclaimed', icon: <Award className="w-3.5 h-3.5" />, desc: 'Prestige & festival winners' },
  { id: 'audience_favorites', label: 'Audience Favorites', icon: <Star className="w-3.5 h-3.5" />, desc: 'Worldwide crowd-pleasers' },
  { id: 'surprise_me', label: 'Surprise Me', icon: <Sparkles className="w-3.5 h-3.5" />, desc: 'Taste match + fresh discovery' },
  { id: 'like_favorites', label: 'Like My Favorites', icon: <Layers className="w-3.5 h-3.5" />, desc: 'Branches from your top ratings' },
  { id: 'different', label: 'Something Different', icon: <RefreshCw className="w-3.5 h-3.5" />, desc: 'Step outside your comfort genre' }
];

const QUICK_PROMPTS = [
  'Recommend must-watch movies, series & anime for me',
  'Dark psychological anime thriller with tight pacing',
  'Underrated 90s sci-fi film nobody talks about',
  'What do you know about my taste profile?',
  'Critically acclaimed hidden gem under 95 mins'
];

export const FeroAssistant: React.FC<{ onNavigate?: (path: string) => void }> = ({ onNavigate }) => {
  const { tasteProfile, isInMyList, addToMyList, removeFromMyList, rateContent, markNotInterested, getUserRating } =
    useUserData();
  const { user } = useAuth();
  const { resolvedMode } = useTheme();
  const isLight = resolvedMode === 'white' || resolvedMode === 'pearl';
  const { resolvedQuality } = useBackdropQuality();
  const { openQuickView } = useModal();

  const [prompt, setPrompt] = useState('');
  const [selectedMode, setSelectedMode] = useState<FeroMode | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [expandedThoughtId, setExpandedThoughtId] = useState<string | null>(null);

  const welcomeMessage = (name?: string): FeroMessage => ({
    id: 'welcome',
    sender: 'fero',
    text: name
      ? `Hello, ${name}! I'm Fero — your personal movie, series, and anime assistant. Ask me what to watch, try a discovery mode, or ask what I've learned about your taste profile.`
      : "Hello, I'm Fero — your personal movie, series, and anime assistant. Ask me what to watch, try a discovery mode, or ask what I've learned about your taste profile.",
    timestamp: new Date().toISOString(),
    suggestedPrompts: [
      'What should I watch tonight?',
      'What do you know about my taste?',
      'Surprise me with an anime or hidden gem'
    ]
  });

  const [messages, setMessages] = useState<FeroMessage[]>(() => [welcomeMessage(user?.name)]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleLogout = () => {
      setMessages([welcomeMessage()]);
      setPrompt('');
      setIsLoading(false);
    };
    window.addEventListener('ultra:logout', handleLogout);
    return () => window.removeEventListener('ultra:logout', handleLogout);
  }, []);

  useEffect(() => {
    setMessages([welcomeMessage(user?.name)]);
  }, [user?.id, user?.name]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleAsk = async (queryText: string, mode?: FeroMode) => {
    if (!queryText.trim() && !mode) return;
    const cleanPrompt = queryText.trim() || `Give me recommendations in ${mode} mode`;

    const userMsg: FeroMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text: cleanPrompt,
      timestamp: new Date().toISOString(),
      discoveryMode: mode
    };

    const history = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => {
        if (m.sender === 'user') return { role: 'user' as const, content: m.text };
        const recTitles = (m.recommendations || [])
          .slice(0, 8)
          .map((r) => `${r.item.title}${r.item.year ? ` (${r.item.year})` : ''}`);
        return {
          role: 'assistant' as const,
          content: recTitles.length > 0 ? `${m.text}\n[Recommended titles: ${recTitles.join(', ')}]` : m.text
        };
      });

    setMessages((prev) => [...prev, userMsg]);
    setPrompt('');
    setIsLoading(true);

    try {
      const response = await api.askFero({
        prompt: cleanPrompt,
        mode: mode || selectedMode || undefined,
        tasteProfile,
        conversationHistory: history
      });

      const feroMsg: FeroMessage = {
        id: `fero_${Date.now()}`,
        sender: 'fero',
        text: response.answerText,
        thought: response.thought,
        recommendations: response.recommendations,
        watchPlan: response.watchPlan,
        timestamp: new Date().toISOString(),
        suggestedPrompts: response.suggestedPrompts
      };

      setMessages((prev) => [...prev, feroMsg]);
    } catch {
      const fallbackMsg: FeroMessage = {
        id: `fero_${Date.now()}`,
        sender: 'fero',
        text: 'I ran into a temporary connection issue. Please try asking again.',
        timestamp: new Date().toISOString(),
        suggestedPrompts: ['What should I watch tonight?', 'Find a hidden gem']
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePlayItem = (item: ContentItem) => {
    const targetPath = getWatchPath(item);
    if (onNavigate) {
      onNavigate(targetPath);
    } else {
      window.location.hash = targetPath;
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Fero Overview Header */}
      <div
        className={`p-6 sm:p-7 rounded-3xl border space-y-5 ${
          isLight
            ? 'bg-[var(--ultra-surface-primary)] border-black/10 text-neutral-900 shadow-sm'
            : 'bg-[var(--ultra-surface-primary)] border-white/10 text-white'
        }`}
      >
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div
              className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
                isLight
                  ? 'bg-neutral-100 border-black/10 text-neutral-900'
                  : 'bg-white/[0.05] border-white/10 text-[var(--ultra-accent)]'
              }`}
            >
              <Bot className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <p className={`text-xs font-medium ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                ULTRA+ Movie, TV & Anime Assistant
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-balance">
                Ask Fero What to Watch
              </h2>
              <p className={`text-sm max-w-xl leading-relaxed ${isLight ? 'text-neutral-600' : 'text-slate-400'}`}>
                Grounded in verified TMDB metadata and your active ULTRA+ profile signals, watch history, and ratings.
              </p>
            </div>
          </div>

          <div
            className={`text-xs tabular-nums flex items-center gap-2 shrink-0 ${
              isLight ? 'text-neutral-600' : 'text-slate-400'
            }`}
          >
            <span>
              {tasteProfile.totalSignalsCount > 0
                ? `${tasteProfile.totalSignalsCount} taste signals`
                : 'Explore mode'}
            </span>
            {tasteProfile.favoriteGenres[0] && (
              <>
                <span aria-hidden="true">·</span>
                <span>Top: {tasteProfile.favoriteGenres[0].genreName}</span>
              </>
            )}
          </div>
        </div>

        {/* Discovery Modes Bar */}
        <div
          className={`pt-4 border-t space-y-2 ${
            isLight ? 'border-black/8' : 'border-white/[0.08]'
          }`}
        >
          <p className={`text-xs font-medium ${isLight ? 'text-neutral-500' : 'text-slate-400'}`}>
            Discovery Modes
          </p>
          <div className="flex flex-wrap gap-1.5">
            {FERO_MODES.map((mode) => {
              const active = selectedMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    const newMode = active ? null : mode.id;
                    setSelectedMode(newMode);
                    if (newMode) {
                      void handleAsk(`Find me recommendations in ${mode.label} mode`, newMode);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[var(--ultra-accent)] bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)]'
                      : isLight
                      ? 'border-black/10 bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                  title={mode.desc}
                >
                  {mode.icon}
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Conversation & Recommendations Feed */}
      <div className="space-y-6">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col space-y-3 ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-2xl p-4 sm:p-5 rounded-2xl border ${
                msg.sender === 'user'
                  ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] border-[var(--ultra-accent)] font-medium rounded-tr-sm'
                  : isLight
                  ? 'bg-[var(--ultra-surface-primary)] border-black/10 text-neutral-900 rounded-tl-sm'
                  : 'bg-[var(--ultra-surface-primary)] border-white/10 text-slate-100 rounded-tl-sm'
              }`}
            >
              {msg.sender === 'user' ? (
                <p className="text-sm whitespace-pre-wrap">{msg.text}</p>
              ) : (
                <FeroMarkdown content={msg.text} isLight={isLight} />
              )}

              {msg.thought && (
                <div className="mt-3 pt-2 border-t border-white/[0.06] text-xs">
                  <button
                    type="button"
                    onClick={() => setExpandedThoughtId(expandedThoughtId === msg.id ? null : msg.id)}
                    className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                      isLight ? 'text-neutral-500 hover:text-neutral-900' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {expandedThoughtId === msg.id ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                    <span>{expandedThoughtId === msg.id ? 'Hide reasoning notes' : 'View reasoning notes'}</span>
                  </button>
                  {expandedThoughtId === msg.id && (
                    <div
                      className={`mt-2 p-3 rounded-xl border text-xs leading-relaxed whitespace-pre-line ${
                        isLight
                          ? 'bg-neutral-50 border-black/10 text-neutral-700'
                          : 'bg-black/30 border-white/[0.07] text-slate-300'
                      }`}
                    >
                      {msg.thought}
                    </div>
                  )}
                </div>
              )}
            </div>

            {msg.recommendations && msg.recommendations.length > 0 && (
              <div className="w-full space-y-3 mt-1">
                <p
                  className={`text-xs font-semibold tabular-nums ${
                    isLight ? 'text-neutral-600' : 'text-slate-400'
                  }`}
                >
                  Verified Recommendations ({msg.recommendations.length})
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {msg.recommendations.map((rec, idx) => {
                    const item = rec.item;
                    const inList = isInMyList(item.id, item.type);
                    const userScore = getUserRating(item.id, item.type);
                    const imgSrc = getOptimizedImageUrl(
                      item.backdropPath || item.posterPath,
                      'backdrop',
                      resolvedQuality
                    );

                    return (
                      <div
                        key={`${item.type}_${item.id}_${idx}`}
                        className={`rounded-2xl border overflow-hidden flex flex-col transition-colors group ${
                          isLight
                            ? 'bg-[var(--ultra-surface-primary)] border-black/10 hover:border-black/25'
                            : 'bg-[var(--ultra-surface-primary)] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div
                          className="relative aspect-video bg-black/40 overflow-hidden cursor-pointer"
                          onClick={() => openQuickView(item)}
                        >
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={item.title}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 px-4 text-center">
                              {item.title}
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                          <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-[11px] font-medium text-white">
                            <span className="truncate">{rec.highlightTag || 'Fero Pick'}</span>
                            <span className="tabular-nums shrink-0">
                              {Math.round((rec.confidence || 0.85) * 100)}% match
                            </span>
                          </div>
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                          <div className="space-y-1.5">
                            <div
                              className={`flex items-center gap-1.5 text-xs tabular-nums ${
                                isLight ? 'text-neutral-600' : 'text-slate-400'
                              }`}
                            >
                              <span>{item.animeFormat || (item.type === 'tv' ? 'Series' : 'Movie')}</span>
                              {item.year && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{item.year}</span>
                                </>
                              )}
                            </div>
                            <h3
                              onClick={() => openQuickView(item)}
                              className="text-sm font-semibold line-clamp-1 hover:underline cursor-pointer"
                            >
                              {item.title}
                            </h3>
                            <p
                              className={`text-xs line-clamp-3 leading-relaxed ${
                                isLight ? 'text-neutral-700' : 'text-slate-300'
                              }`}
                            >
                              {rec.matchReason}
                            </p>
                          </div>

                          <div
                            className={`pt-2.5 border-t space-y-2.5 ${
                              isLight ? 'border-black/8' : 'border-white/[0.06]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <button
                                type="button"
                                onClick={() => handlePlayItem(item)}
                                className="flex-1 min-h-[34px] px-2.5 rounded-lg bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] hover:opacity-90 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Play className="w-3 h-3 fill-current" />
                                <span>Watch</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => (inList ? removeFromMyList(item.id, item.type) : addToMyList(item))}
                                className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                                  inList
                                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                                    : isLight
                                    ? 'border-black/10 bg-neutral-100 hover:bg-neutral-200 text-neutral-800'
                                    : 'border-white/10 bg-white/5 hover:bg-white/10 text-slate-300'
                                }`}
                              >
                                {inList ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                                <span>{inList ? 'Saved' : 'My List'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => openQuickView(item)}
                                className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap ${
                                  isLight
                                    ? 'border-black/10 bg-neutral-100 hover:bg-neutral-200 text-neutral-800'
                                    : 'border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white'
                                }`}
                              >
                                Details
                              </button>
                            </div>

                            <div className="flex items-center justify-between">
                              <span className="text-[11px] opacity-65 font-medium">Rate</span>
                              <div className="flex items-center gap-1">
                                {[2, 4, 6, 8, 10].map((starScore) => {
                                  const isRated = userScore !== undefined && userScore >= starScore;
                                  return (
                                    <button
                                      key={starScore}
                                      type="button"
                                      onClick={() => rateContent(item, starScore)}
                                      className={`p-0.5 hover:scale-110 transition-transform cursor-pointer ${
                                        isRated
                                          ? 'text-amber-400'
                                          : isLight
                                          ? 'text-neutral-300 hover:text-amber-500'
                                          : 'text-white/20 hover:text-amber-300'
                                      }`}
                                      title={`Rate ${starScore}/10`}
                                    >
                                      <Star className={`w-3.5 h-3.5 ${isRated ? 'fill-amber-400' : ''}`} />
                                    </button>
                                  );
                                })}
                              </div>
                              <button
                                type="button"
                                onClick={() => markNotInterested(item)}
                                className="p-1.5 rounded-lg hover:bg-rose-500/15 opacity-60 hover:opacity-100 hover:text-rose-400 cursor-pointer"
                                title="Not Interested"
                              >
                                <ThumbsDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {msg.suggestedPrompts && msg.suggestedPrompts.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {msg.suggestedPrompts.map((sug, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => void handleAsk(sug)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border-black/10'
                        : 'bg-white/[0.04] hover:bg-white/[0.09] text-slate-300 hover:text-white border-white/10'
                    }`}
                  >
                    {sug}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div
            className={`inline-flex items-center gap-3 px-4 py-3 rounded-2xl border text-xs font-medium ${
              isLight
                ? 'bg-[var(--ultra-surface-primary)] border-black/10 text-neutral-700'
                : 'bg-[var(--ultra-surface-primary)] border-white/10 text-slate-300'
            }`}
          >
            <Loader2 className="w-4 h-4 animate-spin text-[var(--ultra-accent)]" />
            <span>Fero is curating verified picks for your profile...</span>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Input Prompt Box */}
      <div
        className={`sticky bottom-4 z-20 space-y-2.5 p-3.5 rounded-2xl border backdrop-blur-xl shadow-xl ${
          isLight
            ? 'bg-[var(--ultra-surface-primary)]/95 border-black/10'
            : 'bg-[var(--ultra-surface-primary)]/95 border-white/10'
        }`}
      >
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {QUICK_PROMPTS.map((qp, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => void handleAsk(qp)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
                isLight
                  ? 'bg-neutral-100 hover:bg-neutral-200 text-neutral-700 border-black/8'
                  : 'bg-white/[0.04] hover:bg-white/[0.09] text-slate-300 hover:text-white border-white/8'
              }`}
            >
              {qp}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAsk(prompt);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask Fero about movies, TV series, or anime..."
            className={`flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none transition-colors ${
              isLight
                ? 'bg-neutral-50 border-black/10 focus:border-black/30 text-neutral-950 placeholder-neutral-500'
                : 'bg-white/[0.04] border-white/10 focus:border-white/30 text-white placeholder-slate-500'
            }`}
          />
          <button
            type="submit"
            disabled={!prompt.trim() || isLoading}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] hover:opacity-90 disabled:opacity-40 text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-opacity cursor-pointer shrink-0 whitespace-nowrap"
          >
            <span>Ask</span>
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
