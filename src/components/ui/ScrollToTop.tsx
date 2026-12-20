import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowUp } from 'lucide-react';
import { EASINGS, MOTION_DURATIONS } from '../../utils/motion';

export const ScrollToTop: React.FC = () => {
  const [isVisible, setIsVisible] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    let ticking = false;
    let rafId: number | null = null;

    const handleScroll = () => {
      if (!ticking) {
        ticking = true;
        rafId = window.requestAnimationFrame(() => {
          ticking = false;
          const scrollTop = window.scrollY || document.documentElement.scrollTop;
          const nextVisible = scrollTop > 300;
          setIsVisible((prev) => (prev === nextVisible ? prev : nextVisible));

          if (scrollTop > 200) {
            const docHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
            if (docHeight > 0) {
              const rawProgress = Math.min(100, Math.max(0, (scrollTop / docHeight) * 100));
              const progress = Math.round(rawProgress);
              setScrollProgress((prev) => (Math.abs(prev - progress) >= 2 ? progress : prev));
            }
          } else {
            setScrollProgress((prev) => (prev === 0 ? prev : 0));
          }
        });
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: 16 }}
          transition={{ duration: MOTION_DURATIONS.NORMAL, ease: EASINGS.smoothOut }}
          className="fixed bottom-20 sm:bottom-8 right-5 sm:right-8 z-40"
        >
          <button
            onClick={scrollToTop}
            aria-label="Scroll back to top"
            className="group relative flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-black/75 hover:bg-black/90 text-slate-200 hover:text-white border border-white/20 hover:border-white/50 backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,0.6)] hover:shadow-[0_0_20px_rgba(255,255,255,0.25)] transition-all cursor-pointer active:scale-95"
            title="Scroll to top"
          >
            {/* Circular Progress Track */}
            <svg className="absolute inset-0 w-full h-full -rotate-90 p-1 pointer-events-none" viewBox="0 0 36 36">
              <circle
                cx="18"
                cy="18"
                r="15.5"
                fill="none"
                className="stroke-white/10"
                strokeWidth="2"
              />
              <circle
                cx="18"
                cy="18"
                r="15.5"
                fill="none"
                className="stroke-white transition-all duration-150"
                strokeWidth="2"
                strokeDasharray={100}
                strokeDashoffset={100 - scrollProgress}
                strokeLinecap="round"
              />
            </svg>

            <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5 transition-transform duration-200 group-hover:-translate-y-0.5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
