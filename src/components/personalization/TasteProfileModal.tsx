// ULTRA+ Personal Taste Profile Inspection & Analytics Modal 2.0
// Features explicit taste statement input, AI long-term memory view, audit trail, format balance, and transparent calibration.

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  X,
  PieChart,
  Film,
  Tv,
  Clock,
  ThumbsDown,
  RotateCcw,
  CheckCircle2,
  Sliders,
  TrendingUp,
  Award,
  Brain,
  Send,
  Activity,
  History,
  ShieldCheck,
  Zap,
  Globe,
  Layers
} from 'lucide-react';
import { useUserData } from '../../context/UserDataContext';
import { useAuth } from '../../context/AuthContext';

interface TasteProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenOnboarding?: () => void;
}

export const TasteProfileModal: React.FC<TasteProfileModalProps> = ({ isOpen, onClose, onOpenOnboarding }) => {
  const {
    tasteProfile,
    personalizationMemory,
    auditLogs,
    resetPersonalization,
    personalizationSettings,
    updatePersonalizationSettings,
    submitExplicitPreference,
    loadAuditLogs
  } = useUserData();
  const { activeProfile } = useAuth();

  const [activeTab, setActiveTab] = useState<'overview' | 'memory' | 'settings' | 'audit'>('overview');
  const [tasteStatement, setTasteStatement] = useState('');
  const [submittingStatement, setSubmittingStatement] = useState(false);

  useEffect(() => {
    if (isOpen && activeTab === 'audit') {
      loadAuditLogs();
    }
  }, [isOpen, activeTab, loadAuditLogs]);

  if (!isOpen) return null;

  const handleStatementSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tasteStatement.trim()) return;
    setSubmittingStatement(true);
    try {
      await submitExplicitPreference(tasteStatement);
      setTasteStatement('');
    } catch {
      // toast is handled in submitExplicitPreference
    } finally {
      setSubmittingStatement(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Taste Profile and AI Intelligence"
      data-tv-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
    >
      <div className="bg-[#101218] border border-white/[0.08] rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-6 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/30 flex items-center justify-center text-[var(--accent)]">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                {activeProfile?.name || 'Your'} Taste Profile & AI Intelligence
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--accent)]/20 text-[var(--accent)] font-semibold border border-[var(--accent)]/30">
                  Personalization 2.0
                </span>
              </h2>
              <p className="text-xs text-white/50">
                Transparent multi-signal preference intelligence powered by your real behavior and explicit guidance.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            data-tv-modal-close="true"
            aria-label="Close taste profile"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-6 border-b border-white/[0.08] flex items-center gap-2 bg-[#0c0e13] overflow-x-auto">
          {[
            { id: 'overview', label: 'Overview & Affinities', icon: PieChart },
            { id: 'memory', label: 'AI Taste Memory', icon: Brain },
            { id: 'settings', label: 'Tuning & Variety', icon: Sliders },
            { id: 'audit', label: 'Audit Trail', icon: Activity }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-3 px-3.5 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'border-[var(--accent)] text-white'
                    : 'border-transparent text-white/50 hover:text-white/80'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[var(--accent)]' : ''}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* TAB 1: OVERVIEW & AFFINITIES */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Natural Language Explicit Statement Box */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-[var(--accent)]/10 via-white/[0.02] to-transparent border border-[var(--accent)]/25 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[var(--accent)] text-xs font-bold uppercase tracking-wider">
                    <Sparkles className="w-4 h-4" />
                    <span>Direct Taste Guidance</span>
                  </div>
                  <span className="text-[10px] text-white/40">AI-analyzed into structured signals</span>
                </div>
                <form onSubmit={handleStatementSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={tasteStatement}
                    onChange={(e) => setTasteStatement(e.target.value)}
                    placeholder='E.g. "I love dark neo-noir thrillers with synthwave scores, avoid slapstick humor"'
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/10 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[var(--accent)] transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={submittingStatement || !tasteStatement.trim()}
                    className="px-4 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-bold flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 transition-all cursor-pointer shrink-0"
                  >
                    {submittingStatement ? (
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>Refine Taste</span>
                  </button>
                </form>
              </div>

              {/* AI Taste Summary statement */}
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[var(--accent)] text-xs font-bold uppercase tracking-wider">
                  <Award className="w-4 h-4" />
                  <span>Computed Taste Summary</span>
                </div>
                <p className="text-sm font-medium text-white/90 leading-relaxed">
                  "{personalizationMemory?.summaryStatement || tasteProfile.tasteSummaryText}"
                </p>
              </div>

              {/* Top Genre Affinities & Key Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white/70 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[var(--accent)]" />
                    Top Genre Affinities
                  </h3>
                  {tasteProfile.favoriteGenres.length > 0 ? (
                    <div className="space-y-2.5">
                      {tasteProfile.favoriteGenres.slice(0, 5).map((fg) => {
                        const maxScore = tasteProfile.favoriteGenres[0]?.score || 1;
                        const pct = Math.min(100, Math.max(15, Math.round((fg.score / maxScore) * 100)));
                        return (
                          <div key={fg.genreId} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-white">{fg.genreName}</span>
                              <span className="text-white/50 font-mono text-[10px]">
                                +{fg.score} pts
                              </span>
                            </div>
                            <div className="w-full bg-white/10 rounded-full h-1.5 overflow-hidden">
                              <div
                                className="bg-[var(--accent)] h-full rounded-full transition-all duration-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-white/40 italic p-3 rounded-xl bg-white/[0.02] border border-white/5">
                      No genre affinities recorded yet.
                    </p>
                  )}
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white/70 flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[var(--accent)]" />
                    Active Style & Narrative Vectors
                  </h3>
                  {tasteProfile.subgenreAffinities && tasteProfile.subgenreAffinities.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {tasteProfile.subgenreAffinities.slice(0, 8).map((sg) => (
                        <span
                          key={sg.id}
                          className="text-xs px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-white/90 flex items-center gap-1.5"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                          <span>{sg.name}</span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-white/40 italic p-3 rounded-xl bg-white/[0.02] border border-white/5">
                      Subgenres will calibrate as watch history grows.
                    </p>
                  )}
                </div>
              </div>

              {/* Key Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-1">
                  <div className="flex items-center gap-1.5 text-white/40 text-[11px]">
                    <Film className="w-3.5 h-3.5" />
                    <span>Format Ratio</span>
                  </div>
                  <p className="text-base font-bold text-white tabular-nums">
                    {tasteProfile.formatBreakdown
                      ? `${Math.round(tasteProfile.formatBreakdown.movieShare * 100)}% / ${Math.round(tasteProfile.formatBreakdown.tvShare * 100)}%`
                      : `${Math.round(tasteProfile.preferredMediaTypes.movieRatio * 100)}% / ${Math.round(tasteProfile.preferredMediaTypes.tvRatio * 100)}%`}
                  </p>
                  <p className="text-[10px] text-white/40">
                    Films / Series {tasteProfile.formatBreakdown && tasteProfile.formatBreakdown.animeAffinityScore > 0 ? `(${tasteProfile.formatBreakdown.animeAffinityScore}% Anime)` : ''}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-1">
                  <div className="flex items-center gap-1.5 text-white/40 text-[11px]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Completion Rate</span>
                  </div>
                  <p className="text-base font-bold text-white tabular-nums">
                    {tasteProfile.completionRate}%
                  </p>
                  <p className="text-[10px] text-white/40">Watched titles finished</p>
                </div>

                <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-1">
                  <div className="flex items-center gap-1.5 text-white/40 text-[11px]">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Primary Era</span>
                  </div>
                  <p className="text-base font-bold text-white">
                    {tasteProfile.preferredDecades[0]?.decade || 'Modern 2020s'}
                  </p>
                  <p className="text-[10px] text-white/40">Top historical era</p>
                </div>

                <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-1">
                  <div className="flex items-center gap-1.5 text-white/40 text-[11px]">
                    <ThumbsDown className="w-3.5 h-3.5" />
                    <span>Disliked / Excluded</span>
                  </div>
                  <p className="text-base font-bold text-white tabular-nums">
                    {tasteProfile.notInterestedTitles.length + tasteProfile.dislikedTitles.length}
                  </p>
                  <p className="text-[10px] text-white/40">Filtered out</p>
                </div>
              </div>

              {/* Unified Entertainment Mix, Interest Clusters & Language Affinities */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white/80 flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Active Interest Clusters</span>
                  </h4>
                  {tasteProfile.interestClusters && tasteProfile.interestClusters.length > 0 ? (
                    <div className="space-y-2.5">
                      {tasteProfile.interestClusters.slice(0, 4).map((cluster) => (
                        <div key={cluster.id} className="p-2.5 rounded-lg bg-white/[0.03] border border-white/5 space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-white">{cluster.label}</span>
                            <span className="text-[10px] font-mono text-[var(--accent)] tabular-nums">
                              {Math.round(cluster.weight > 1 ? cluster.weight : cluster.weight * 100)}%
                            </span>
                          </div>
                          {cluster.anchorTitles.length > 0 && (
                            <p className="text-[11px] text-white/50 truncate">
                              Anchored by {cluster.anchorTitles.slice(0, 2).join(', ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-white/40 italic">
                      Watch or rate titles across genres to map distinct taste clusters.
                    </p>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white/80 flex items-center gap-2">
                    <Globe className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Unified Formats &amp; Languages</span>
                  </h4>
                  {tasteProfile.formatBreakdown && (
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 rounded-lg bg-black/30 border border-white/5">
                        <span className="text-xs font-bold text-white tabular-nums">{Math.round(tasteProfile.formatBreakdown.movieShare * 100)}%</span>
                        <span className="block text-[10px] text-white/40">Movies</span>
                      </div>
                      <div className="p-2 rounded-lg bg-black/30 border border-white/5">
                        <span className="text-xs font-bold text-white tabular-nums">{Math.round(tasteProfile.formatBreakdown.tvShare * 100)}%</span>
                        <span className="block text-[10px] text-white/40">Series</span>
                      </div>
                      <div className="p-2 rounded-lg bg-black/30 border border-white/5">
                        <span className="text-xs font-bold text-[var(--accent)] tabular-nums">{tasteProfile.formatBreakdown.animeAffinityScore}%</span>
                        <span className="block text-[10px] text-white/40">Anime Affinity</span>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(tasteProfile.weightedLanguages || []).slice(0, 5).map((lang) => (
                      <span
                        key={lang.language}
                        className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-xs text-white/85 tabular-nums"
                      >
                        {lang.label} · {lang.weight}%
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: AI TASTE MEMORY */}
          {activeTab === 'memory' && (
            <div className="space-y-6">
              <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                    Long-Term Validated Memory Store
                  </h4>
                  <p className="text-xs text-white/60 leading-relaxed">
                    AI suggestions are validated against verified metadata and repeated user behaviors. Confidence scores decay naturally over time unless reinforced.
                  </p>
                </div>
              </div>

              {/* Memory Dimensions Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Themes */}
                <div className="p-4 rounded-xl bg-[#141720] border border-white/10 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white flex items-center justify-between">
                    <span>Preferred Themes</span>
                    <span className="text-[10px] text-[var(--accent)] font-mono">
                      {personalizationMemory?.preferredThemes?.length || 0} active
                    </span>
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {personalizationMemory?.preferredThemes && personalizationMemory.preferredThemes.length > 0 ? (
                      personalizationMemory.preferredThemes.map((theme, i) => (
                        <span key={i} className="px-2.5 py-1 rounded-lg bg-[var(--accent)]/10 text-[var(--accent)] border border-[var(--accent)]/20 text-xs font-medium">
                          {theme}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-white/40 italic">No strong themes inferred yet</span>
                    )}
                  </div>
                </div>

                {/* Narrative Styles */}
                <div className="p-4 rounded-xl bg-[#141720] border border-white/10 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white flex items-center justify-between">
                    <span>Narrative & Tone Preferences</span>
                    <span className="text-[10px] text-[var(--accent)] font-mono">
                      {personalizationMemory?.narrativeStyles?.length || 0} active
                    </span>
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {personalizationMemory?.narrativeStyles && personalizationMemory.narrativeStyles.length > 0 ? (
                      personalizationMemory.narrativeStyles.map((style, i) => (
                        <span key={i} className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-300 border border-blue-500/20 text-xs font-medium">
                          {style}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-white/40 italic">Narrative styles calibrating</span>
                    )}
                  </div>
                </div>

                {/* Pacing & Atmospheric Preferences */}
                <div className="p-4 rounded-xl bg-[#141720] border border-white/10 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white flex items-center justify-between">
                    <span>Pacing & Atmosphere</span>
                    <span className="text-[10px] text-[var(--accent)] font-mono">
                      {personalizationMemory?.audioAtmospheres?.length || 0} active
                    </span>
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {personalizationMemory?.pacingPreferences?.map((p, i) => (
                      <span key={`p-${i}`} className="px-2.5 py-1 rounded-lg bg-purple-500/10 text-purple-300 border border-purple-500/20 text-xs font-medium">
                        Pace: {p}
                      </span>
                    ))}
                    {personalizationMemory?.audioAtmospheres?.map((a, i) => (
                      <span key={`a-${i}`} className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20 text-xs font-medium">
                        Audio: {a}
                      </span>
                    ))}
                    {(!personalizationMemory?.pacingPreferences?.length && !personalizationMemory?.audioAtmospheres?.length) && (
                      <span className="text-xs text-white/40 italic">Atmospheric vectors initializing</span>
                    )}
                  </div>
                </div>

                {/* Negative Constraints / Disliked Tropes */}
                <div className="p-4 rounded-xl bg-[#141720] border border-white/10 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white flex items-center justify-between">
                    <span>Negative Constraints & Disliked Tropes</span>
                    <span className="text-[10px] text-red-400 font-mono">
                      {personalizationMemory?.dislikedTropes?.length || 0} suppressed
                    </span>
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {personalizationMemory?.dislikedTropes && personalizationMemory.dislikedTropes.length > 0 ? (
                      personalizationMemory.dislikedTropes.map((trope, i) => (
                        <span key={i} className="px-2.5 py-1 rounded-lg bg-red-500/10 text-red-300 border border-red-500/20 text-xs font-medium">
                          ✕ {trope}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-white/40 italic">No negative constraints active</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Behavior Patterns & Contradictions */}
              {personalizationMemory?.behaviorPatterns && (
                <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white/80 flex items-center justify-between">
                    <span>Detected Viewing Behaviors & Multi-Signal Dynamics</span>
                    <span className="text-[10px] text-white/40">Real-time inference</span>
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="text-[10px] text-white/40 block">Completion Rate</span>
                      <span className="text-sm font-bold text-white tabular-nums">
                        {Math.min(
                          100,
                          Math.round(
                            (personalizationMemory.behaviorPatterns.completionRate ?? 100) > 1
                              ? personalizationMemory.behaviorPatterns.completionRate ?? 100
                              : (personalizationMemory.behaviorPatterns.completionRate ?? 1) * 100
                          )
                        )}%
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="text-[10px] text-white/40 block">Rewatches</span>
                      <span className="text-sm font-bold text-white">
                        {personalizationMemory.behaviorPatterns.rewatchCount || 0} titles
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="text-[10px] text-white/40 block">Binge Average</span>
                      <span className="text-sm font-bold text-white">
                        {personalizationMemory.behaviorPatterns.bingeEpisodesAvg || 1} eps/session
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black/40 border border-white/5">
                      <span className="text-[10px] text-white/40 block">Peak Viewing</span>
                      <span className="text-sm font-bold text-white capitalize">
                        {personalizationMemory.behaviorPatterns.dominantWatchHour || 'Evening (8PM-11PM)'}
                      </span>
                    </div>
                  </div>

                  {personalizationMemory.behaviorPatterns.contradictions && personalizationMemory.behaviorPatterns.contradictions.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      <p className="text-[11px] font-bold text-amber-400/90 uppercase tracking-wider">
                        Observed Contradiction Dampeners
                      </p>
                      {personalizationMemory.behaviorPatterns.contradictions.map((c) => (
                        <div key={c.id} className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200 flex items-center justify-between">
                          <span>{c.description}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                            {c.dimension}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SETTINGS & VARIETY */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              {/* Format Variety Tuning */}
              <div className="p-5 rounded-2xl bg-[#161822] border border-white/[0.06] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-[var(--accent)]" />
                      Format Variety & Tuning Strategy
                    </h4>
                    <p className="text-xs text-white/40 mt-0.5">
                      Configure how ULTRA+ balances Movies and Series in your personalized hubs.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                  {[
                    {
                      id: 'auto',
                      label: 'Auto Balance',
                      desc: 'Respect learned watch history formats',
                      icon: Sparkles
                    },
                    {
                      id: 'movies',
                      label: 'Favor Movies',
                      desc: 'Prioritize feature-length cinematic work',
                      icon: Film
                    },
                    {
                      id: 'series',
                      label: 'Favor TV Series',
                      desc: 'Prioritize multi-episode story arcs',
                      icon: Tv
                    },
                    {
                      id: 'cross-format',
                      label: 'Cross-Format',
                      desc: 'Anti-fatigue format switching suggestions',
                      icon: RotateCcw
                    }
                  ].map((strategy) => {
                    const Icon = strategy.icon;
                    const isSelected = (personalizationSettings?.preferredVarietyMix || 'auto') === strategy.id;
                    return (
                      <button
                        key={strategy.id}
                        onClick={() => updatePersonalizationSettings({ preferredVarietyMix: strategy.id as any })}
                        className={`p-3 rounded-xl border text-left flex flex-col justify-between h-24 transition-all duration-200 cursor-pointer active:scale-95 ${
                          isSelected
                            ? 'bg-[var(--accent)]/10 border-[var(--accent)] text-white shadow-[0_0_12px_rgba(var(--accent-rgb),0.15)]'
                            : 'bg-white/[0.02] border-white/5 text-white/70 hover:bg-white/5 hover:border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <Icon className={`w-4 h-4 ${isSelected ? 'text-[var(--accent)]' : 'text-white/40'}`} />
                          <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            isSelected ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-white/25'
                          }`}>
                            {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-contrast)]" />}
                          </div>
                        </div>
                        <div>
                          <p className="text-[11px] font-bold block">{strategy.label}</p>
                          <p className="text-[9px] text-white/40 leading-snug mt-0.5">{strategy.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Exploration vs Familiarity */}
              <div className="p-5 rounded-2xl bg-[#161822] border border-white/[0.06] space-y-3">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[var(--accent)]" />
                  Discovery Serendipity
                </h4>
                <p className="text-xs text-white/40">
                  Allow ULTRA+ to occasionally introduce surprising, high-rated gems from adjacent genres.
                </p>
                <div className="flex items-center gap-3 pt-2">
                  <button
                    onClick={() => updatePersonalizationSettings({ serendipityLevel: 'standard' as any })}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      personalizationSettings?.serendipityLevel !== 'high' && personalizationSettings?.serendipityLevel !== 'low'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]'
                        : 'bg-white/5 border-white/10 text-white/70'
                    }`}
                  >
                    Balanced Discovery
                  </button>
                  <button
                    onClick={() => updatePersonalizationSettings({ serendipityLevel: 'high' as any })}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      personalizationSettings?.serendipityLevel === 'high'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]'
                        : 'bg-white/5 border-white/10 text-white/70'
                    }`}
                  >
                    High Serendipity (Wildcards)
                  </button>
                  <button
                    onClick={() => updatePersonalizationSettings({ serendipityLevel: 'low' as any })}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      personalizationSettings?.serendipityLevel === 'low'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]'
                        : 'bg-white/5 border-white/10 text-white/70'
                    }`}
                  >
                    Strict Affinity Only
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: AUDIT TRAIL */}
          {activeTab === 'audit' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[var(--accent)]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                    Personalization Event & Inference Audit Log
                  </h3>
                </div>
                <button
                  onClick={loadAuditLogs}
                  className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Refresh Log
                </button>
              </div>

              {auditLogs && auditLogs.length > 0 ? (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-white/10 text-[var(--accent)] font-mono text-[10px] uppercase font-bold">
                            {log.eventType}
                          </span>
                          <span className="text-white font-semibold">
                            {log.titleTriggered || 'Profile Action'}
                          </span>
                        </div>
                        <span className="text-[10px] text-white/40">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-xs text-white/80 leading-relaxed">{log.inferredReasoning}</p>
                      {log.signalsExtracted && log.signalsExtracted.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {log.signalsExtracted.map((sig, sidx) => (
                            <span key={sidx} className="text-[10px] px-2 py-0.5 rounded bg-white/5 text-white/60 border border-white/5">
                              {sig}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 rounded-xl bg-white/[0.02] border border-white/5 text-center space-y-2">
                  <Activity className="w-8 h-8 text-white/20 mx-auto" />
                  <p className="text-xs text-white/60">No AI audit events logged yet.</p>
                  <p className="text-[11px] text-white/40">
                    Interact with titles, add to watchlist, rate movies, or submit explicit taste statements to trigger events.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-[#0c0e13]">
          <div className="flex items-center gap-2">
            <button
              onClick={resetPersonalization}
              className="px-3.5 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-300 text-xs font-semibold flex items-center gap-1.5 border border-red-500/20 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Learned Taste Layer
            </button>
            {onOpenOnboarding && (
              <button
                onClick={onOpenOnboarding}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/85 text-xs font-semibold border border-white/10 cursor-pointer transition-colors"
              >
                Tune Taste Seeds
              </button>
            )}
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[var(--accent)] hover:opacity-90 text-[var(--accent-contrast)] text-xs font-bold transition-all shadow-lg cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
