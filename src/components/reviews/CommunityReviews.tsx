import React, { useState, useEffect } from 'react';
import { MessageSquare, Star, ThumbsUp, User, ChevronDown, ChevronUp, Sparkles, ExternalLink } from 'lucide-react';
import { api } from '../../services/api';

interface Review {
  id: string;
  author: string;
  avatarUrl: string | null;
  rating: number | null;
  content: string;
  createdAt: string;
  url: string;
}

interface CommunityReviewsProps {
  type: 'movie' | 'tv';
  tmdbId: number;
  title: string;
}

export const CommunityReviews: React.FC<CommunityReviewsProps> = ({ type, tmdbId, title }) => {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedReviewId, setExpandedReviewId] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    async function fetchReviews() {
      try {
        const data = await api.getReviews(type, tmdbId);
        if (isMounted) {
          setReviews(data);
        }
      } catch {
        if (isMounted) setReviews([]);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    fetchReviews();
    return () => {
      isMounted = false;
    };
  }, [type, tmdbId]);

  if (isLoading) {
    return (
      <div className="space-y-4 pt-6">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-white" />
          <h3 className="text-lg font-bold text-white">TMDB Community Reviews</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 animate-pulse h-36" />
          <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 animate-pulse h-36" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pt-8 border-t border-slate-800/80">
      <div data-tv-zone="reviews-header" className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-white/20 text-white border border-white/30">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xl font-extrabold text-white tracking-tight">TMDB Community Reviews</h3>
            <p className="text-xs text-slate-400">Authentic audience & critic reviews directly from TMDB</p>
          </div>
        </div>

        <a
          href={`https://www.themoviedb.org/${type}/${tmdbId}/reviews`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-white text-xs font-semibold transition-colors"
        >
          <span>View on TMDB</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {reviews.length === 0 ? (
        <div className="p-6 rounded-2xl bg-slate-900/40 border border-slate-800/80 text-center space-y-2">
          <Sparkles className="w-6 h-6 text-white mx-auto" />
          <p className="text-sm font-semibold text-slate-300">No community reviews yet for {title}</p>
          <p className="text-xs text-slate-500">Be the first to rate and review this title directly on TMDB!</p>
        </div>
      ) : (
        <div data-tv-zone="reviews-list" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reviews.map((rev) => {
            const isExpanded = expandedReviewId === rev.id;
            const isLong = rev.content.length > 280;
            const displayText = isExpanded || !isLong ? rev.content : `${rev.content.slice(0, 280)}...`;

            return (
              <div
                key={rev.id}
                className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-slate-700 transition-colors flex flex-col justify-between space-y-3"
              >
                <div className="space-y-3">
                  {/* Author Header */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {rev.avatarUrl ? (
                        <img
                          src={rev.avatarUrl}
                          alt={rev.author}
                          className="w-10 h-10 rounded-full object-cover border border-white/30"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-white/20 border border-white/30 text-white flex items-center justify-center font-bold text-sm">
                          {rev.author.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <h4 className="text-sm font-bold text-white">{rev.author}</h4>
                        <p className="text-[11px] text-slate-400">
                          {new Date(rev.createdAt).toLocaleDateString(undefined, {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric'
                          })}
                        </p>
                      </div>
                    </div>

                    {rev.rating !== null && (
                      <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 text-white text-xs font-bold shrink-0">
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                        <span>{rev.rating}/10</span>
                      </div>
                    )}
                  </div>

                  {/* Review Body */}
                  <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
                    {displayText}
                  </p>
                </div>

                {isLong && (
                  <button
                    onClick={() => setExpandedReviewId(isExpanded ? null : rev.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-white hover:text-white transition-colors pt-1 self-start"
                  >
                    <span>{isExpanded ? 'Show Less' : 'Read Full Review'}</span>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
