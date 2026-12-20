import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  X,
  CheckCircle2,
  ThumbsUp,
  ThumbsDown,
  Clock,
  Heart,
  TrendingUp,
  ShieldCheck,
  Film,
  Tv
} from 'lucide-react';
import { ContentItem } from '../../types';
import { useUserData } from '../../context/UserDataContext';
import { useToast } from '../../context/ToastContext';
import { classifyContentFormatBucket } from '../../services/personalizationEngine';

interface WhyRecommendedModalProps {
  item: ContentItem | null;
  isOpen: boolean;
  onClose: () => void;
}

export const WhyRecommendedModal: React.FC<WhyRecommendedModalProps> = ({ item, isOpen, onClose }) => {
  const { explainRecommendation, reportRecommendationOutcome, markNotInterested } = useUserData();
  const { showToast } = useToast();
  const [explanation, setExplanation] = useState<{
    matchPercentage: number;
    headline: string;
    matchedSignals: string[];
    sourceRationale: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedbackGiven, setFeedbackGiven] = useState<'up' | 'down' | null>(null);

  useEffect(() => {
    if (isOpen && item) {
      setLoading(true);
      setFeedbackGiven(null);
      explainRecommendation(item)
        .then((res) => {
          setExplanation(res);
        })
        .catch(() => {
          setExplanation({
            matchPercentage: Math.round((item.rating || 7.5) * 10),
            headline: `Recommended based on your interest in ${item.genres?.[0]?.name || 'cinematic storytelling'}`,
            matchedSignals: item.genres?.map((g) => g.name) || ['High Audience Rating'],
            sourceRationale: 'Based on your overall watch completions and ratings history.'
          });
        })
        .finally(() => {
          setLoading(false);
        });
    }
  }, [isOpen, item, explainRecommendation]);

  if (!isOpen || !item) return null;

  const formatClassification = classifyContentFormatBucket(item);
  const formatLabel =
    formatClassification.bucket === 'anime_movie'
      ? 'Anime Film'
      : formatClassification.bucket === 'anime_series'
      ? 'Anime Series'
      : item.type === 'tv'
      ? 'TV Series'
      : 'Film';

  const handleFeedback = async (type: 'up' | 'down') => {
    setFeedbackGiven(type);
    reportRecommendationOutcome({
      contentId: item.id,
      type: item.type,
      action: type === 'up' ? 'thumbs_up' : 'thumbs_down',
      surface: 'why_recommended_explainer'
    });
    if (type === 'down') {
      await markNotInterested(item);
    } else {
      showToast('Thanks! We will surface more titles matching this taste cluster.', 'info');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Why was this recommended?"
      data-tv-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#101218] border border-white/10 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl space-y-0"
      >
        {/* Header */}
        <div className="p-5 border-b border-white/[0.08] flex items-center justify-between bg-gradient-to-r from-[var(--accent)]/10 to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent)]/20 border border-[var(--accent)]/40 flex items-center justify-center text-[var(--accent)]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                Why was this recommended?
              </h3>
              <p className="text-xs text-white/50 truncate max-w-[300px]">
                {item.title} {item.year ? `(${item.year})` : ''} · {formatLabel}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            data-tv-modal-close="true"
            aria-label="Close recommendation explanation"
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5">
          {loading ? (
            <div className="py-8 flex flex-col items-center justify-center gap-3">
              <div className="w-7 h-7 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-white/50">Analyzing multi-dimensional taste signals...</p>
            </div>
          ) : (
            <>
              {/* Match Score & Headline */}
              <div className="p-4 rounded-xl bg-white/[0.03] border border-white/5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--accent)] uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    AI Taste Calibration
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-[var(--accent)]/20 text-[var(--accent)] border border-[var(--accent)]/30">
                    {explanation?.matchPercentage ?? 85}% Match
                  </span>
                </div>
                <p className="text-sm font-semibold text-white/95 leading-relaxed">
                  "{explanation?.headline}"
                </p>
              </div>

              {/* Matched Signals */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-white/70 uppercase tracking-wider">
                  Contributing Taste Factors
                </p>
                <div className="flex flex-wrap gap-2">
                  {explanation?.matchedSignals?.map((sig, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-xs text-white/90 flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                      {sig}
                    </span>
                  ))}
                </div>
              </div>

              {/* Detailed Rationale */}
              <div className="space-y-1.5 p-3.5 rounded-xl bg-white/[0.02] border border-white/5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-white/50">
                  Engine Rationale
                </p>
                <p className="text-xs text-white/80 leading-relaxed font-normal">
                  {explanation?.sourceRationale}
                </p>
              </div>

              {/* Feedback Loop */}
              <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between">
                <span className="text-xs text-white/60">Is this recommendation accurate?</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleFeedback('up')}
                    disabled={feedbackGiven !== null}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all cursor-pointer ${
                      feedbackGiven === 'up'
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                        : 'bg-white/5 border-white/10 text-white/80 hover:bg-emerald-500/10 hover:text-emerald-300 hover:border-emerald-500/20'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>Accurate</span>
                  </button>
                  <button
                    onClick={() => handleFeedback('down')}
                    disabled={feedbackGiven !== null}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all cursor-pointer ${
                      feedbackGiven === 'down'
                        ? 'bg-red-500/20 border-red-500/40 text-red-300'
                        : 'bg-white/5 border-white/10 text-white/80 hover:bg-red-500/10 hover:text-red-300 hover:border-red-500/20'
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                    <span>Not for me</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 border-t border-white/[0.08] bg-[#0c0e13] flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Got it
          </button>
        </div>
      </motion.div>
    </div>
  );
};
