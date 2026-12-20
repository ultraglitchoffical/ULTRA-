// ULTRA+ Global Language Selector Modal
// Integrated with Google Translate with 180+ World, Regional, and Indigenous Languages

import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Globe,
  Search,
  Check,
  RotateCcw,
  X,
  Sparkles,
  ExternalLink,
  Layers
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, SupportedLanguage, searchLanguages } from '../../data/languagesData';
import { useLanguage } from '../../hooks/useLanguage';

interface LanguageSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LanguageSelectorModal: React.FC<LanguageSelectorModalProps> = ({ isOpen, onClose }) => {
  const { currentLanguage, changeLanguage, resetLanguage } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeRegion, setActiveRegion] = useState<string>('popular');

  const filteredLanguages = useMemo(() => {
    return searchLanguages(searchQuery, activeRegion);
  }, [searchQuery, activeRegion]);

  if (!isOpen) return null;

  const handleSelectLanguage = (lang: SupportedLanguage) => {
    changeLanguage(lang.code);
    onClose();
  };

  const handleResetToEnglish = () => {
    resetLanguage();
    onClose();
  };

  const regions = [
    { id: 'popular', label: 'Popular (28)' },
    { id: 'all', label: `All (${SUPPORTED_LANGUAGES.length})` },
    { id: 'europe', label: 'Europe' },
    { id: 'asia', label: 'Asia & Pacific' },
    { id: 'africa', label: 'Africa' },
    { id: 'americas', label: 'Americas' },
    { id: 'middle_east', label: 'Middle East' }
  ];

  return (
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose Language"
        data-tv-modal="true"
        className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-xl"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="relative w-full max-w-3xl max-h-[88vh] bg-[#0A0D14] border border-white/10 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-200"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-white/10 bg-white/[0.02]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shadow-inner">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span>Choose Language</span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                    Google Translate
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  Select from {SUPPORTED_LANGUAGES.length}+ languages to instantly translate ULTRA+.
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              data-tv-modal-close="true"
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search Input & Controls */}
          <div className="p-4 border-b border-white/10 bg-black/40 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search languages by English name, native script, or code (e.g. Spanish, 日本語, Swahili, ar)..."
                className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-white/5 border border-white/10 focus:border-indigo-500 focus:bg-white/10 text-white placeholder-slate-500 text-xs focus:outline-none transition-all"
                autoFocus
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Region Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
              {regions.map(r => (
                <button
                  key={r.id}
                  onClick={() => setActiveRegion(r.id)}
                  className={`px-3 py-1.5 rounded-xl font-medium whitespace-nowrap transition-all cursor-pointer text-xs ${
                    activeRegion === r.id
                      ? 'bg-indigo-600 text-white font-bold shadow-md shadow-indigo-900/30'
                      : 'bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {/* Active Language Bar & Reset Button */}
          <div className="px-5 py-2.5 bg-indigo-950/20 border-b border-white/5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Current Language:</span>
              <span className="px-2 py-0.5 rounded-lg bg-indigo-500/20 text-indigo-300 font-bold border border-indigo-500/30 flex items-center gap-1.5">
                <span>{currentLanguage.flag}</span>
                <span>{currentLanguage.nativeName} ({currentLanguage.name})</span>
              </span>
            </div>

            {currentLanguage.code !== 'en' && (
              <button
                onClick={handleResetToEnglish}
                className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to English</span>
              </button>
            )}
          </div>

          {/* Languages Grid */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 max-h-[460px]">
            {filteredLanguages.length === 0 ? (
              <div className="py-12 text-center text-slate-500 space-y-2">
                <Globe className="w-8 h-8 mx-auto text-slate-600" />
                <p className="text-sm">No languages matched &quot;{searchQuery}&quot;</p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setActiveRegion('all');
                  }}
                  className="text-xs text-indigo-400 hover:underline"
                >
                  View all {SUPPORTED_LANGUAGES.length} languages
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 sm:gap-2.5">
                {filteredLanguages.map(lang => {
                  const isSelected = currentLanguage.code.toLowerCase() === lang.code.toLowerCase();

                  return (
                    <button
                      key={lang.code}
                      onClick={() => handleSelectLanguage(lang)}
                      className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between group cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-lg shadow-indigo-950/40 ring-1 ring-indigo-500/50'
                          : 'bg-white/[0.02] hover:bg-white/[0.07] border-white/10 hover:border-white/20 text-slate-300 hover:text-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span className="text-lg leading-none">{lang.flag}</span>
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white/5 border border-white/10 text-slate-400 uppercase">
                            {lang.code}
                          </span>
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 text-indigo-400" />
                          )}
                        </div>
                      </div>

                      <div className="mt-2 space-y-0.5 min-w-0">
                        <p className="text-xs font-bold truncate leading-tight group-hover:text-indigo-300 transition-colors">
                          {lang.nativeName}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {lang.name}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer Note */}
          <div className="p-4 border-t border-white/10 bg-white/[0.02] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
              <p className="text-[11px] leading-tight">
                Google Translate instantly converts movie summaries, interface elements, menus, and subtitles.
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
