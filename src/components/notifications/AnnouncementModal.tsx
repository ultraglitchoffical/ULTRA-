import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Calendar, ShieldCheck, Megaphone } from 'lucide-react';
import { TEMPORARY_AD_ANNOUNCEMENT, TEMPORARY_AD_HOLIDAY_EXCLUSIONS, TEMPORARY_AD_SCHEDULE } from '../../config/temporaryAdCampaign';
import { useTheme } from '../../context/ThemeContext';

interface AnnouncementModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AnnouncementModal: React.FC<AnnouncementModalProps> = ({ isOpen, onClose }) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="temp-ad-announcement-title"
          data-tv-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
              isLight
                ? 'bg-white border-black/12 text-black'
                : 'bg-[#0C0E13] border-white/14 text-white'
            }`}
          >
            {/* Header */}
            <div className={`px-5 sm:px-6 py-4 border-b flex items-start justify-between gap-4 ${
              isLight ? 'border-black/10 bg-neutral-50' : 'border-white/10 bg-white/[0.02]'
            }`}>
              <div className="min-w-0 space-y-1">
                <div className={`flex items-center gap-2 text-xs font-semibold ${
                  isLight ? 'text-black/75' : 'text-amber-300'
                }`}>
                  <Megaphone className="w-3.5 h-3.5 shrink-0" />
                  <span>Official Announcement · December 21, 2026</span>
                </div>
                <h2
                  id="temp-ad-announcement-title"
                  className={`text-lg sm:text-xl font-bold tracking-tight ${
                    isLight ? 'text-black' : 'text-white'
                  }`}
                >
                  {TEMPORARY_AD_ANNOUNCEMENT.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                data-tv-modal-close="true"
                aria-label="Close announcement"
                className={`p-2 rounded-full border shrink-0 transition-colors cursor-pointer ${
                  isLight
                    ? 'border-black/12 text-black/75 hover:text-black hover:bg-black/5'
                    : 'border-white/12 text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="px-5 sm:px-6 py-5 overflow-y-auto space-y-4 text-sm leading-relaxed">
              {TEMPORARY_AD_ANNOUNCEMENT.paragraphs.map((paragraph, idx) => {
                const isQuestion = paragraph === 'Will this affect watching movies and TV?';
                const isSignOff = paragraph.startsWith('— ');
                return (
                  <p
                    key={idx}
                    className={
                      isQuestion
                        ? `font-bold text-base pt-1 ${isLight ? 'text-black' : 'text-white'}`
                        : isSignOff
                        ? `font-semibold pt-1 ${isLight ? 'text-black' : 'text-white'}`
                        : isLight
                        ? 'text-neutral-800'
                        : 'text-slate-200'
                    }
                  >
                    {paragraph}
                  </p>
                );
              })}

              {/* Schedule Summary */}
              <div className={`mt-4 pt-4 border-t grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs ${
                isLight ? 'border-black/10' : 'border-white/10'
              }`}>
                <div className={`rounded-xl border p-3 space-y-1 ${
                  isLight ? 'bg-neutral-50 border-black/10 text-neutral-800' : 'bg-white/[0.03] border-white/10 text-slate-200'
                }`}>
                  <div className="flex items-center gap-1.5 font-semibold">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span>Campaign Schedule (UTC)</span>
                  </div>
                  <p>Internal test: {TEMPORARY_AD_SCHEDULE.internalTestDate}</p>
                  <p>Public rollout: {TEMPORARY_AD_SCHEDULE.publicStartDate}</p>
                  <p>Automatic end: {TEMPORARY_AD_SCHEDULE.endDate}</p>
                </div>

                <div className={`rounded-xl border p-3 space-y-1 ${
                  isLight ? 'bg-neutral-50 border-black/10 text-neutral-800' : 'bg-white/[0.03] border-white/10 text-slate-200'
                }`}>
                  <div className="flex items-center gap-1.5 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Ad-Free Dates ({TEMPORARY_AD_HOLIDAY_EXCLUSIONS.length})</span>
                  </div>
                  <p>
                    {TEMPORARY_AD_HOLIDAY_EXCLUSIONS.map((h) => h.date).join(', ')}
                  </p>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className={`px-5 sm:px-6 py-3.5 border-t flex items-center justify-end ${
              isLight ? 'border-black/10 bg-neutral-50' : 'border-white/10 bg-white/[0.02]'
            }`}>
              <button
                type="button"
                onClick={onClose}
                className={`px-5 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-black text-white hover:bg-neutral-800'
                    : 'bg-white text-black hover:bg-neutral-200'
                }`}
              >
                Got it
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
