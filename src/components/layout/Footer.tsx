import React, { useState } from 'react';
import { UltraPlusLogo } from '../ui/UltraPlusLogo';
import { UltraglitchLogo } from '../ui/UltraglitchLogo';
import { Globe } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import { LanguageSelectorModal } from '../ui/LanguageSelectorModal';
import { useTheme } from '../../context/ThemeContext';
import { PatreonSupportButton } from '../ui/PatreonSupportButton';
import { SUPPORT_COPY } from '../../config/support';

interface FooterProps {
  onNavigate: (path: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const { currentLanguage } = useLanguage();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';
  const [isLanguageModalOpen, setIsLanguageModalOpen] = useState(false);

  return (
    <footer
      className={`w-full border-t mt-auto relative z-10 text-[var(--ultra-text-primary)] backdrop-blur-md ${
        isLight
          ? 'border-black/[0.08] bg-gradient-to-b from-transparent via-white/45 to-white/75'
          : 'border-white/[0.06] bg-gradient-to-b from-transparent via-black/20 to-black/45'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 md:gap-12 mb-12">
          
          <div className="md:col-span-1 flex flex-col space-y-4">
            <button onClick={() => onNavigate('/')} className="inline-block text-left">
              <UltraPlusLogo size="md" />
            </button>
            <p className="text-xs text-[var(--ultra-text-secondary)] max-w-xs mt-2 leading-relaxed">
              Next-generation cinematic streaming discovery, personalized entertainment, and metadata intelligence.
            </p>

            {/* Developed & Operated by ULTRAGLITCH */}
            <div className="pt-1">
              <span className="text-[9px] uppercase tracking-wider text-[var(--ultra-text-tertiary)] block mb-1 font-semibold">
                Developed &amp; operated by
              </span>
              <UltraglitchLogo size="xs" />
            </div>

            {/* Language Selector in Footer */}
            <div className="pt-2">
              <button
                onClick={() => setIsLanguageModalOpen(true)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer shadow-sm ${
                  isLight
                    ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/10 text-black'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 hover:border-white/20 text-slate-300 hover:text-white'
                }`}
              >
                <Globe className={`w-3.5 h-3.5 ${isLight ? 'text-black' : 'text-indigo-400'}`} />
                <span>Language: {currentLanguage.nativeName} ({currentLanguage.name})</span>
              </button>
            </div>
          </div>

          <div className="md:col-span-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ultra-text-primary)] mb-4">Explore</h4>
            <ul className="space-y-2.5">
              <li><button onClick={() => onNavigate('/movies')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Movies</button></li>
              <li><button onClick={() => onNavigate('/series')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Series</button></li>
              <li><button onClick={() => onNavigate('/4k-discovery')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">4K Discovery</button></li>
              <li><button onClick={() => onNavigate('/4k-watch-test')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">4K Watch Test</button></li>
              <li><button onClick={() => onNavigate('/browse-providers')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Browse by Provider</button></li>
              <li><button onClick={() => onNavigate('/genres')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Genres</button></li>
              <li><button onClick={() => onNavigate('/party')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Watch Party</button></li>
            </ul>
          </div>

          <div className="md:col-span-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ultra-text-primary)] mb-4">Company</h4>
            <ul className="space-y-2.5">
              <li><button onClick={() => onNavigate('/about')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">About ULTRA+</button></li>
              <li><button onClick={() => onNavigate('/install')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Install ULTRA+ App</button></li>
              <li><button onClick={() => onNavigate('/status')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">System Status</button></li>
            </ul>
          </div>

          <div className="md:col-span-1">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ultra-text-primary)] mb-4">Legal & Transparency</h4>
            <ul className="space-y-2.5">
              <li><button onClick={() => onNavigate('/legal?tab=terms')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Terms &amp; Conditions (Dec 2026)</button></li>
              <li><button onClick={() => onNavigate('/legal?tab=privacy')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Privacy & Data Rights</button></li>
              <li><button onClick={() => onNavigate('/legal?tab=cookies')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Cookies & Local Storage</button></li>
              <li><button onClick={() => onNavigate('/legal?tab=copyright')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors flex items-center gap-1.5"><span>Copyright & Takedown</span><span className="text-[10px] px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-400 font-bold">Intake</span></button></li>
              <li><button onClick={() => onNavigate('/legal?tab=transparency')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Transparency Center</button></li>
              <li><button onClick={() => onNavigate('/legal?tab=acceptable-use')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Acceptable Use</button></li>
              <li><button onClick={() => onNavigate('/legal?tab=review-register')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Legal Review Register</button></li>
              <li><button onClick={() => onNavigate('/legal?tab=faq')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Legal FAQ</button></li>
              <li><button onClick={() => onNavigate('/contact')} className="text-sm text-[var(--ultra-text-secondary)] hover:text-[var(--ultra-text-primary)] transition-colors">Official Desks & Support</button></li>
            </ul>
          </div>

        </div>

        {/* Voluntary Patreon Support Strip */}
        <div
          className={`mb-8 p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isLight
              ? 'bg-black/[0.025] border-black/10'
              : 'bg-white/[0.025] border-[var(--ultra-border-subtle)]'
          }`}
        >
          <div className="space-y-1 max-w-2xl">
            <p className="text-sm font-bold text-[var(--ultra-text-primary)]">
              {SUPPORT_COPY.footerPrompt}
            </p>
            <p className="text-xs text-[var(--ultra-text-secondary)] leading-relaxed">
              {SUPPORT_COPY.voluntaryDisclosure}
            </p>
          </div>
          <PatreonSupportButton variant="footer" />
        </div>

        <div className="pt-8 border-t border-[var(--ultra-border-subtle)] flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-3.5">
              <a
                href="https://www.themoviedb.org"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center opacity-80 hover:opacity-100 transition-opacity"
                title="The Movie Database (TMDB)"
              >
                <img 
                  src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" 
                  alt="TMDB Logo" 
                  className="h-3.5"
                />
              </a>
              <a
                href="https://www.imdb.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center opacity-90 hover:opacity-100 transition-opacity"
                title="Internet Movie Database (IMDb)"
              >
                <img 
                  src="/imdb_logo.svg" 
                  alt="IMDb Logo" 
                  className="h-5"
                />
              </a>
            </div>
            <p className="text-[10px] text-[var(--ultra-text-tertiary)] max-w-lg leading-relaxed">
              This product uses the TMDB & IMDb API data but is not endorsed or certified by TMDB or IMDb. 
              ULTRA+ integrates multi-source metadata, artwork archives, and verified ratings intelligence.
            </p>
          </div>
          <div className="text-center md:text-right shrink-0">
            <p className="text-xs text-[var(--ultra-text-secondary)] font-medium">
              ULTRA+ is developed and operated by <span className="font-ultraglitch font-bold text-[var(--ultra-text-primary)] tracking-wider">ULTRAGLITCH</span>.
            </p>
            <p className="text-[11px] text-[var(--ultra-text-tertiary)] mt-0.5">
              © 2026 ULTRAGLITCH. All rights reserved.
            </p>
          </div>
        </div>
      </div>

      <LanguageSelectorModal
        isOpen={isLanguageModalOpen}
        onClose={() => setIsLanguageModalOpen(false)}
      />
    </footer>
  );
};
