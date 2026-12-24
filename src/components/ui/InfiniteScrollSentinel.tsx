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
      observer.disconnect();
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
            className="flex flex-col items-center gap-3.5"
          >
            <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#111318] border border-white/12">
              <Loader2 className="w-4 h-4 text-white animate-spin" />
              <span className="text-xs font-medium text-slate-200">
                Loading more {itemTypeLabel}…
              </span>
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
            {/* Manual Button */}
            <button
              onClick={onLoadMore}
              className="px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-[#14171F] hover:bg-[#1E222D] border border-white/15 hover:border-white/30 flex items-center gap-2 active:scale-[0.98] transition-colors cursor-pointer"
            >
              <ChevronDown className="w-4 h-4 text-white" />
              <span>Load more {itemTypeLabel}</span>
            </button>

            {loadedCount !== undefined && (
              <p className="text-xs text-slate-300">
                Showing <strong className="text-white">{loadedCount}</strong>
                {totalApprox ? ` of ${totalApprox}+` : ''} {itemTypeLabel}
              </p>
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
