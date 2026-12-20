// ULTRA+ Dedicated Ratings & Reviews Page
// Cinematic detail backdrop, aggregated community ratings, and extensive TMDB audience reviews

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, Star, Calendar, MessageSquare, ThumbsUp, RefreshCw, Shield, Lock } from 'lucide-react';
import { api } from '../services/api';
import { CommunityReviews } from '../components/reviews/CommunityReviews';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { getOptimizedImageUrl } from '../utils/performance';
import { useAuth } from '../context/AuthContext';
import { useModal } from '../context/ModalContext';
import { useClassification } from '../hooks/useCertification';
import { canProfileAccessContent } from '../services/classification/classificationEngine';
import { isPolicyRestricted } from '../services/classification/contentPolicyEnforcer';
import { CertificationBadge } from '../components/ui/CertificationBadge';
import { useAtmosphereActions } from '../context/HeroAtmosphereContext';

interface ReviewsPageProps {
  type: 'movie' | 'tv';
  id: number;
  onNavigate: (path: string) => void;
}

export const ReviewsPage: React.FC<ReviewsPageProps> = ({ type, id, onNavigate }) => {
  const { activeAgePolicy, getParentalOverrideToken, verifyParentalPinForAction } = useAuth();
  const { openPinModal } = useModal();
  const { setPageDefaultAtmosphere } = useAtmosphereActions();

  const [titleName, setTitleName] = useState('');
  const [backdropPath, setBackdropPath] = useState('');
  const [posterPath, setPosterPath] = useState('');
  const [rating, setRating] = useState<number>(0);
  const [year, setYear] = useState<number | null>(null);
  const [genres, setGenres] = useState<{ id: number; name: string }[]>([]);
  const [rawCertification, setRawCertification] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [overrideTick, setOverrideTick] = useState(0);

  usePageSEO({
    title: titleName ? `Reviews: ${titleName} — Audience Ratings | ULTRA+` : 'Audience Ratings & Reviews | ULTRA+',
    description: `Read what critics and audiences are saying about ${titleName || 'this title'}. Aggregated TMDB score and detailed reviews on ULTRA+.`,
    path: `/reviews/${type}/${id}`,
    isPrivate: false
  });

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    async function loadDetails() {
      try {
        if (type === 'movie') {
          const data = await api.getMovieDetails(id, activeAgePolicy.ratingRegion);
          if (isMounted) {
            setTitleName(data.title);
            setBackdropPath(data.backdropPath || '');
            setPosterPath(data.posterPath || '');
            setRating(data.rating || 0);
            setYear(data.releaseDate ? new Date(data.releaseDate).getFullYear() : null);
            setGenres(data.genres || []);
            setRawCertification(data.certification || '');
          }
        } else {
          const data = await api.getTVDetails(id, activeAgePolicy.ratingRegion);
          if (isMounted) {
            setTitleName(data.title);
            setBackdropPath(data.backdropPath || '');
            setPosterPath(data.posterPath || '');
            setRating(data.rating || 0);
            setYear(data.releaseDate ? new Date(data.releaseDate).getFullYear() : null);
            setGenres(data.genres || []);
            setRawCertification(data.certification || '');
          }
        }
      } catch {
        // Silent fallback
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadDetails();
    return () => {
      isMounted = false;
    };
  }, [type, id, activeAgePolicy.ratingRegion]);

  useEffect(() => {
    if (!backdropPath && !posterPath) return;
    setPageDefaultAtmosphere({
      id: `${type}_${id}`,
      title: titleName,
      mediaType: type,
      backdropUrl: backdropPath ? getOptimizedImageUrl(backdropPath, 'ambient') : '',
      posterUrl: posterPath ? getOptimizedImageUrl(posterPath, 'poster') : '',
      source: 'detail'
    });
  }, [id, type, titleName, backdropPath, posterPath, setPageDefaultAtmosphere]);

  const { classification, isLoading: isClassLoading } = useClassification(
    type,
    id,
    activeAgePolicy.ratingRegion,
    undefined,
    rawCertification
  );

  const parentalOverrideValid = Boolean(
    overrideTick >= 0 && getParentalOverrideToken('playback_override', id)
  );
  const accessDecision = canProfileAccessContent(
    activeAgePolicy,
    classification || { id, tmdbId: id, type, genres, certification: rawCertification },
    { parentalOverrideValid }
  );

  const handleRequestPinUnlock = () => {
    openPinModal({
      title: 'Parental Override Required',
      description: `Enter PIN to view reviews for this ${classification?.ultraBand || 'restricted'} title.`,
      targetProfileId: activeAgePolicy.profileId,
      targetProfileName: 'Parental Override',
      onVerified: async (pin: string) => {
        const res = await verifyParentalPinForAction(pin, 'playback_override', { tmdbId: id });
        if (res.verified) {
          setOverrideTick((t) => t + 1);
          return true;
        }
        return false;
      }
    });
  };

  if (isLoading || (isPolicyRestricted(activeAgePolicy) && (isClassLoading || classification?.state === 'pending'))) {
    return (
      <div className="min-h-screen bg-transparent flex items-center justify-center p-8">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-6 h-6 text-white animate-spin" />
          <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Checking Rating &amp; Reviews...</span>
        </div>
      </div>
    );
  }

  if (!accessDecision.allowed) {
    return (
      <div className="min-h-screen bg-transparent flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-white/10 bg-[#0E1118]/80 backdrop-blur-xl p-6 sm:p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center mx-auto">
            <Shield className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-extrabold text-white">Restricted for This Profile</h1>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              {accessDecision.reason}
            </p>
          </div>
          <div className="flex justify-center">
            <CertificationBadge classification={classification} showUltraBand showRegion showUnrated />
          </div>
          <div data-tv-zone="reviews-restricted" className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('__BACK__')}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white cursor-pointer"
            >
              Back to Browse
            </button>
            {!activeAgePolicy.kidsModeLocked && (
              <button
                type="button"
                onClick={handleRequestPinUnlock}
                className="px-4 py-2.5 rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Unlock with PIN</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-24 bg-transparent relative">
      {/* Page Content over Global Continuous Atmosphere */}
      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-8 pt-20 sm:pt-24 space-y-8">
        {/* Navigation / Back Header */}
        <div data-tv-zone="reviews-nav">
          <button
            onClick={() => onNavigate('__BACK__')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold text-white transition-all hover:-translate-x-1 cursor-pointer active:scale-95"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Title</span>
          </button>
        </div>

        {/* Title Spotlight Card */}
        <div className="flex flex-col md:flex-row gap-6 items-start p-6 rounded-3xl bg-slate-900/50 border border-white/10 backdrop-blur-xl">
          {posterPath && (
            <img
              src={getOptimizedImageUrl(posterPath, 'poster')}
              alt={titleName}
              referrerPolicy="no-referrer"
              className="w-24 sm:w-32 rounded-2xl border border-white/10 shadow-lg object-cover shrink-0"
            />
          )}
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded bg-[var(--accent)] text-[var(--accent-contrast)] text-[10px] font-extrabold uppercase tracking-wider">
                {type === 'movie' ? 'Movie' : 'TV Show'}
              </span>
              {year && (
                <span className="flex items-center gap-1 text-slate-400 text-xs font-bold">
                  <Calendar className="w-3.5 h-3.5" />
                  {year}
                </span>
              )}
            </div>
            
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-white tracking-tight leading-tight">
              {titleName}
            </h1>

            <div className="flex items-center gap-4">
              {rating > 0 && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-sm font-black">
                  <Star className="w-4 h-4 fill-current" />
                  <span>{rating.toFixed(1)} <span className="text-amber-500/60 text-xs font-normal">/ 10</span></span>
                </div>
              )}
              <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                <MessageSquare className="w-4 h-4 text-slate-500" />
                <span>Verified Reviews Panel</span>
              </div>
            </div>
          </div>
        </div>

        {/* Reviews Showcase */}
        <div className="pt-2">
          <CommunityReviews type={type} tmdbId={id} title={titleName} />
        </div>
      </div>
    </div>
  );
};
