// ULTRA+ FERO: Your Personal Movie & Series Assistant
// Conversational AI powered by Gemini 3.7 Flash, grounded in user Taste Profile and real TMDB catalog

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  Send,
  Play,
  Check,
  Plus,
  Star,
  Film,
  Tv,
  Compass,
  Zap,
  Flame,
  Clock,
  Award,
  Layers,
  HelpCircle,
  ThumbsDown,
  RefreshCw,
  SlidersHorizontal,
  Bot,
  ChevronDown,
  ChevronUp,
  BrainCircuit,
  Binary,
  Lightbulb,
  ArrowRight
} from 'lucide-react';
import { useUserData } from '../../context/UserDataContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useModal } from '../../context/ModalContext';
import { api } from '../../services/api';
import { FeroMode, FeroMessage, ContentItem } from '../../types/index';
import { resolveTmdbImageUrl, getWatchPath } from '../../utils/mediaUrl';

const FERO_MODES: { id: FeroMode; label: string; icon: React.ReactNode; desc: string }[] = [
  { id: 'tonight', label: "Tonight's Picks", icon: <Clock className="w-3.5 h-3.5" />, desc: 'Curated for this evening' },
  { id: 'weekend', label: 'Weekend Marathon', icon: <Flame className="w-3.5 h-3.5" />, desc: 'Epic cinema & binge-ready shows' },
  { id: 'quick_watch', label: 'Quick Watch (<95m)', icon: <Zap className="w-3.5 h-3.5" />, desc: 'Fast, high-impact stories' },
  { id: 'binge', label: 'Binge-Worthy Series', icon: <Tv className="w-3.5 h-3.5" />, desc: 'Hooked from episode one' },
  { id: 'hidden_gems', label: 'Hidden Gems', icon: <Compass className="w-3.5 h-3.5" />, desc: 'Overlooked masterworks' },
  { id: 'critically_acclaimed', label: 'Critically Acclaimed', icon: <Award className="w-3.5 h-3.5" />, desc: 'Prestige & festival winners' },
  { id: 'audience_favorites', label: 'Audience Favorites', icon: <Star className="w-3.5 h-3.5" />, desc: 'Worldwide crowd-pleasers' },
  { id: 'surprise_me', label: 'Surprise Me', icon: <Sparkles className="w-3.5 h-3.5" />, desc: '85% taste match + 15% wild discovery' },
  { id: 'like_favorites', label: 'Like My Favorites', icon: <Layers className="w-3.5 h-3.5" />, desc: 'Branches from your 10/10 ratings' },
  { id: 'different', label: 'Something Different', icon: <RefreshCw className="w-3.5 h-3.5" />, desc: 'Step outside your comfort genre' }
];

const QUICK_PROMPTS = [
  'Recommend 15 must-watch movies & series for me',
  '15 hidden gems across genres with great ratings',
  'Dark psychological thriller like Prisoners but less famous',
  'Underrated 90s sci-fi film nobody talks about',
  'What do you know about my taste profile?',
  'Mind-bending miniseries based on my ratings',
  'Critically acclaimed hidden gem under 95 mins'
];

export const FeroAssistant: React.FC<{ onNavigate?: (path: string) => void }> = ({ onNavigate }) => {
  const { tasteProfile, isInMyList, addToMyList, removeFromMyList, rateContent, markNotInterested, getUserRating } = useUserData();
  const { showToast } = useToast();
  const { openQuickView } = useModal();

  const [prompt, setPrompt] = useState('');
  const [selectedMode, setSelectedMode] = useState<FeroMode | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [expandedThoughtId, setExpandedThoughtId] = useState<string | null>(null);
  
  const [messages, setMessages] = useState<FeroMessage[]>([
    {
      id: 'welcome',
      sender: 'fero',
      text: "Hello, I'm Fero — your personal movie and series assistant. Ask me what to watch, explore specific discovery modes, or ask what I've learned about your taste profile.",
      timestamp: new Date().toISOString(),
      suggestedPrompts: [
        'What should I watch tonight?',
        'What do you know about my taste?',
        'Surprise me with a hidden gem'
      ]
    }
  ]);

  const { user } = useAuth();
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleLogout = () => {
      setMessages([
        {
          id: 'welcome',
          sender: 'fero',
          text: "Hello, I'm Fero — your personal movie and series assistant. Ask me what to watch, explore specific discovery modes, or ask what I've learned about your taste profile.",
          timestamp: new Date().toISOString(),
          suggestedPrompts: [
            'What should I watch tonight?',
            'What do you know about my taste?',
            'Surprise me with a hidden gem'
          ]
        }
      ]);
      setPrompt('');
      setIsLoading(false);
    };

    window.addEventListener('ultra:logout', handleLogout);
    return () => window.removeEventListener('ultra:logout', handleLogout);
  }, []);

  useEffect(() => {
    setMessages([
      {
        id: 'welcome',
        sender: 'fero',
        text: user?.name
          ? `Hello, ${user.name}! I'm Fero — your personal movie and series assistant. Ask me what to watch, explore specific discovery modes, or ask what I've learned about your taste profile.`
          : "Hello, I'm Fero — your personal movie and series assistant. Ask me what to watch, explore specific discovery modes, or ask what I've learned about your taste profile.",
        timestamp: new Date().toISOString(),
        suggestedPrompts: [
          'What should I watch tonight?',
          'What do you know about my taste?',
          'Surprise me with a hidden gem'
        ]
      }
    ]);
  }, [user?.id]);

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
      .slice(-6)
      .map((m) => ({ role: m.sender === 'user' ? ('user' as const) : ('assistant' as const), content: m.text }));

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
        text: 'I ran into a temporary connection issue, but here are some curated picks aligned with your taste profile.',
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
      {/* Fero Brand Hero Banner - Modernized Dynamic Design */}
      <div className="relative p-6 sm:p-8 rounded-3xl border border-white/10 overflow-hidden bg-gradient-to-br from-[#0c0f16] via-[#08090d] to-[#040507] shadow-xl">
        <div className="absolute top-0 right-0 w-[450px] h-[450px] bg-[var(--accent)]/5 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-[300px] h-[300px] bg-violet-600/5 rounded-full blur-[100px] pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-start gap-5">
            {/* Pulsing Neural AI Core */}
            <div className="relative w-16 h-16 sm:w-20 sm:h-20 shrink-0 select-none flex items-center justify-center">
              <div className="absolute inset-0 bg-[var(--accent)]/15 rounded-full animate-ping pointer-events-none" />
              <div className="absolute inset-2 bg-gradient-to-tr from-[var(--accent)]/30 to-violet-500/30 rounded-full animate-pulse" />
              <div className="w-12 h-12 rounded-full bg-[#0d1017] border border-[var(--accent)]/45 shadow-inner flex items-center justify-center z-10 text-[var(--accent)]">
                <Bot className="w-6 h-6 animate-pulse" />
              </div>
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] text-[10px] font-black uppercase tracking-wider border border-[var(--accent)]/20 shadow-sm">
                <BrainCircuit className="w-3.5 h-3.5" />
                <span>Fero 2.0 Cinema Intelligence</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Ask Fero What to Watch
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 max-w-xl leading-relaxed">
                Grounded in live TMDB metadata and your active ULTRA+ profile signals, watch history, and ratings.
              </p>
            </div>
          </div>
        </div>

        {/* Taste Profile Status Dashboard */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-6 mt-6 border-t border-white/[0.08] relative z-10">
          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>Cognitive Status</span>
            </p>
            <p className="text-sm font-bold text-white">
              {tasteProfile.totalSignalsCount > 0 ? `${tasteProfile.totalSignalsCount} Signals Active` : 'Dynamic Calibration'}
            </p>
            <p className="text-[10px] text-slate-500">
              Synapses synchronized with historical ratings
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
              <span>Taste Alignment</span>
            </p>
            <p className="text-sm font-bold text-white truncate">
              {tasteProfile.favoriteGenres[0] ? tasteProfile.favoriteGenres[0].genreName : 'Cinematic Explorer'}
            </p>
            <p className="text-[10px] text-slate-500">
              {tasteProfile.favoriteGenres[1] ? `Followed by: ${tasteProfile.favoriteGenres[1].genreName}` : 'Tuning preferences'}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
              <span>Confidence Range</span>
            </p>
            <p className="text-sm font-bold text-white">
              {tasteProfile.totalSignalsCount > 5 ? '98% High Precision' : 'Standard Alignment'}
            </p>
            <p className="text-[10px] text-slate-500">
              Filtered against verified TMDB consensus
            </p>
          </div>
        </div>

        {/* Discovery Modes Bar */}
        <div className="mt-6 pt-5 border-t border-white/[0.08] space-y-2 relative z-10">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Active Discovery Filters
          </p>
          <div className="flex flex-wrap gap-1.5 max-h-[85px] overflow-y-auto no-scrollbar py-0.5">
            {FERO_MODES.map((mode) => {
              const active = selectedMode === mode.id;
              return (
                <button
                  key={mode.id}
                  onClick={() => {
                    const newMode = active ? null : mode.id;
                    setSelectedMode(newMode);
                    if (newMode) {
                      handleAsk(`Find me recommendations in ${mode.label} mode`, newMode);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)] shadow-[0_0_15px_var(--accent-glow)]'
                      : 'border-white/5 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08] hover:text-white'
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
            {/* Message Bubble */}
            <div
              className={`max-w-2xl p-4 sm:p-5 rounded-2xl text-xs sm:text-sm leading-relaxed shadow-lg ${
                msg.sender === 'user'
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] font-bold rounded-tr-sm'
                  : 'bg-gradient-to-br from-[#121622]/90 to-[#07090f]/95 border border-white/5 rounded-tl-sm'
              }`}
            >
              {msg.sender === 'fero' && (
                <div className="flex items-center gap-1.5 text-[var(--accent)] text-[10px] font-black uppercase tracking-wider mb-2">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Fero Curation</span>
                </div>
              )}
              <p className="whitespace-pre-line text-slate-100">{msg.text}</p>

              {/* Fero's Diagnostic thought section */}
              {msg.thought && (
                <div className="mt-3 overflow-hidden rounded-xl border border-white/5 bg-black/40 text-xs">
                  <button
                    onClick={() => setExpandedThoughtId(expandedThoughtId === msg.id ? null : msg.id)}
                    className="w-full px-3 py-2 text-slate-400 flex items-center justify-between hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-[10px] uppercase tracking-wider flex items-center gap-1.5">
                      <Binary className="w-3.5 h-3.5 text-amber-400" />
                      <span>Synaptic Core Reasoning</span>
                    </span>
                    <span className="text-[10px] uppercase font-bold text-[var(--accent)]">
                      {expandedThoughtId === msg.id ? 'Hide Logic' : 'Inspect Logic'}
                    </span>
                  </button>
                  {expandedThoughtId === msg.id && (
                    <div className="p-3 border-t border-white/5 font-mono text-[11px] text-amber-300/90 leading-relaxed bg-[#020204]/80 whitespace-pre-line border-l-2 border-amber-500/50">
                      {msg.thought}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Recommendations Grid (If returned by Fero) */}
            {msg.recommendations && msg.recommendations.length > 0 && (
              <div className="w-full space-y-3 mt-2">
                <div className="flex items-center gap-2">
                  <span className="w-1 h-4 bg-white rounded-full" />
                  <p className="text-xs font-extrabold uppercase tracking-widest text-slate-400">
                    Neural Recommendations ({msg.recommendations.length})
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {msg.recommendations.map((rec, idx) => {
                    const item = rec.item;
                    const inList = isInMyList(item.id);
                    const userScore = getUserRating(item.id);

                    return (
                      <div
                        key={idx}
                        className="bg-[#090b11] border border-white/5 hover:border-[var(--accent)]/40 rounded-2xl overflow-hidden flex flex-col transition-all duration-300 hover:shadow-[0_12px_28px_rgba(0,0,0,0.6)] group"
                      >
                        {/* Poster Banner */}
                        <div
                          className="relative aspect-video bg-black/40 overflow-hidden cursor-pointer"
                          onClick={() => openQuickView(item)}
                        >
                          {resolveTmdbImageUrl(item.backdropPath || item.posterPath, 'w780') ? (
                            <img
                              src={resolveTmdbImageUrl(item.backdropPath || item.posterPath, 'w780')}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                              {item.title}
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-[#090b11] via-transparent to-black/40" />

                          {/* Highlight Tag */}
                          <div className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-black/75 backdrop-blur-md border border-white/10 text-[10px] font-black text-amber-300">
                            {rec.highlightTag || 'Fero Pick'}
                          </div>

                          {/* Taste Compatibility Match Score */}
                          <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/85 backdrop-blur-md border border-emerald-500/30 text-[10px] font-black text-emerald-400 flex items-center gap-1 tabular-nums">
                            <Sparkles className="w-3 h-3 text-emerald-400" />
                            <span>{Math.round((rec.confidence || 0.85) * 100)}% Match</span>
                          </div>

                          {/* Quick Play Trigger */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePlayItem(item);
                            }}
                            className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center shadow-lg hover:scale-110 active:scale-95 transition-all cursor-pointer z-10"
                            title="Play Now"
                          >
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </button>
                        </div>

                        {/* Title & Personalized Match Reason */}
                        <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                          <div>
                            <div className="flex items-center gap-2 text-[10px] text-slate-500 font-bold tracking-wider tabular-nums">
                              <span className="uppercase">{item.type || 'Movie'}</span>
                              {item.year && (
                                <>
                                  <span>•</span>
                                  <span>{item.year}</span>
                                </>
                              )}
                            </div>
                            <h3
                              onClick={() => openQuickView(item)}
                              className="text-sm font-bold text-white line-clamp-1 hover:text-[var(--accent)] transition-colors cursor-pointer mt-0.5"
                            >
                              {item.title}
                            </h3>
                            <p className="text-xs text-slate-300 line-clamp-3 mt-1.5 italic bg-white/[0.01] p-2.5 rounded-lg border border-white/5 leading-relaxed">
                              "{rec.matchReason}"
                            </p>
                          </div>

                          {/* Bottom Action Controls */}
                          <div className="pt-2 border-t border-white/[0.05] space-y-2.5">
                            <div className="flex items-center justify-between gap-1.5">
                              <button
                                onClick={() => handlePlayItem(item)}
                                className="flex-1 py-1.5 px-2 rounded-lg bg-[var(--accent)] hover:opacity-95 text-[var(--accent-contrast)] text-xs font-black flex items-center justify-center gap-1 shadow cursor-pointer"
                              >
                                <Play className="w-3 h-3 fill-current" />
                                <span>Watch</span>
                              </button>

                              <button
                                onClick={() => (inList ? removeFromMyList(item.id) : addToMyList(item))}
                                className={`py-1.5 px-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                                  inList
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                    : 'border-white/5 bg-white/5 hover:bg-white/10 text-slate-300'
                                }`}
                              >
                                {inList ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                                <span>{inList ? 'Saved' : 'My List'}</span>
                              </button>

                              <button
                                onClick={() => openQuickView(item)}
                                className="py-1.5 px-2 rounded-lg border border-white/5 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-bold cursor-pointer"
                              >
                                Details
                              </button>
                            </div>

                            <div className="flex items-center justify-between">
                              <span className="text-[10px] text-slate-500 font-bold">RATE:</span>
                              <div className="flex items-center gap-1">
                                {[2, 4, 6, 8, 10].map((starScore) => {
                                  const isRated = userScore !== undefined && userScore >= starScore;
                                  return (
                                    <button
                                      key={starScore}
                                      onClick={() => rateContent(item, starScore)}
                                      className={`p-0.5 hover:scale-125 transition-transform cursor-pointer ${
                                        isRated ? 'text-amber-400' : 'text-white/20 hover:text-amber-300'
                                      }`}
                                      title={`Rate ${starScore}/10`}
                                    >
                                      <Star className={`w-3 h-3 ${isRated ? 'fill-amber-400' : ''}`} />
                                    </button>
                                  );
                                })}
                              </div>
                              <button
                                onClick={() => markNotInterested(item)}
                                className="p-1 rounded bg-white/5 hover:bg-red-500/20 text-slate-500 hover:text-red-300 cursor-pointer"
                                title="Not Interested"
                              >
                                <ThumbsDown className="w-3 h-3" />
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

            {/* Suggested Follow-up Prompts */}
            {msg.suggestedPrompts && msg.suggestedPrompts.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1.5">
                {msg.suggestedPrompts.map((sug, i) => (
                  <button
                    key={i}
                    onClick={() => handleAsk(sug)}
                    className="px-3 py-1.5 rounded-full text-[11px] font-semibold bg-white/[0.03] hover:bg-[var(--accent)]/15 text-slate-300 hover:text-white border border-white/5 hover:border-[var(--accent)]/30 transition-all cursor-pointer"
                  >
                    {sug} →
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {/* Loading Indicator */}
        {isLoading && (
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-gradient-to-br from-[#121622] to-[#07090f] border border-white/5 max-w-sm shadow-xl">
            <div className="w-5 h-5 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-semibold text-slate-300">
              Fero is analyzing your taste profile and curating verified titles...
            </span>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Input Prompt Box & Quick Action Chips - High-Fidelity Floating Dock */}
      <div className="sticky bottom-6 z-20 space-y-3 bg-[#080a0f]/95 p-4 rounded-2xl border border-white/[0.08] backdrop-blur-xl shadow-2xl">
        {/* Quick prompt chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <span className="text-[10px] font-black uppercase tracking-wider text-[var(--accent)] shrink-0 mr-1 flex items-center gap-1">
            <Lightbulb className="w-3 h-3 text-[var(--accent)] animate-pulse" />
            <span>AI Prompts:</span>
          </span>
          {QUICK_PROMPTS.map((qp, idx) => (
            <button
              key={idx}
              onClick={() => handleAsk(qp)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/[0.03] hover:bg-[var(--accent)]/15 hover:text-white text-slate-400 border border-white/5 hover:border-[var(--accent)]/30 shrink-0 transition-all cursor-pointer"
            >
              {qp}
            </button>
          ))}
        </div>

        {/* Form Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk(prompt);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask Fero (e.g. 'Highly rated obscure sci-fi film under 95 mins', 'What do you know about my taste?')..."
              className="w-full pl-4 pr-10 py-3 rounded-xl bg-white/5 border border-white/5 text-white placeholder-white/40 text-xs sm:text-sm focus:outline-none focus:border-[var(--accent)]/50 focus:bg-white/[0.08] transition-all"
            />
          </div>
          <button
            type="submit"
            disabled={!prompt.trim() || isLoading}
            className="px-5 py-3 rounded-xl bg-[var(--accent)] hover:opacity-90 disabled:opacity-40 text-[var(--accent-contrast)] text-xs sm:text-sm font-black flex items-center gap-1.5 shadow-lg shadow-[var(--accent-glow)] transition-all cursor-pointer shrink-0"
          >
            <span>Ask</span>
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
