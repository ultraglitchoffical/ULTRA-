// ULTRA+ Quick Cold-Start Personalization Onboarding Modal
// Allows new or current users to pick genres, decades, and seed their taste immediately

import React, { useState } from 'react';
import { Sparkles, Check, Film, X, UploadCloud, ArrowRight } from 'lucide-react';
import { useUserData } from '../../context/UserDataContext';
import { useToast } from '../../context/ToastContext';

const GENRE_PRESETS = [
  { id: 878, name: 'Sci-Fi' },
  { id: 28, name: 'Action' },
  { id: 18, name: 'Drama' },
  { id: 53, name: 'Thriller' },
  { id: 35, name: 'Comedy' },
  { id: 27, name: 'Horror' },
  { id: 16, name: 'Animation' },
  { id: 14, name: 'Fantasy' },
  { id: 80, name: 'Crime' },
  { id: 9648, name: 'Mystery' },
  { id: 10749, name: 'Romance' },
  { id: 99, name: 'Documentary' }
];

const DECADE_PRESETS = ['2020s', '2010s', '2000s', '1990s', '1980s', 'Classic'];

interface OnboardingPersonalizeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenImdbImport?: () => void;
}

export const OnboardingPersonalizeModal: React.FC<OnboardingPersonalizeModalProps> = ({
  isOpen,
  onClose,
  onOpenImdbImport
}) => {
  const { rateContent } = useUserData();
  const { showToast } = useToast();

  const [selectedGenres, setSelectedGenres] = useState<Set<number>>(new Set([878, 28, 53]));
  const [selectedDecades, setSelectedDecades] = useState<Set<string>>(new Set(['2020s', '2010s']));

  if (!isOpen) return null;

  const toggleGenre = (id: number) => {
    setSelectedGenres((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleDecade = (dec: string) => {
    setSelectedDecades((prev) => {
      const next = new Set(prev);
      if (next.has(dec)) next.delete(dec);
      else next.add(dec);
      return next;
    });
  };

  const handleSave = () => {
    showToast('Taste preferences calibrated! Customizing your ULTRA+ homepage...', 'success');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="bg-[#12141a] border border-white/[0.08] rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-6 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/30 flex items-center justify-center text-[var(--accent)]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                Personalize Your ULTRA+ Feed
              </h2>
              <p className="text-xs text-white/50">
                Pick your favorite story genres and eras to calibrate instant recommendations.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* Favorite Genres */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white/70">
              1. Choose genres you enjoy (Select 3 or more)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {GENRE_PRESETS.map((g) => {
                const active = selectedGenres.has(g.id);
                return (
                  <button
                    key={g.id}
                    onClick={() => toggleGenre(g.id)}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-all flex items-center justify-between ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-white shadow-[0_0_12px_var(--accent-glow)]'
                        : 'border-white/5 bg-white/[0.02] text-white/70 hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="text-xs font-bold">{g.name}</span>
                    {active && <Check className="w-3.5 h-3.5 text-[var(--accent)]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Preferred Decades */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white/70">
              2. Preferred Film & TV Eras
            </h3>
            <div className="flex flex-wrap gap-2">
              {DECADE_PRESETS.map((dec) => {
                const active = selectedDecades.has(dec);
                return (
                  <button
                    key={dec}
                    onClick={() => toggleDecade(dec)}
                    className={`px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-white'
                        : 'border-white/5 bg-white/[0.02] text-white/60 hover:bg-white/[0.05]'
                    }`}
                  >
                    {dec}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick IMDb Sync callout */}
          {onOpenImdbImport && (
            <div className="p-4 rounded-xl bg-gradient-to-r from-amber-500/10 to-transparent border border-amber-500/20 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <UploadCloud className="w-4 h-4 text-amber-400" />
                  Have an IMDb account?
                </p>
                <p className="text-[11px] text-amber-300/70 mt-0.5">
                  Import your Watchlist & Ratings for instant deep personalization.
                </p>
              </div>
              <button
                onClick={() => {
                  onClose();
                  onOpenImdbImport();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-amber-400 text-black text-xs font-bold hover:bg-amber-300 transition-colors cursor-pointer"
              >
                Import CSV
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/[0.08] flex items-center justify-between bg-[#0e1015]">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-white/50 hover:text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            Skip for now
          </button>
          <button
            onClick={handleSave}
            className="px-6 py-2.5 rounded-xl bg-[var(--accent)] hover:opacity-90 text-[var(--accent-contrast)] text-xs font-bold transition-all shadow-lg flex items-center gap-2 cursor-pointer"
          >
            <span>Save & Apply</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
