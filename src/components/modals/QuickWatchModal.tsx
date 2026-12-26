// ULTRA+ Quick Watch 2.0 Instant Recommendation Modal
// Instant, intelligent 1-click recommendations powered by personalization and exposure tracking.

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Play,
  Plus,
  Check,
  RotateCcw,
  Sparkles,
  ListOrdered,
  Film,
  Tv,
  Star,
  Zap,
  Flame,
  Award,
  Clock,
  Compass
} from 'lucide-react';
import { ContentItem } from '../../types';
import { api } from '../../services/api';
import { useUserData } from '../../context/UserDataContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { scoreContentForUser } from '../../services/personalizationEngine';
import { RecommendationExposureTracker } from '../../services/RecommendationExposureTracker';
import {
  batchResolveClassifications,
  filterCatalogForPolicy,
  isPolicyRestricted
} from '../../services/classification/contentPolicyEnforcer';
import { RatingBadge } from '../ui/RatingBadge';
import { EASINGS, MOTION_DURATIONS } from '../../utils/motion';
import { resolveTmdbImageUrl, getWatchPath, getContentDetailPath } from '../../utils/mediaUrl';

export type QuickWatchMode =
  | 'just_pick'
  | 'quick_movie'
  | 'quick_series'
  | 'tonight'
  | 'hidden_gem'
  | 'surprise_me'
  | 'favorites_based';

interface QuickWatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
  initialMode?: QuickWatchMode;
}

export const QuickWatchModal: React.FC<QuickWatchModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
  initialMode = 'just_pick'
}) => {
  const {
    tasteProfile,
    isInMyList,
    addToMyList,
    removeFromMyList,
    addToWatchQueue,
    isInWatchQueue
  } = useUserData();
  const { activeAgePolicy } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<QuickWatchMode>(initialMode);
  const [candidate, setCandidate] = useState<ContentItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [triedIds, setTriedIds] = useState<Set<number>>(new Set());

  // Fetch or select a recommendation based on active mode
  const pickRecommendation = useCallback(
    async (selectedMode: QuickWatchMode) => {
      setLoading(true);
      try {
        let itemsPool: ContentItem[] = [];

        if (selectedMode === 'quick_movie') {
          const res = await api.getPopular('movie');
          itemsPool = res;
        } else if (selectedMode === 'quick_series') {
          const res = await api.getPopular('tv');
          itemsPool = res;
        } else if (selectedMode === 'hidden_gem') {
          const res = await api.getTopRated('movie');
          itemsPool = res.filter(
            (i) => (i.voteCount || 0) < 5000 && (i.rating || 0) >= 7.6
          );
        } else if (selectedMode === 'tonight') {
          const res = await api.getTrending('all', 'day');
          itemsPool = res;
        } else if (selectedMode === 'favorites_based') {
          const favGenre = tasteProfile.favoriteGenres[0]?.genreId;
          if (favGenre) {
            itemsPool = await api.discover({ genreId: favGenre, minRating: 7.0 });
          } else {
            itemsPool = await api.getTopRated('movie');
          }
        } else if (selectedMode === 'surprise_me') {
          // Controlled variety: Pick across high quality genres
          const randomPage = Math.floor(Math.random() * 3) + 1;
          const res = await api.discover({ minRating: 7.2, sortBy: 'popularity.desc' }, randomPage);
          itemsPool = res;
        } else {
          // Just Pick: Combined top picks & trending
          const [tr, top] = await Promise.all([
            api.getTrending('all', 'day'),
            api.getTopRated('movie')
          ]);
          itemsPool = [...tr, ...top];
        }

        // Filter out already tried in session, already watched, and heavily exposed titles
        let validCandidates = itemsPool.filter((item) => {
          if (!item || !item.id) return false;
          if (triedIds.has(item.id)) return false;
          if (tasteProfile.notInterestedTitles.includes(item.id)) return false;
          if (tasteProfile.abandonedTitles.includes(item.id)) return false;
          return true;
        });

        // Enforce active profile age restriction fail-closed
        if (isPolicyRestricted(activeAgePolicy) && validCandidates.length > 0) {
          const lookup = await batchResolveClassifications(
            validCandidates.slice(0, 30),
            activeAgePolicy.ratingRegion
          );
          validCandidates = filterCatalogForPolicy(
            validCandidates.slice(0, 30),
            activeAgePolicy,
            lookup
          );
        }

        // Score candidates with exposure penalties
        const scored = validCandidates
          .map((item) => ({
            item,
            score: scoreContentForUser(item, tasteProfile).matchScore
          }))
          .sort((a, b) => b.score - a.score);

        if (scored.length > 0) {
          // Take top candidate or randomized top 3 for surprise
          const chosen =
            selectedMode === 'surprise_me' && scored.length > 1
              ? scored[Math.floor(Math.random() * Math.min(3, scored.length))].item
              : scored[0].item;

          setCandidate(chosen);
          setTriedIds((prev) => new Set(prev).add(chosen.id));
          RecommendationExposureTracker.trackExposure(chosen.id, 'quick_watch');
        } else {
          // Policy-safe fallback
          let fallback = await api.getTrending('all', 'day');
          if (isPolicyRestricted(activeAgePolicy) && fallback.length > 0) {
            const fbLookup = await batchResolveClassifications(fallback, activeAgePolicy.ratingRegion);
            fallback = filterCatalogForPolicy(fallback, activeAgePolicy, fbLookup);
          }
          if (fallback.length > 0) {
            setCandidate(fallback[0]);
          } else {
            setCandidate(null);
          }
        }
      } catch (err) {
        console.error('[QuickWatch] Error picking recommendation:', err);
        setCandidate(null);
      } finally {
        setLoading(false);
      }
    },
    [tasteProfile, triedIds, activeAgePolicy]
  );

  useEffect(() => {
    if (isOpen) {
      pickRecommendation(mode);
    }
  }, [isOpen, mode, activeAgePolicy]);

  if (!isOpen) return null;

  const matchData = candidate
    ? scoreContentForUser(candidate, tasteProfile)
    : { matchScore: 85, reasons: [] };

  const inList = candidate ? isInMyList(candidate.id, candidate.type) : false;
  const inQueue = candidate ? isInWatchQueue(candidate.id, candidate.type) : false;

  const handlePlay = () => {
    if (!candidate) return;
    onClose();
    onNavigate(getWatchPath(candidate));
  };

  const handleOpenDetails = () => {
    if (!candidate) return;
    onClose();
    onNavigate(getContentDetailPath(candidate));
  };

  const handleMyListToggle = () => {
    if (!candidate) return;
    if (inList) {
      removeFromMyList(candidate.id, candidate.type);
      showToast(`Removed "${candidate.title}" from My List`, 'info');
    } else {
      addToMyList(candidate);
      showToast(`Added "${candidate.title}" to My List`, 'success');
    }
  };

  const handleQueueToggle = () => {
    if (!candidate) return;
    if (inQueue) {
      showToast(`"${candidate.title}" is already in your Watch Queue`, 'info');
    } else {
      addToWatchQueue(candidate);
      showToast(`Added "${candidate.title}" to Watch Queue`, 'success');
    }
  };

  const handleTryAnother = () => {
    pickRecommendation(mode);
  };

  return (
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick Watch 2.0"
        data-tv-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/85 backdrop-blur-xl overflow-y-auto"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: MOTION_DURATIONS.EMPHASIS, ease: EASINGS.smoothOut }}
          onClick={(e) => e.stopPropagation()}
          className="glossy-panel relative w-full max-w-2xl rounded-3xl overflow-hidden shadow-[0_25px_60px_rgba(0,0,0,0.95)] my-auto border border-white/10"
        >
          {/* Top Bar: Title & Mode Chips */}
          <div className="p-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-[#0a0c12]/90">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30">
                <Zap className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-white tracking-tight flex items-center gap-2">
                  <span>Quick Watch 2.0</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[var(--accent)]/20 text-[var(--accent)] border border-[var(--accent)]/30 uppercase">
                    1-Click Pick
                  </span>
                </h2>
                <p className="text-xs text-slate-400">
                  Instant smart recommendation tailored to your current taste profile
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              data-tv-modal-close="true"
              aria-label="Close Quick Watch"
              className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Mode Selector Chips */}
          <div className="px-5 py-3 bg-[#0e1017] border-b border-white/5 flex items-center gap-2 overflow-x-auto no-scrollbar">
            {[
              { id: 'just_pick', label: 'Just Pick', icon: Zap },
              { id: 'quick_movie', label: 'Movie', icon: Film },
              { id: 'quick_series', label: 'Series', icon: Tv },
              { id: 'tonight', label: 'Tonight', icon: Flame },
              { id: 'hidden_gem', label: 'Hidden Gem', icon: Award },
              { id: 'surprise_me', label: 'Surprise Me', icon: Sparkles },
              { id: 'favorites_based', label: 'Favorites Match', icon: Star }
            ].map((m) => {
              const IconComponent = m.icon;
              const isActive = mode === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => {
                    setMode(m.id as QuickWatchMode);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-md font-bold'
                      : 'bg-white/5 text-white/60 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <IconComponent className="w-3.5 h-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {/* Candidate Showcase Card */}
          <div className="relative p-6 bg-[#0a0c10]">
            {loading ? (
              <div className="py-20 flex flex-col items-center justify-center text-center space-y-4">
                <div className="w-10 h-10 border-3 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
                <p className="text-xs font-semibold text-slate-400">
                  Analyzing preferences & filtering repeat exposures...
                </p>
              </div>
            ) : candidate ? (
              <div className="space-y-6">
                {/* Hero Backdrop Preview */}
                <div className="relative aspect-video w-full rounded-2xl overflow-hidden border border-white/10 bg-black group">
                  {resolveTmdbImageUrl(candidate.backdropPath || candidate.posterPath, 'w780') ? (
                    <img
                      src={resolveTmdbImageUrl(candidate.backdropPath || candidate.posterPath, 'w780')}
                      alt={candidate.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover filter brightness-90 group-hover:scale-105 transition-transform duration-700"
                    />
                  ) : null}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0a0c10]/60 via-black/20 to-transparent" />

                  {/* Rating & Match Badge Overlay */}
                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    {tasteProfile.totalSignalsCount > 0 && (
                      <div className="px-3 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-xs font-extrabold text-[var(--accent)] flex items-center gap-1 shadow-lg tabular-nums">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{matchData.matchScore}% Match</span>
                      </div>
                    )}
                    {candidate.rating > 0 && (
                      <RatingBadge rating={candidate.rating} voteCount={candidate.voteCount} />
                    )}
                  </div>

                  {/* Format & Year Overlay */}
                  <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between">
                    <div>
                      <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight drop-shadow-md">
                        {candidate.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-white/80 mt-1">
                        <span className="uppercase font-bold tracking-wider text-[var(--accent)]">
                          {candidate.type === 'tv' ? 'TV Series' : 'Movie'}
                        </span>
                        {candidate.releaseDate && (
                          <span>• {candidate.releaseDate.substring(0, 4)}</span>
                        )}
                        {candidate.genres && candidate.genres.length > 0 && (
                          <span>• {candidate.genres.map((g) => g.name).slice(0, 2).join(', ')}</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Match Rationale & Overview */}
                <div className="space-y-3">
                  {matchData.reasons.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {matchData.reasons.map((r, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] font-semibold text-white/80"
                        >
                          ✓ {r}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-3">
                    {candidate.overview || 'An outstanding selection ready to watch now on ULTRA+.'}
                  </p>
                </div>

                {/* Action Controls Bar */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/10">
                  <div className="flex items-center flex-wrap gap-2 w-full sm:w-auto">
                    <button
                      onClick={handlePlay}
                      className="flex-1 sm:flex-initial px-5 py-3 rounded-2xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-extrabold flex items-center justify-center gap-2 shadow-lg hover:opacity-95 active:scale-95 transition-all cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Watch Now</span>
                    </button>

                    <button
                      onClick={handleOpenDetails}
                      className="px-4 py-3 rounded-2xl border bg-white/5 border-white/10 text-white hover:bg-white/10 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <Compass className="w-4 h-4" />
                      <span>Details</span>
                    </button>

                    <button
                      onClick={handleMyListToggle}
                      className={`p-3 rounded-2xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                        inList
                          ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400'
                          : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
                      }`}
                      title="Add to My List"
                    >
                      {inList ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      <span className="hidden sm:inline">{inList ? 'In List' : 'My List'}</span>
                    </button>

                    <button
                      onClick={handleQueueToggle}
                      className={`p-3 rounded-2xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                        inQueue
                          ? 'bg-[var(--accent)]/20 border-[var(--accent)]/50 text-[var(--accent)]'
                          : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
                      }`}
                      title="Add to Watch Queue"
                    >
                      <ListOrdered className="w-4 h-4" />
                      <span className="hidden sm:inline">{inQueue ? 'In Queue' : 'Queue'}</span>
                    </button>
                  </div>

                  {/* Try Another Candidate */}
                  <button
                    onClick={handleTryAnother}
                    className="w-full sm:w-auto px-4 py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
                  >
                    <RotateCcw className="w-4 h-4 text-[var(--accent)]" />
                    <span>Try Another</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-slate-400 text-xs">
                No recommendation candidates available right now.
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
