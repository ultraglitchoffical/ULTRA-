import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, Loader2, ChevronDown, CheckCircle2 } from 'lucide-react';
import { EASINGS, MOTION_DURATIONS } from '../../utils/motion';

interface InfiniteScrollSentinelProps {
  onLoadMore: () => void;
  hasMore: boolean;
  isLoadingMore: boolean;
  loadedCount?: number;
  totalApprox?: number;
  itemTypeLabel?: string;
  autoScroll?: boolean;
  onToggleAutoScroll?: () => void;
}

export const InfiniteScrollSentinel: React.FC<InfiniteScrollSentinelProps> = ({
  onLoadMore,
  hasMore,
  isLoadingMore,
  loadedCount,
  totalApprox,
  itemTypeLabel = 'titles',
  autoScroll = true,
  onToggleAutoScroll,
}) => {
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!autoScroll || !hasMore || isLoadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          onLoadMore();
        }
      },
      {
        root: null,
        rootMargin: '250px',
        threshold: 0.1,
      }
    );

    const currentTarget = sentinelRef.current;
    if (currentTarget) {
      observer.observe(currentTarget);
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget);
      }
    };
  }, [autoScroll, hasMore, isLoadingMore, onLoadMore]);

  return (
    <div ref={sentinelRef} className="w-full py-10 px-4 flex flex-col items-center justify-center">
      <AnimatePresence mode="wait">
        {isLoadingMore ? (
          <motion.div
            key="loading"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: MOTION_DURATIONS.NORMAL, ease: EASINGS.smoothOut }}
            className="flex flex-col items-center gap-3.5 gpu-render"
          >
            {/* Luminous Animated Pill Dock */}
            <div className="flex items-center gap-3 px-5 py-2.5 rounded-2xl bg-white/[0.08] border border-white/20 backdrop-blur-xl shadow-[0_0_25px_rgba(255,255,255,0.12)]">
              <Loader2 className="w-4 h-4 text-white animate-spin" />
              <span className="text-xs font-bold text-slate-200">
                Revealing more {itemTypeLabel} as you scroll...
              </span>
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
              </span>
            </div>

            {/* Shimmer skeleton wave preview */}
            <div className="flex items-center gap-1.5 opacity-60">
              <div className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              <div className="w-1.5 h-1.5 rounded-full bg-white/70 animate-pulse delay-75" />
              <div className="w-1.5 h-1.5 rounded-full bg-white/40 animate-pulse delay-150" />
            </div>
          </motion.div>
        ) : hasMore ? (
          <motion.div
            key="has-more"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: MOTION_DURATIONS.NORMAL, ease: EASINGS.smoothOut }}
            className="flex flex-col sm:flex-row items-center gap-3 text-center"
          >
            {/* Manual Button or Auto-Scroll Feedback */}
            <button
              onClick={onLoadMore}
              className="glossy-button-secondary px-6 py-2.5 rounded-xl text-xs font-bold text-slate-200 hover:text-white flex items-center gap-2 border border-white/15 hover:border-white/40 shadow-lg hover:shadow-[0_0_20px_rgba(255,255,255,0.15)] active:scale-[0.97] transition-all cursor-pointer"
            >
              <ChevronDown className="w-4 h-4 text-white" />
              <span>Explore More {itemTypeLabel.toUpperCase()}</span>
            </button>

            {loadedCount !== undefined && (
              <div className="px-3.5 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-[11px] font-semibold text-slate-400">
                Showing <strong className="text-white">{loadedCount}</strong>
                {totalApprox ? ` of ${totalApprox}+` : ''} {itemTypeLabel} • Scroll down to stream more
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="end-of-catalog"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: MOTION_DURATIONS.NORMAL, ease: EASINGS.smoothOut }}
            className="flex items-center gap-2.5 px-5 py-2.5 rounded-2xl bg-white/[0.04] border border-white/10 text-slate-400 text-xs font-medium"
          >
            <CheckCircle2 className="w-4 h-4 text-white" />
            <span>You've explored all featured {itemTypeLabel} in this collection</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
