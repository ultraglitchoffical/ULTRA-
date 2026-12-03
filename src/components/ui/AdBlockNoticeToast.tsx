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
        className="fixed bottom-6 right-6 z-50 max-w-sm w-[calc(100vw-3rem)] p-4 rounded-2xl bg-slate-900/95 border border-white/30 shadow-2xl shadow-white/50 backdrop-blur-xl overflow-hidden gpu-render"
      >
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-gradient-to-br from-white/20 to-white/20 border border-white/30 text-white shrink-0">
            <ShieldAlert className="w-5 h-5 animate-pulse" />
          </div>

          <div className="flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-white tracking-wide uppercase flex items-center gap-1.5">
                <span>AdBlock Recommended</span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-white/20 text-white border border-white/30">
                  Tip
                </span>
              </span>
              <button
                onClick={() => setIsVisible(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              For a smooth, uninterrupted experience on third-party streams, using an AdBlocker extension is recommended.
            </p>
          </div>
        </div>

        {/* 5-second linear progress countdown bar */}
        <motion.div
          initial={{ width: '100%' }}
          animate={{ width: '0%' }}
          transition={{ duration: 5, ease: 'linear' }}
          className="absolute bottom-0 left-0 h-1 bg-gradient-to-r from-white via-white to-white"
        />
      </motion.div>
    </AnimatePresence>
  );
};
