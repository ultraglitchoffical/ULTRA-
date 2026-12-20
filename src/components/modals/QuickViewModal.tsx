// ULTRASTREAM Modals: QuickView, Share, Trailer, PIN Entry
// Built with glossy glass surfaces, TitleArtwork logo rendering, specular rims, and luminous controls

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { api } from '../../services/api';
import {
  X,
  Play,
  Plus,
  Check,
  Heart,
  Share2,
  Copy,
  ExternalLink,
  Lock,
  Film,
  ArrowRight,
  Star,
  ThumbsDown,
  Sparkles
} from 'lucide-react';
import { useModal } from '../../context/ModalContext';
import { useUserData } from '../../context/UserDataContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useAtmosphereActions } from '../../context/HeroAtmosphereContext';
import {
  getBackdropFallbackChain,
  getOptimizedImageUrl,
  getProgressivePreviewUrl,
  isBackdropUrlDecoded,
  recordBackdropLoadMetric,
  useBackdropQuality
} from '../../utils/performance';
import { RatingBadge } from '../ui/RatingBadge';
import { CertificationBadge } from '../ui/CertificationBadge';
import { ReleaseStatusPill, isMovieUnreleased } from '../ui/ReleaseStatusPill';
import { useTmdbScore } from '../../hooks/useTmdbScore';
import { useClassification } from '../../hooks/useCertification';
import { TitleArtwork } from '../ui/TitleArtwork';
import { EASINGS, MOTION_DURATIONS } from '../../utils/motion';
import { scoreContentForUser } from '../../services/personalizationEngine';
import { WhyRecommendedModal } from '../personalization/WhyRecommendedModal';
import { canProfileAccessContent } from '../../services/classification/classificationEngine';

export const QuickViewModal: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  const { quickViewItem, closeQuickView, openPinModal } = useModal();
  const { activeAgePolicy, getParentalOverrideToken, verifyParentalPinForAction } = useAuth();
  const {
    isInMyList,
    addToMyList,
    removeFromMyList,
    isFavorite,
    toggleFavorite,
    tasteProfile,
    rateContent,
    getUserRating,
    markNotInterested,
    isNotInterested
  } = useUserData();
  const { setInteractionAtmosphere, clearInteractionAtmosphere } = useAtmosphereActions();
  const { resolvedQuality } = useBackdropQuality();
  const [justFavorited, setJustFavorited] = useState(false);
  const [showWhyModal, setShowWhyModal] = useState(false);
  const [fullDetails, setFullDetails] = useState<any>(null);
  const [backdropChainIdx, setBackdropChainIdx] = useState(0);
  const [backdropLoaded, setBackdropLoaded] = useState(false);
  const backdropStartRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : Date.now());

  useEffect(() => {
    if (!quickViewItem) return;
    const key = `quickview:${quickViewItem.type}:${quickViewItem.id}`;
    const bUrl = quickViewItem.backdropPath
      ? getOptimizedImageUrl(quickViewItem.backdropPath, 'ambient', resolvedQuality)
      : quickViewItem.posterPath
      ? getOptimizedImageUrl(quickViewItem.posterPath, 'ambient', resolvedQuality)
      : '';
    const pUrl = quickViewItem.posterPath ? getOptimizedImageUrl(quickViewItem.posterPath, 'poster', resolvedQuality) : '';
    setInteractionAtmosphere(
      {
        id: `${quickViewItem.type}_${quickViewItem.id}`,
        title: quickViewItem.title,
        mediaType: quickViewItem.type,
        backdropUrl: bUrl,
        posterUrl: pUrl,
        source: 'interaction'
      },
      key
    );
    return () => {
      clearInteractionAtmosphere(key);
    };
  }, [quickViewItem, resolvedQuality, setInteractionAtmosphere, clearInteractionAtmosphere]);

  useEffect(() => {
    if (!quickViewItem) return;
    let cancelled = false;
    setFullDetails(null);
    const loadDetails = async () => {
      try {
        const details = quickViewItem.type === 'tv'
          ? await api.getTVDetails(quickViewItem.id, activeAgePolicy.ratingRegion)
          : await api.getMovieDetails(quickViewItem.id, activeAgePolicy.ratingRegion);
        if (!cancelled) {
          setFullDetails(details);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to load full item details for QuickView', err);
        }
      }
    };
    loadDetails();
    return () => {
      cancelled = true;
    };
  }, [quickViewItem, activeAgePolicy.ratingRegion]);

  const liveScore = useTmdbScore(
    quickViewItem?.tmdbId || quickViewItem?.id,
    quickViewItem?.type,
    quickViewItem?.rating,
    quickViewItem?.voteCount
  );

  const numericId = quickViewItem?.tmdbId || quickViewItem?.id;
  const { classification, certification: cert } = useClassification(
    quickViewItem?.type,
    numericId,
    activeAgePolicy.ratingRegion,
    fullDetails?.classification || quickViewItem?.classification,
    fullDetails?.certification || fullDetails?.contentRating || quickViewItem?.certification || quickViewItem?.contentRating
  );

  const rawBackdropSource = quickViewItem?.backdropPath || quickViewItem?.posterPath || '';
  const backdropChain = useMemo(() => {
    if (!rawBackdropSource) return [];
    const primary = getBackdropFallbackChain(rawBackdropSource, 'hero', resolvedQuality);
    const secondary = quickViewItem?.posterPath && quickViewItem.posterPath !== rawBackdropSource
      ? getBackdropFallbackChain(quickViewItem.posterPath, 'backdrop', resolvedQuality)
      : [];
    return [...primary, ...secondary.filter((u) => !primary.includes(u))];
  }, [rawBackdropSource, quickViewItem?.posterPath, resolvedQuality]);

  const previewBackdropUrl = useMemo(
    () => getProgressivePreviewUrl(rawBackdropSource),
    [rawBackdropSource]
  );
  const activeBackdropUrl = backdropChain[backdropChainIdx] || '';

  useEffect(() => {
    setBackdropChainIdx(0);
    setBackdropLoaded(Boolean(backdropChain[0] && isBackdropUrlDecoded(backdropChain[0])));
    backdropStartRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }, [backdropChain]);

  if (!quickViewItem) return null;

  const overrideToken = getParentalOverrideToken('playback_override', Number(numericId));
  const accessDecision = canProfileAccessContent(activeAgePolicy, classification, {
    parentalOverrideValid: Boolean(overrideToken)
  });

  const inList = isInMyList(quickViewItem.id);
  const fav = isFavorite(quickViewItem.id);
  const userScore = getUserRating(quickViewItem.id);
  const notInt = isNotInterested(quickViewItem.id);
  const matchResult = scoreContentForUser(quickViewItem, tasteProfile);

  const handlePlay = () => {
    closeQuickView();
    if (quickViewItem.type === 'tv') {
      onNavigate(`/watch/tv/${quickViewItem.id}/1/1`);
    } else {
      onNavigate(`/watch/movie/${quickViewItem.id}`);
    }
  };

  const handleFullDetail = () => {
    closeQuickView();
    onNavigate(`/${quickViewItem.type}/${quickViewItem.id}`);
  };

  const handleFavToggle = () => {
    toggleFavorite(quickViewItem);
    setJustFavorited(true);
    setTimeout(() => setJustFavorited(false), 500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={quickViewItem.title}
      data-tv-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/65 backdrop-blur-xl overflow-y-auto"
      onClick={closeQuickView}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 8 }}
        transition={{ duration: MOTION_DURATIONS.EMPHASIS, ease: EASINGS.smoothOut }}
        onClick={(e) => e.stopPropagation()}
        className="glossy-panel relative w-full max-w-2xl rounded-3xl overflow-hidden shadow-[0_25px_60px_rgba(0,0,0,0.9)] my-auto border border-white/10"
      >
        {!accessDecision.allowed ? (
          <div className="p-8 sm:p-10 text-center space-y-5 bg-[#060709]/95">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center mx-auto">
              <Lock className="w-7 h-7" />
            </div>
            <div className="space-y-2 max-w-md mx-auto">
              <h3 className="text-lg font-black text-white">Restricted for Current Profile</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{accessDecision.reason}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {accessDecision.requiresParentalPin && !activeAgePolicy.kidsModeLocked && (
                <button
                  type="button"
                  onClick={() => {
                    openPinModal({
                      targetProfileId: activeAgePolicy.profileId,
                      targetProfileName: activeAgePolicy.isGuest ? 'Guest Controls' : 'Active Profile',
                      title: 'Unlock Restricted Title',
                      description: `Enter Parental PIN to view "${quickViewItem.title}".`,
                      onVerified: async (pin) => {
                        const res = await verifyParentalPinForAction(pin, 'playback_override', {
                          profileId: activeAgePolicy.profileId,
                          tmdbId: Number(numericId)
                        });
                        return res.verified;
                      }
                    });
                  }}
                  className="glossy-button-primary px-5 py-2.5 rounded-xl text-white text-xs font-extrabold cursor-pointer"
                >
                  Unlock with Parental PIN
                </button>
              )}
              <button
                type="button"
                onClick={closeQuickView}
                data-tv-modal-close="true"
                className="glossy-button-secondary px-5 py-2.5 rounded-xl text-slate-200 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
        <>
        {/* Header Backdrop */}
        <div className="relative aspect-video w-full max-h-[320px] overflow-hidden bg-black">
          {previewBackdropUrl && !backdropLoaded && activeBackdropUrl && (
            <img
              src={previewBackdropUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover blur-sm scale-105 opacity-75"
            />
          )}
          {activeBackdropUrl && (
            <img
              key={activeBackdropUrl}
              src={activeBackdropUrl}
              alt={quickViewItem.title}
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => {
                const elapsed =
                  (typeof performance !== 'undefined' ? performance.now() : Date.now()) -
                  backdropStartRef.current;
                recordBackdropLoadMetric({ url: activeBackdropUrl, durationMs: elapsed, success: true });
                setBackdropLoaded(true);
              }}
              onError={() => {
                const elapsed =
                  (typeof performance !== 'undefined' ? performance.now() : Date.now()) -
                  backdropStartRef.current;
                recordBackdropLoadMetric({ url: activeBackdropUrl, durationMs: elapsed, success: false });
                if (backdropChainIdx + 1 < backdropChain.length) {
                  backdropStartRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
                  setBackdropChainIdx((i) => i + 1);
                } else {
                  setBackdropChainIdx(backdropChain.length);
                }
              }}
              className={`relative w-full h-full object-cover filter brightness-90 transition-opacity duration-300 ${
                backdropLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#060709]/60 via-[#060709]/20 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#060709]/40 via-transparent to-transparent" />

          {/* Close button */}
          <button
            onClick={closeQuickView}
            data-tv-modal-close="true"
            className="absolute top-4 right-4 p-2.5 rounded-full bg-black/60 hover:bg-black/90 active:scale-[0.95] text-slate-300 hover:text-white transition-all backdrop-blur-md border border-white/10 shadow-lg cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-4.5 h-4.5" />
          </button>

          {/* Overlay Title Artwork */}
          <div className="absolute bottom-5 left-6 right-6">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-white/30 text-white border border-white/30 backdrop-blur-md">
                {quickViewItem.type === 'tv' ? 'TV Series' : 'Movie'}
              </span>
              {(cert || classification?.officialCode) && (
                <CertificationBadge
                  certification={cert}
                  classification={classification}
                  type={quickViewItem.type}
                  showUltraBand={true}
                  size="xs"
                />
              )}
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-black/60 text-slate-300 border border-white/10 backdrop-blur-md uppercase">
                {resolvedQuality === '4k' ? '4K' : resolvedQuality === 'hd' ? 'HD' : 'Normal'}
              </span>
            </div>

            <TitleArtwork
              title={quickViewItem.title}
              logoPath={quickViewItem.logoPath}
              size="lg"
            />
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-4 bg-[#060709]/60">
          <div className="flex items-center justify-between gap-4 flex-wrap text-sm text-slate-300">
            <div className="flex items-center gap-3">
              <span className="font-bold text-white">{quickViewItem.year}</span>
              {liveScore.rating > 0 && <RatingBadge rating={liveScore.rating} voteCount={liveScore.voteCount} size="sm" />}
              {matchResult.matchScore >= 60 && (
                <button
                  onClick={() => setShowWhyModal(true)}
                  className="px-2.5 py-0.5 rounded-full text-xs font-black bg-gradient-to-r from-[var(--accent)]/20 to-[var(--accent)]/10 hover:from-[var(--accent)]/30 hover:to-[var(--accent)]/20 text-[var(--accent)] border border-[var(--accent)]/30 flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                  title="Click to see why this was recommended by AI"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{matchResult.matchScore}% Match</span>
                  <span className="text-[10px] opacity-70 underline ml-0.5">Why?</span>
                </button>
              )}
            </div>

            {quickViewItem.genres && quickViewItem.genres.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {quickViewItem.genres.slice(0, 3).filter(Boolean).map((g) => (
                  <span key={g?.id} className="text-xs px-2.5 py-0.5 rounded-lg bg-white/[0.06] text-slate-300 border border-white/10 font-medium">
                    {g?.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          {matchResult.reasons.length > 0 && (
            <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 text-xs text-white/70 flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span>{matchResult.reasons.join(' • ')}</span>
            </div>
          )}

          <p className="text-sm text-slate-300/90 leading-relaxed max-h-36 overflow-y-auto custom-scrollbar font-normal">
            {quickViewItem.overview}
          </p>

          {/* Watch Providers Section */}
          {fullDetails?.watchProviders && fullDetails.watchProviders.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Streaming On
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {fullDetails.watchProviders.map((provider: any) => (
                  <div
                    key={provider.id}
                    title={provider.name}
                    className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08] hover:border-white/15 transition-all select-none"
                  >
                    {provider.logoPath ? (
                      <img
                        src={provider.logoPath}
                        alt={provider.name}
                        referrerPolicy="no-referrer"
                        className="w-4 h-4 rounded object-cover"
                      />
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                    )}
                    <span className="text-[9px] font-bold text-white/80">
                      {provider.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* User Star Rating Bar (1-10) */}
          <div className="p-3 rounded-2xl bg-white/[0.02] border border-white/5 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-white/70">Your Rating:</span>
              {userScore ? (
                <span className="text-xs font-bold text-amber-400 flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-400" />
                  {userScore}/10
                </span>
              ) : (
                <span className="text-xs text-white/40">Not rated</span>
              )}
            </div>

            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((starVal) => {
                const isSelected = userScore !== undefined && userScore >= starVal;
                return (
                  <button
                    key={starVal}
                    onClick={() => rateContent(quickViewItem, starVal)}
                    className={`p-1 rounded hover:scale-125 transition-transform cursor-pointer ${
                      isSelected ? 'text-amber-400' : 'text-white/20 hover:text-amber-300'
                    }`}
                    title={`Rate ${starVal}/10`}
                  >
                    <Star className={`w-3.5 h-3.5 ${isSelected ? 'fill-amber-400' : ''}`} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-3 pt-4 border-t border-white/[0.08] flex-wrap">
            <div className="flex items-center gap-2.5 flex-wrap">
              {isMovieUnreleased(fullDetails || quickViewItem) ? (
                <ReleaseStatusPill releaseDate={(fullDetails || quickViewItem).releaseDate} />
              ) : (
                <button
                  onClick={handlePlay}
                  className="glossy-button-primary px-6 py-2.5 rounded-xl text-white font-extrabold text-sm flex items-center gap-2 active:scale-[0.97] cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Watch</span>
                </button>
              )}

              <button
                onClick={() => (inList ? removeFromMyList(quickViewItem.id) : addToMyList(quickViewItem))}
                className={`p-2.5 rounded-xl border text-sm transition-all active:scale-[0.95] cursor-pointer ${
                  inList
                    ? 'bg-white/25 border-white/60 text-white shadow-[0_0_15px_rgba(255,255,255,0.3)]'
                    : 'glossy-button-secondary text-slate-200'
                }`}
                title={inList ? 'In My List' : 'Add to My List'}
              >
                <AnimatePresence mode="wait">
                  {inList ? (
                    <motion.span
                      key="checked"
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.6, opacity: 0 }}
                      transition={{ duration: MOTION_DURATIONS.FAST, ease: EASINGS.smoothOut }}
                      className="inline-flex items-center justify-center"
                    >
                      <Check className="w-4 h-4" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="plus"
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.8, opacity: 0 }}
                      transition={{ duration: MOTION_DURATIONS.FAST, ease: EASINGS.smoothOut }}
                      className="inline-flex items-center justify-center"
                    >
                      <Plus className="w-4 h-4" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>

              <button
                onClick={handleFavToggle}
                className={`p-2.5 rounded-xl border text-sm transition-all active:scale-[0.95] cursor-pointer ${
                  fav
                    ? 'bg-white/25 border-white/60 text-white shadow-[0_0_15px_rgba(255,255,255,0.3)]'
                    : 'glossy-button-secondary text-slate-200'
                }`}
                title={fav ? 'Favorited' : 'Favorite'}
              >
                <motion.span
                  animate={justFavorited ? { scale: [1, 1.25, 1] } : undefined}
                  transition={{ duration: 0.25, ease: EASINGS.smoothOut }}
                  className="inline-flex items-center justify-center"
                >
                  <Heart className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} />
                </motion.span>
              </button>

              <button
                onClick={() => {
                  markNotInterested(quickViewItem);
                  closeQuickView();
                }}
                className={`p-2.5 rounded-xl border text-sm transition-all active:scale-[0.95] cursor-pointer ${
                  notInt
                    ? 'bg-red-500/20 border-red-500/40 text-red-300'
                    : 'glossy-button-secondary text-slate-400 hover:text-red-300 hover:border-red-500/30'
                }`}
                title="Not Interested"
              >
                <ThumbsDown className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={handleFullDetail}
              className="glossy-button-secondary px-4.5 py-2.5 rounded-xl text-slate-200 text-sm font-bold flex items-center gap-1.5 active:scale-[0.97] cursor-pointer"
            >
              <span>Full Details</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
        </>
        )}
      </motion.div>

      <WhyRecommendedModal
        item={quickViewItem}
        isOpen={showWhyModal}
        onClose={() => setShowWhyModal(false)}
      />
    </div>
  );
};

export const ShareModal: React.FC = () => {
  const { shareData, closeShare } = useModal();
  const { showToast } = useToast();

  if (!shareData) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(shareData.url);
    showToast('Link copied to clipboard', 'success');
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: shareData.title,
          text: shareData.overview || 'Check out this title on ULTRA+',
          url: shareData.url
        });
      } catch {
        // ignore
      }
    } else {
      handleCopy();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Share ${shareData.title}`}
      data-tv-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl"
      onClick={closeShare}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 8 }}
        transition={{ duration: MOTION_DURATIONS.EMPHASIS, ease: EASINGS.smoothOut }}
        onClick={(e) => e.stopPropagation()}
        className="glossy-panel w-full max-w-md rounded-3xl p-6 space-y-4 shadow-[0_20px_50px_rgba(0,0,0,0.9)] border border-white/10"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-black text-white flex items-center gap-2">
            <Share2 className="w-5 h-5 text-white" />
            <span>Share "{shareData.title}"</span>
          </h3>
          <button onClick={closeShare} data-tv-modal-close="true" aria-label="Close share dialog" className="text-slate-400 hover:text-white p-1 cursor-pointer active:scale-95">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed font-normal">
          Share this title with friends and family via direct deep link or web share.
        </p>

        <div className="flex items-center gap-2 p-2 rounded-2xl bg-black/60 border border-white/10">
          <input
            type="text"
            readOnly
            value={shareData.url}
            className="w-full bg-transparent text-xs text-slate-300 outline-none px-2 select-all font-mono"
          />
          <button
            onClick={handleCopy}
            className="glossy-button-primary px-3.5 py-1.5 rounded-xl text-white font-bold text-xs flex items-center gap-1.5 shrink-0 active:scale-[0.97] cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy</span>
          </button>
        </div>

        {typeof navigator !== 'undefined' && 'share' in navigator && (
          <button
            onClick={handleNativeShare}
            className="glossy-button-secondary w-full py-3 rounded-2xl text-slate-200 text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.97] cursor-pointer"
          >
            <ExternalLink className="w-4 h-4 text-white" />
            <span>Open System Share Sheet</span>
          </button>
        )}
      </motion.div>
    </div>
  );
};

export const TrailerModal: React.FC = () => {
  const { trailerData, closeTrailer } = useModal();
  const { setTrailerAtmosphere, clearTrailerAtmosphere } = useAtmosphereActions();

  useEffect(() => {
    if (!trailerData) {
      clearTrailerAtmosphere();
      return;
    }

    const ytMaxRes = `https://img.youtube.com/vi/${trailerData.videoKey}/maxresdefault.jpg`;
    const ytHqRes = `https://img.youtube.com/vi/${trailerData.videoKey}/hqdefault.jpg`;
    const resolvedBackdrop = trailerData.backdropUrl
      ? getOptimizedImageUrl(trailerData.backdropUrl, 'hero')
      : ytMaxRes;
    const resolvedPoster = trailerData.posterUrl
      ? getOptimizedImageUrl(trailerData.posterUrl, 'poster')
      : ytHqRes;

    setTrailerAtmosphere({
      id: trailerData.contentId || trailerData.videoKey,
      title: trailerData.title,
      mediaType: trailerData.mediaType,
      backdropUrl: resolvedBackdrop,
      posterUrl: resolvedPoster,
      videoKey: trailerData.videoKey,
      source: 'trailer'
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeTrailer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [trailerData, closeTrailer, setTrailerAtmosphere, clearTrailerAtmosphere]);

  useEffect(() => {
    return () => {
      clearTrailerAtmosphere();
    };
  }, [clearTrailerAtmosphere]);

  if (!trailerData) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${trailerData.title} Trailer`}
      data-tv-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 bg-black/55 backdrop-blur-2xl"
      onClick={closeTrailer}
    >
      <button
        type="button"
        onClick={closeTrailer}
        data-tv-modal-close="true"
        aria-label="Close trailer"
        className="fixed top-4 right-4 sm:top-6 sm:right-6 z-50 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-slate-300 hover:text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer backdrop-blur-md"
      >
        <X className="w-5 h-5" />
      </button>

      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 8 }}
        transition={{ duration: MOTION_DURATIONS.EMPHASIS, ease: EASINGS.smoothOut }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl bg-black border border-white/15 rounded-2xl overflow-hidden shadow-[0_25px_70px_rgba(0,0,0,0.95)]"
      >
        <div className="relative aspect-video w-full bg-black">
          <iframe
            src={`https://www.youtube.com/embed/${trailerData.videoKey}?autoplay=1&rel=0&playsinline=1`}
            title={`${trailerData.title} Trailer`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
      </motion.div>
    </div>
  );
};

export const PinModal: React.FC = () => {
  const { pinData, closePinModal } = useModal();
  const [pin, setPin] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    setPin('');
    setErrorMessage(null);
    setIsVerifying(false);
  }, [pinData]);

  if (!pinData) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,8}$/.test(pin.trim())) {
      setErrorMessage('Enter a 4 to 8 digit Parental PIN.');
      return;
    }

    setIsVerifying(true);
    setErrorMessage(null);
    try {
      const outcome = await pinData.onVerified(pin.trim());
      if (outcome === false) {
        setErrorMessage('Incorrect Parental PIN.');
        return;
      }
      setPin('');
      closePinModal();
    } catch {
      setErrorMessage('Could not verify Parental PIN. Please try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={pinData.title || 'Enter Parental PIN'}
      data-tv-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-xl"
      onClick={() => !isVerifying && closePinModal()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 8 }}
        transition={{ duration: MOTION_DURATIONS.EMPHASIS, ease: EASINGS.smoothOut }}
        onClick={(e) => e.stopPropagation()}
        className="glossy-panel w-full max-w-sm rounded-3xl p-6 space-y-4 text-center shadow-[0_20px_50px_rgba(0,0,0,0.9)] border border-white/10"
      >
        <div className="w-13 h-13 rounded-2xl bg-white/15 border border-white/30 text-white flex items-center justify-center mx-auto shadow-[0_0_20px_rgba(255,255,255,0.15)]">
          <Lock className="w-6 h-6" />
        </div>

        <div>
          <h3 className="text-lg font-black text-white">{pinData.title || 'Enter Parental PIN'}</h3>
          <p className="text-xs text-slate-300 mt-1 font-normal">
            {pinData.description || `"${pinData.targetProfileName}" is protected by a parental control PIN.`}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            autoFocus
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, ''));
              setErrorMessage(null);
            }}
            placeholder="••••"
            className={`w-full text-center text-2xl tracking-[0.5em] py-3 rounded-2xl bg-black/60 border outline-none font-mono text-white transition-all ${
              errorMessage ? 'border-rose-400 shadow-[0_0_15px_rgba(244,63,94,0.35)]' : 'border-white/15 focus:border-white focus:shadow-[0_0_15px_rgba(255,255,255,0.2)]'
            }`}
          />

          {errorMessage && (
            <p className="text-xs text-rose-300 font-semibold">{errorMessage}</p>
          )}

          <div className="flex gap-2.5">
            <button
              type="button"
              disabled={isVerifying}
              onClick={closePinModal}
              data-tv-modal-close="true"
              className="glossy-button-secondary flex-1 py-3 rounded-xl text-slate-300 text-xs font-bold active:scale-[0.97] cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isVerifying}
              className="glossy-button-primary flex-1 py-3 rounded-xl text-white text-xs font-black active:scale-[0.97] cursor-pointer disabled:opacity-50"
            >
              {isVerifying ? 'Checking...' : 'Unlock'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
