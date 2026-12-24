import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldAlert, X, Sparkles, CheckCircle2 } from 'lucide-react';

export const AdBlockNoticeToast: React.FC = () => {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    // Automatically hide after 5 seconds
    const timer = setTimeout(() => {
      setIsVisible(false);
    }, 5000);

    return () => clearTimeout(timer);
  }, []);

  if (!isVisible) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 15, scale: 0.95 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className="fixed bottom-6 right-6 z-50 max-w-sm w-[calc(100vw-3rem)] p-4 rounded-xl bg-[#0C0E13]/96 border border-white/14 shadow-2xl overflow-hidden"
      >
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-white/[0.08] border border-white/12 text-white shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>

          <div className="flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white tracking-wide">
                Ad-Blocker Recommended
              </span>
              <button
                onClick={() => setIsVisible(false)}
                className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-snug">
              For a smoother experience on third-party streams, an ad-blocker extension is recommended.
            </p>
          </div>
        </div>

        {/* 5-second linear progress countdown bar */}
        <motion.div
          initial={{ width: '100%' }}
          animate={{ width: '0%' }}
          transition={{ duration: 5, ease: 'linear' }}
          className="absolute bottom-0 left-0 h-0.5 bg-white/70"
        />
      </motion.div>
    </AnimatePresence>
  );
};
