// ULTRA+ 2.0 Double & Triple Feature Cinema Generator
// Builds curated or seed-based marathons with real TMDB runtimes, theme selection, and direct Watch/Queue handoffs.

import React, { useState, useEffect, useCallback } from 'react';
import { Sparkles, Film, ArrowRight, Play, ListOrdered, RefreshCw, Layers } from 'lucide-react';
import { api } from '../services/api';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { SafeImage } from '../components/ui/SafeImage';
import { ContentItem } from '../types';
import { getContentDetailPath, getWatchPath } from '../utils/mediaUrl';
import { getOptimizedImageUrl, useBackdropQuality } from '../utils/performance';
import {
  batchResolveClassifications,
  filterCatalogForPolicy,
  isPolicyRestricted
} from '../services/classification/contentPolicyEnforcer';

interface FeatureEntry {
  item: ContentItem;
  runtimeMinutes: number;
  role: string;
  rationale: string;
}

interface FeaturePlan {
  id: string;
  mode: 'double' | 'triple';
  title: string;
  theme: string;
  synopsis: string;
  totalMinutes: number;
  items: FeatureEntry[];
}

const MOOD_PRESETS: Array<{ id: string; label: string; genreId?: number; description: string }> = [
  { id: 'all', label: 'All Curated', description: 'Balanced cinematic pairings from trending & acclaimed films' },
  { id: 'scifi', label: 'Sci-Fi & Future', genreId: 878, description: 'Worldbuilding and high-concept speculative pairings' },
  { id: 'thriller', label: 'Mystery & Thriller', genreId: 53, description: 'Tension-building arcs and gripping twists' },
  { id: 'action', label: 'Action & Heist', genreId: 28, description: 'Escalating set-pieces and adrenaline finales' },
  { id: 'drama', label: 'Prestige Drama', genreId: 18, description: 'Character-driven double bills' }
];

function formatDuration(mins: number): string {
  if (!mins || mins <= 0) return 'Runtime varies';
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
}

export const DoubleFeaturePage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { addToWatchQueue, isInWatchQueue } = useUserData();
  const { activeAgePolicy } = useAuth();
  const { showToast } = useToast();
  const { resolvedQuality } = useBackdropQuality();

  const [activeTab, setActiveTab] = useState<'double' | 'triple'>('double');
  const [selectedMood, setSelectedMood] = useState<string>('all');
  const [seedMovie, setSeedMovie] = useState<ContentItem | null>(null);
  const [plans, setPlans] = useState<FeaturePlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [shuffleNonce, setShuffleNonce] = useState(0);

  const buildPlans = useCallback(async () => {
    setLoading(true);
    try {
      const hash = window.location.hash || '';
      const queryPart = hash.includes('?') ? hash.split('?')[1] : window.location.search.replace(/^\?/, '');
      const params = new URLSearchParams(queryPart);
      const seedId = Number(params.get('seedId') || params.get('id'));

      let activeSeed: ContentItem | null = null;
      if (seedId > 0) {
        try {
          activeSeed = await api.getMovieDetails(seedId, activeAgePolicy.ratingRegion);
        } catch {}
      }

      const preset = MOOD_PRESETS.find((m) => m.id === selectedMood) || MOOD_PRESETS[0];
      const poolRaw = preset.genreId
        ? await api.discover({ mediaType: 'movie', genreId: preset.genreId, minRating: 6.8, sortBy: 'popularity.desc' }, (shuffleNonce % 2) + 1)
        : await Promise.all([api.getTrending('movie'), api.getTopRated('movie', (shuffleNonce % 2) + 1)]).then(([a, b]) => [...a, ...b]);

      let deduped = poolRaw.filter((v, i, arr) => v && v.id && arr.findIndex((x) => x.id === v.id) === i);

      if (isPolicyRestricted(activeAgePolicy)) {
        const candidates = activeSeed ? [activeSeed, ...deduped] : deduped;
        const lookup = await batchResolveClassifications(candidates, activeAgePolicy.ratingRegion);
        deduped = filterCatalogForPolicy(deduped, activeAgePolicy, lookup);
        if (activeSeed) {
          const allowedSeeds = filterCatalogForPolicy([activeSeed], activeAgePolicy, lookup);
          activeSeed = allowedSeeds[0] || null;
        }
      }
      setSeedMovie(activeSeed);

      const offset = shuffleNonce % Math.max(1, Math.max(1, deduped.length - 6));
      const pool = [...deduped.slice(offset), ...deduped.slice(0, offset)];

      // Enrich top 6 pool entries + activeSeed in parallel to get verified TMDB runtimes
      const toEnrich = activeSeed ? [activeSeed, ...pool.filter((p) => p.id !== activeSeed!.id).slice(0, 6)] : pool.slice(0, 6);
      const enrichedList = await Promise.all(
        toEnrich.map(async (m) => {
          try {
            const det = await api.getMovieDetails(m.id);
            return { item: { ...m, ...det } as ContentItem, runtime: det.runtime || m.runtime || 115 };
          } catch {
            return { item: m, runtime: m.runtime || 115 };
          }
        })
      );

      if (enrichedList.length < 2) {
        setPlans([]);
        return;
      }

      const pickAt = (idx: number) => enrichedList[idx % enrichedList.length];

      const d1A = pickAt(0);
      const d1B = pickAt(1);
      const d2A = pickAt(2);
      const d2B = pickAt(3);

      const doublePlans: FeaturePlan[] = [
        {
          id: `double_1_${selectedMood}_${shuffleNonce}`,
          mode: 'double',
          title: activeSeed ? `Paired Around ${activeSeed.title}` : `${preset.label}: Opening & Climax`,
          theme: activeSeed ? 'Seeded Double Bill' : preset.label,
          synopsis: activeSeed
            ? `Starts with ${activeSeed.title} and follows up with a thematically aligned companion film.`
            : preset.description,
          totalMinutes: d1A.runtime + d1B.runtime,
          items: [
            {
              item: d1A.item,
              runtimeMinutes: d1A.runtime,
              role: 'Feature I · Opener',
              rationale: 'Establishes the world, tone, and central tension cleanly.'
            },
            {
              item: d1B.item,
              runtimeMinutes: d1B.runtime,
              role: 'Feature II · Companion',
              rationale: 'Amplifies the stakes and delivers a high-impact second half.'
            }
          ]
        }
      ];

      if (enrichedList.length >= 4) {
        doublePlans.push({
          id: `double_2_${selectedMood}_${shuffleNonce}`,
          mode: 'double',
          title: 'Late-Night Contrast Double',
          theme: 'Acclaimed Pairing',
          synopsis: 'Two distinct tones that complement each other back-to-back without pacing fatigue.',
          totalMinutes: d2A.runtime + d2B.runtime,
          items: [
            {
              item: d2A.item,
              runtimeMinutes: d2A.runtime,
              role: 'Feature I · Slow Burn',
              rationale: 'Draws you in through atmosphere and character momentum.'
            },
            {
              item: d2B.item,
              runtimeMinutes: d2B.runtime,
              role: 'Feature II · Finale',
              rationale: 'Brings kinetic payoff and memorable closing energy.'
            }
          ]
        });
      }

      const tA = pickAt(0);
      const tB = pickAt(2);
      const tC = pickAt(4);

      const triplePlans: FeaturePlan[] = [
        {
          id: `triple_1_${selectedMood}_${shuffleNonce}`,
          mode: 'triple',
          title: activeSeed ? `Three-Act Marathon with ${activeSeed.title}` : `${preset.label} Trilogy Program`,
          theme: `${preset.label} · 3-Film Arc`,
          synopsis: 'A full evening three-film progression paced from setup to escalation and finale.',
          totalMinutes: tA.runtime + tB.runtime + tC.runtime,
          items: [
            {
              item: tA.item,
              runtimeMinutes: tA.runtime,
              role: 'Act I · Prelude',
              rationale: 'Accessible opening chapter that sets the night in motion.'
            },
            {
              item: tB.item,
              runtimeMinutes: tB.runtime,
              role: 'Act II · Escalation',
              rationale: 'Deepens complexity and raises dramatic stakes.'
            },
            {
              item: tC.item,
              runtimeMinutes: tC.runtime,
              role: 'Act III · Resolution',
              rationale: 'Delivers a sweeping closing chapter.'
            }
          ]
        }
      ];

      setPlans([...doublePlans, ...triplePlans]);
    } catch (err) {
      console.error('Failed to load double features:', err);
      setPlans([]);
    } finally {
      setLoading(false);
    }
  }, [selectedMood, shuffleNonce, activeAgePolicy]);

  useEffect(() => {
    void buildPlans();
  }, [buildPlans]);

  const displayedPlans = plans.filter((p) => p.mode === activeTab);

  const handleQueueAll = async (plan: FeaturePlan) => {
    let added = 0;
    for (const entry of plan.items) {
      if (!isInWatchQueue(entry.item.id, entry.item.type)) {
        await addToWatchQueue({ ...entry.item, runtime: entry.runtimeMinutes });
        added += 1;
      }
    }
    showToast(added > 0 ? `Added ${added} titles to Watch Queue.` : 'All titles from this pairing are already in Watch Queue.', added > 0 ? 'success' : 'info');
  };

  return (
    <div className="min-h-screen pb-28 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-7xl mx-auto space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[var(--ultra-border-subtle)]">
        <div>
          <div className="flex items-center gap-2 text-[var(--ultra-accent)] text-xs font-semibold mb-1.5">
            <Layers className="w-4 h-4" />
            <span>Double &amp; Triple Feature Builder</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[var(--ultra-text-primary)] tracking-tight">
            {seedMovie ? `Double Features for ${seedMovie.title}` : 'Curated Film Pairings'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] mt-1.5">
            Paired films with real combined runtimes, direct Watch Queue handoff, and Fero customization.
          </p>
        </div>

        <div
          data-tv-zone="double-header-controls"
          className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto"
        >
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--ultra-surface-primary)] border border-[var(--ultra-border-subtle)]">
            <button
              onClick={() => setActiveTab('double')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'double'
                  ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)]'
                  : 'text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
              }`}
            >
              Double (2 Films)
            </button>
            <button
              onClick={() => setActiveTab('triple')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'triple'
                  ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)]'
                  : 'text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
              }`}
            >
              Triple (3 Films)
            </button>
          </div>

          <button
            onClick={() => setShuffleNonce((n) => n + 1)}
            disabled={loading}
            className="px-3.5 py-2.5 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] text-[var(--ultra-text-primary)] text-xs font-semibold hover:bg-[var(--ultra-surface-secondary)] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Shuffle</span>
          </button>
        </div>
      </div>

      {/* Mood / Genre Filter Strip */}
      <div
        data-tv-zone="double-mood-strip"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
      >
        {MOOD_PRESETS.map((m) => (
          <button
            key={m.id}
            onClick={() => setSelectedMood(m.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              selectedMood === m.id
                ? 'bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] font-bold'
                : 'bg-[var(--ultra-surface-primary)] border border-[var(--ultra-border-subtle)] text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Plan Cards */}
      {loading ? (
        <div className="py-24 text-center text-xs text-[var(--ultra-text-tertiary)]">
          Loading TMDB film pairings and calculating runtimes...
        </div>
      ) : displayedPlans.length > 0 ? (
        <div className="space-y-8">
          {displayedPlans.map((plan) => (
            <div
              key={plan.id}
              className="p-6 sm:p-8 rounded-2xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-surface-primary)] space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--ultra-border-subtle)]">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[var(--ultra-text-tertiary)]">
                    <span className="font-semibold text-[var(--ultra-accent)]">{plan.theme}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Total Runtime: {formatDuration(plan.totalMinutes)}</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--ultra-text-primary)] mt-1.5">
                    {plan.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--ultra-text-secondary)] mt-1 max-w-3xl">
                    {plan.synopsis}
                  </p>
                </div>

                <div
                  data-tv-zone={`double-plan-header-${plan.id}`}
                  className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0"
                >
                  <button
                    onClick={() =>
                      onNavigate(
                        `/fero?prompt=${encodeURIComponent(
                          `Customize a ${plan.mode} feature around ${plan.items.map((i) => i.item.title).join(' and ')}.`
                        )}`
                      )
                    }
                    className="px-3.5 py-2.5 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)] text-[var(--ultra-text-primary)] text-xs font-semibold hover:bg-[var(--ultra-surface-secondary)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--ultra-accent)]" />
                    <span>Ask Fero</span>
                  </button>

                  <button
                    onClick={() => void handleQueueAll(plan)}
                    className="px-4 py-2.5 rounded-xl bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:brightness-110 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <ListOrdered className="w-4 h-4" />
                    <span>Queue Feature</span>
                  </button>
                </div>
              </div>

              <div
                data-tv-zone={`double-plan-items-${plan.id}`}
                className={`grid grid-cols-1 ${plan.items.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-5`}
              >
                {plan.items.map((entry, idx) => {
                  const imgSrc = getOptimizedImageUrl(entry.item.backdropPath || entry.item.posterPath, 'backdrop', resolvedQuality);
                  return (
                    <div
                      key={`entry_${entry.item.id}_${idx}`}
                      className="p-4 rounded-xl border border-[var(--ultra-border-subtle)] bg-[var(--ultra-bg-primary)] space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[var(--ultra-accent)]">{entry.role}</span>
                          <span className="text-[var(--ultra-text-tertiary)] tabular-nums">
                            Part {idx + 1} · {formatDuration(entry.runtimeMinutes)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onNavigate(getContentDetailPath(entry.item))}
                          className="w-full h-44 rounded-lg overflow-hidden bg-[var(--ultra-surface-secondary)] cursor-pointer group relative block text-left"
                        >
                          {imgSrc ? (
                            <SafeImage
                              src={imgSrc}
                              alt={entry.item.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[var(--ultra-text-tertiary)]">
                              <Film className="w-8 h-8" />
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-3">
                            <h3 className="text-sm font-bold text-white truncate">{entry.item.title}</h3>
                          </div>
                        </button>

                        <p className="text-xs text-[var(--ultra-text-secondary)] leading-relaxed">
                          {entry.rationale}
                        </p>
                      </div>

                      <div className="pt-2 flex items-center justify-between">
                        <button
                          onClick={() => onNavigate(getWatchPath(entry.item))}
                          className="px-3.5 py-2 rounded-lg bg-[var(--ultra-accent)] text-[var(--ultra-accent-contrast)] text-xs font-bold hover:brightness-110 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Play Now</span>
                        </button>

                        <button
                          onClick={() => onNavigate(getContentDetailPath(entry.item))}
                          className="text-xs text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <span>Details</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-16 text-center text-xs text-[var(--ultra-text-tertiary)]">
          No pairings found for this selection. Try another mood filter.
        </div>
      )}
    </div>
  );
};
