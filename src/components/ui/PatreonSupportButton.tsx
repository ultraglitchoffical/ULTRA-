import React from 'react';
import { ExternalLink } from 'lucide-react';
import { PATREON_URL, SUPPORT_COPY } from '../../config/support';
import { useTheme } from '../../context/ThemeContext';

const PATREON_LOGO_SRC = '/assets/aistudio/images__3_-removebg-preview_e6b361a1.svg';

interface PatreonSupportButtonProps {
  variant?: 'header' | 'mobile-drawer' | 'footer' | 'about';
  className?: string;
  onAfterClick?: () => void;
}

export const PatreonIcon: React.FC<{ isLight?: boolean; className?: string }> = ({
  isLight = false,
  className = 'w-3.5 h-3.5',
}) => (
  <img
    src={PATREON_LOGO_SRC}
    alt=""
    aria-hidden="true"
    draggable={false}
    className={`object-contain shrink-0 pointer-events-none select-none transition-[filter] duration-200 motion-reduce:transition-none brightness-0 ${
      isLight ? '' : 'invert'
    } ${className}`}
  />
);

export const PatreonSupportButton: React.FC<PatreonSupportButtonProps> = ({
  variant = 'header',
  className = '',
  onAfterClick,
}) => {
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  if (variant === 'mobile-drawer') {
    return (
      <a
        href={PATREON_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onAfterClick}
        aria-label={`${SUPPORT_COPY.buttonLabel} on Patreon (opens in a new tab)`}
        className={`w-full flex items-center justify-between p-2.5 rounded-2xl text-left text-xs font-semibold transition-all duration-200 motion-reduce:transition-none active:scale-[0.98] motion-reduce:active:scale-100 cursor-pointer border min-h-[44px] focus-visible:outline-none focus-visible:ring-2 ${
          isLight
            ? 'bg-black/[0.04] hover:bg-black/[0.09] active:bg-black/[0.12] border-black/10 hover:border-black/25 text-black focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:ring-offset-white'
            : 'bg-white/[0.05] hover:bg-white/[0.12] active:bg-white/[0.16] border-white/10 hover:border-white/25 text-white focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#07090F]'
        } ${className}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-7 h-7 rounded-full flex items-center justify-center border shrink-0 transition-colors duration-200 motion-reduce:transition-none ${
              isLight
                ? 'bg-white border-black/15'
                : 'bg-white/10 border-white/15'
            }`}
          >
            <PatreonIcon isLight={isLight} className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <p className={`font-bold text-xs truncate ${isLight ? 'text-black' : 'text-white'}`}>
              {SUPPORT_COPY.buttonLabel}
            </p>
            <p className={`text-[10px] truncate ${isLight ? 'text-black/70' : 'text-slate-400'}`}>
              Optional support via Patreon
            </p>
          </div>
        </div>
        <ExternalLink
          className={`w-3.5 h-3.5 shrink-0 ml-2 ${isLight ? 'text-black/50' : 'text-slate-400'}`}
          aria-hidden="true"
        />
      </a>
    );
  }

  if (variant === 'footer') {
    return (
      <a
        href={PATREON_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onAfterClick}
        aria-label={`${SUPPORT_COPY.buttonLabel} on Patreon (opens in a new tab)`}
        className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition-all duration-200 motion-reduce:transition-none active:scale-[0.97] motion-reduce:active:scale-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
          isLight
            ? 'bg-black/[0.04] hover:bg-black/[0.09] active:bg-black/[0.12] border-black/15 hover:border-black/30 text-black shadow-xs focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:ring-offset-white'
            : 'bg-[#12151C] hover:bg-[#1A1E28] active:bg-[#222734] border-white/15 hover:border-white/30 text-white shadow-sm focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#060709]'
        } ${className}`}
      >
        <PatreonIcon isLight={isLight} className="w-3.5 h-3.5" />
        <span>{SUPPORT_COPY.buttonLabel}</span>
        <ExternalLink
          className={`w-3 h-3 shrink-0 ${isLight ? 'text-black/55' : 'text-slate-400'}`}
          aria-hidden="true"
        />
      </a>
    );
  }

  if (variant === 'about') {
    return (
      <a
        href={PATREON_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onAfterClick}
        aria-label={`${SUPPORT_COPY.buttonLabel} on Patreon (opens in a new tab)`}
        className={`inline-flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 min-h-[44px] transition-all duration-200 motion-reduce:transition-none active:scale-[0.97] motion-reduce:active:scale-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
          isLight
            ? 'bg-white hover:bg-slate-100 active:bg-slate-200 border-black/15 hover:border-black/30 text-black shadow-sm focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:ring-offset-white'
            : 'bg-[#141720] hover:bg-[#1D2230] active:bg-[#252B3C] border-white/15 hover:border-white/35 text-white shadow-sm focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#04060A]'
        } ${className}`}
      >
        <PatreonIcon isLight={isLight} className="w-4 h-4" />
        <span>{SUPPORT_COPY.buttonLabel}</span>
        <ExternalLink
          className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-black/55' : 'text-slate-400'}`}
          aria-hidden="true"
        />
      </a>
    );
  }

  // Default 'header' variant — compact, theme-aware, native to ULTRA+ top bar
  return (
    <a
      href={PATREON_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onAfterClick}
      title={`${SUPPORT_COPY.buttonLabel} on Patreon`}
      aria-label={`${SUPPORT_COPY.buttonLabel} on Patreon (opens in a new tab)`}
      className={`inline-flex items-center justify-center gap-1.5 h-9 w-9 xl:w-auto xl:px-3 rounded-full border text-xs font-bold whitespace-nowrap shrink-0 transition-colors duration-200 motion-reduce:transition-none active:scale-[0.96] motion-reduce:active:scale-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
        isLight
          ? 'bg-black/[0.05] hover:bg-black/[0.1] active:bg-black/[0.13] border-black/10 hover:border-black/25 text-black focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:ring-offset-white'
          : 'bg-white/[0.06] hover:bg-white/[0.14] active:bg-white/[0.2] border-white/10 hover:border-white/25 text-slate-200 hover:text-white focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#060709]'
      } ${className}`}
    >
      <PatreonIcon isLight={isLight} className="w-3.5 h-3.5" />
      <span className="hidden 2xl:inline">{SUPPORT_COPY.buttonLabel}</span>
      <span className="hidden xl:inline 2xl:hidden">{SUPPORT_COPY.shortButtonLabel}</span>
    </a>
  );
};
