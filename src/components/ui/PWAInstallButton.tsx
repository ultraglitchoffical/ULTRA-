import React from 'react';
import { Download, Smartphone, CheckCircle2, ArrowRight } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useTheme } from '../../context/ThemeContext';

interface PWAInstallButtonProps {
  variant?: 'header' | 'compact' | 'menu-item' | 'full';
  className?: string;
  onNavigate?: (path: string) => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  className = '',
  onNavigate
}) => {
  const { isInstallable, isInstalled } = usePWAInstall();
  const { themeMode } = useTheme();
  const isLight = themeMode === 'white' || themeMode === 'pearl';

  const openInstallPage = () => {
    if (onNavigate) {
      onNavigate('/install');
    } else {
      window.location.hash = '/install';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Suppress compact topbar CTA if already running inside the installed standalone PWA
  if (isInstalled && (variant === 'header' || variant === 'compact')) {
    return null;
  }

  if (variant === 'menu-item') {
    return (
      <button
        role="menuitem"
        data-arrow-item="true"
        onClick={openInstallPage}
        className={`w-full flex items-center justify-between p-2.5 rounded-2xl text-left text-xs font-semibold transition-all cursor-pointer border ${
          isLight
            ? 'bg-black/[0.04] hover:bg-black/[0.08] border-black/10 hover:border-black/20 text-black'
            : 'bg-white/[0.05] hover:bg-white/[0.12] border-white/10 hover:border-white/20 text-white'
        } ${className}`}
      >
        <div className="flex items-center gap-2.5">
          <div className={`w-6 h-6 rounded-full flex items-center justify-center border ${
            isLight
              ? 'bg-white text-black border-black/15'
              : 'bg-white/10 text-white border-white/15'
          }`}>
            {isInstalled ? <CheckCircle2 className={`w-3.5 h-3.5 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} /> : <Download className="w-3.5 h-3.5" />}
          </div>
          <div>
            <p className={`font-bold text-xs ${isLight ? 'text-black' : 'text-white'}`}>
              {isInstalled ? 'ULTRA+ App Installed' : 'Install ULTRA+ App'}
            </p>
            <p className={`text-[10px] ${isLight ? 'text-black/70' : 'text-slate-400'}`}>
              {isInstalled ? 'View offline cache & app status' : 'Dedicated standalone web app'}
            </p>
          </div>
        </div>
        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
          isLight
            ? 'bg-black/[0.06] text-black border-black/15'
            : 'bg-white/10 text-slate-200 border-white/15'
        }`}>
          PWA
        </span>
      </button>
    );
  }

  if (variant === 'compact') {
    return (
      <button
        onClick={openInstallPage}
        className={`p-2 rounded-full active:scale-95 border transition-all shadow-sm cursor-pointer flex items-center justify-center group ${
          isLight
            ? 'bg-black/[0.04] hover:bg-black/[0.09] border-black/10 text-black'
            : 'bg-white/5 hover:bg-white/15 border-white/10 hover:border-white/25 text-slate-300 hover:text-white'
        } ${className}`}
        title="Install ULTRA+ Web App"
        aria-label="Install ULTRA+ App"
      >
        <Download className={`w-4 h-4 transition-colors ${isLight ? 'text-black' : 'text-slate-200 group-hover:text-white'}`} />
      </button>
    );
  }

  if (variant === 'full') {
    return (
      <div className={`p-5 rounded-3xl border shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
        isLight
          ? 'bg-white border-black/10 shadow-[0_12px_36px_rgba(0,0,0,0.06)]'
          : 'bg-[#0B0D13] border-white/12'
      } ${className}`}>
        <div className="flex items-center gap-3.5">
          <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
            isLight
              ? 'bg-black/[0.04] border-black/10 text-black'
              : 'bg-white/[0.06] border-white/12 text-white'
          }`}>
            {isInstalled ? <CheckCircle2 className={`w-6 h-6 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} /> : <Smartphone className="w-6 h-6" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className={`text-sm font-black tracking-tight ${isLight ? 'text-black' : 'text-white'}`}>
                {isInstalled ? 'ULTRA+ Standalone App Active' : 'Install ULTRA+ Application'}
              </h4>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                isLight
                  ? 'bg-black/[0.06] text-black border-black/15'
                  : 'bg-white/10 text-slate-200 border-white/15'
              }`}>
                {isInstalled ? 'INSTALLED' : isInstallable ? 'READY' : 'PWA'}
              </span>
            </div>
            <p className={`text-xs mt-0.5 ${isLight ? 'text-black/75' : 'text-slate-400'}`}>
              {isInstalled
                ? 'Inspect offline storage quota, Service Worker readiness, and standalone app status.'
                : 'Fullscreen cinematic streaming, zero URL bars, faster load times, and offline caching.'}
            </p>
          </div>
        </div>
        <button
          onClick={openInstallPage}
          data-keep-white={isLight ? 'true' : undefined}
          className={`px-5 py-2.5 rounded-2xl font-extrabold text-xs tracking-wide transition-all shadow-lg active:scale-95 flex items-center gap-2 shrink-0 cursor-pointer self-stretch sm:self-auto justify-center ${
            isLight
              ? 'bg-black hover:bg-neutral-800 text-white'
              : 'bg-white hover:bg-neutral-200 text-black'
          }`}
        >
          <span>{isInstalled ? 'App Status' : 'Open Install Page'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  // Default 'header' variant
  return (
    <button
      onClick={openInstallPage}
      className={`hidden lg:inline-flex items-center justify-center gap-1.5 h-9 w-9 xl:w-auto xl:px-3 rounded-full border text-xs font-bold whitespace-nowrap shrink-0 transition-colors active:scale-95 cursor-pointer ${
        isLight
          ? 'bg-black/[0.05] hover:bg-black/[0.1] border-black/10 text-black'
          : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/10 hover:border-white/25 text-slate-200 hover:text-white'
      } ${className}`}
      title="Install ULTRA+ App"
      aria-label="Install ULTRA+ App"
    >
      <Download className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-black' : 'text-slate-200'}`} />
      <span className="hidden xl:inline 2xl:hidden">Install</span>
      <span className="hidden 2xl:inline">Install App</span>
    </button>
  );
};
