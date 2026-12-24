// ULTRA+ Pre-Playback Protection Screen
// Prominent player-area (and full-viewport Auto-FS) screen rendered BEFORE the external iframe mounts
// for the 5 eligible unsandboxed secondary providers (VidFast, ULTRAPLAYER/VidCore, VidRock, CinemaOS, Vidy).

import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Shield,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Play,
  Info,
  Minimize2
} from 'lucide-react';
import {
  browserProtectionService,
  type BrowserProtectionGuide
} from '../../services/browserProtectionService';

interface PlayerProtectionScreenProps {
  providerId: string;
  providerName: string;
  profileId?: string;
  isAutoFsActive?: boolean;
  onExitAutoFs?: () => void;
  onContinue: (dontShowAgain: boolean) => void;
  onOpenHelpCentre: () => void;
  onSwitchProvider?: (providerId: string) => void;
}

export const PlayerProtectionScreen: React.FC<PlayerProtectionScreenProps> = ({
  providerId,
  providerName,
  isAutoFsActive = false,
  onExitAutoFs,
  onContinue,
  onOpenHelpCentre,
  onSwitchProvider
}) => {
  const [guide, setGuide] = useState<BrowserProtectionGuide>(() =>
    browserProtectionService.getGuideForBrowser(browserProtectionService.detectBrowser().browser)
  );
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(false);
  const [showSteps, setShowSteps] = useState<boolean>(false);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    let active = true;
    browserProtectionService.getReport().then((report) => {
      if (!active) return;
      setGuide(browserProtectionService.getGuideForBrowser(report.browser));
    });
    return () => {
      active = false;
    };
  }, []);

  // Lock background page scroll and enforce 1:1 viewport scale while Auto-FS protection screen is active
  useEffect(() => {
    if (!isAutoFsActive) {
      return;
    }
    const wasClassPresent = document.documentElement.classList.contains('ultra-auto-fs-active');
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.documentElement.classList.add('ultra-auto-fs-active');
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onExitAutoFs) {
        onExitAutoFs();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (!wasClassPresent) {
        document.documentElement.classList.remove('ultra-auto-fs-active');
      }
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isAutoFsActive, onExitAutoFs]);

  const handlePrimaryRecommendationClick = () => {
    if (guide.isExternalAction && guide.officialUrl) {
      return; // Handled by native <a> tag
    }
    setShowSteps(true);
  };

  const handleContinueClick = () => {
    onContinue(dontShowAgain);
  };

  return (
    <div
      data-testid="player-protection-screen"
      data-provider-id={providerId}
      data-auto-fs={isAutoFsActive ? 'true' : 'false'}
      data-tv-zone="watch-protection-screen"
      role="region"
      aria-label="ULTRA+ Player Protection"
      className={
        isAutoFsActive
          ? '!fixed !top-0 !left-0 !right-0 !bottom-0 !w-screen !h-[100dvh] !max-w-none !max-h-none !min-h-0 !m-0 !aspect-auto !z-[9999] !rounded-none !border-0 bg-black overflow-y-auto overflow-x-hidden flex items-start sm:items-center justify-center pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]'
          : 'relative w-full aspect-video max-h-[82vh] min-h-[420px] sm:min-h-[460px] md:min-h-[500px] lg:min-h-[540px] xl:min-h-[600px] bg-black rounded-2xl overflow-y-auto overflow-x-hidden border border-white/10 shadow-2xl flex items-start sm:items-center justify-center p-4 sm:p-6 md:p-8'
      }
    >
      {/* Subtle dark radial backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed sm:absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.06),transparent_55%)]"
      />

      {/* Exit Auto-FS control when shown in full-viewport Auto-FS mode */}
      {isAutoFsActive && onExitAutoFs && (
        <button
          type="button"
          onClick={onExitAutoFs}
          className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
          aria-label="Exit Auto-FS"
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span>Exit Auto-FS</span>
        </button>
      )}

      <div className="relative z-10 w-full max-w-2xl mx-auto flex flex-col gap-4 sm:gap-5 text-white my-auto pt-8 sm:pt-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start gap-3.5 sm:gap-4 text-center sm:text-left items-center sm:items-start">
          <motion.div
            initial={shouldReduceMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.72 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }
            }
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/[0.06] border border-white/15 flex items-center justify-center shrink-0"
          >
            <Shield className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
          </motion.div>
          <div className="space-y-1.5 min-w-0">
            <p className="text-[10px] sm:text-[11px] font-bold tracking-[0.2em] uppercase text-white/60">
              ULTRA+ Player Protection
            </p>
            <h2 className="text-xl sm:text-2xl md:text-[26px] font-extrabold tracking-tight text-white leading-tight">
              Before you start watching
            </h2>
            <p className="text-xs sm:text-sm text-white/75 leading-relaxed max-w-xl">
              This external player ({providerName}) may display advertisements, pop-ups or unwanted redirects. We recommend protecting your browsing experience before continuing.
            </p>
          </div>
        </div>

        {/* Browser-Specific Recommendation Card */}
        <div className="rounded-xl bg-white/[0.04] border border-white/12 p-4 sm:p-5 space-y-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                {guide.browserDisplayName} Guidance
              </span>
              <span className="text-[11px] text-white/50">
                {guide.mode === 'extension'
                  ? 'Official Extension'
                  : guide.mode === 'builtin'
                  ? 'Built-in Browser Protection'
                  : 'General Guidance'}
              </span>
            </div>
            <h3 className="text-sm sm:text-base font-bold text-white">
              {guide.recommendationTitle}
            </h3>
            <p className="text-xs text-white/75 leading-relaxed">
              {guide.recommendationSummary}
            </p>
          </div>

          {/* Expandable 4-Step Setup Instructions */}
          <div>
            <button
              type="button"
              onClick={() => setShowSteps((prev) => !prev)}
              aria-expanded={showSteps}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/80 hover:text-white transition-colors cursor-pointer"
            >
              {showSteps ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              <span>{showSteps ? 'Hide setup steps' : guide.stepsTitle}</span>
            </button>

            {showSteps && (
              <ol className="mt-2.5 space-y-1.5 pl-4 list-decimal text-xs text-white/75 leading-relaxed border-t border-white/10 pt-2.5">
                {guide.steps.map((step, index) => (
                  <li key={index}>{step}</li>
                ))}
              </ol>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
          {guide.isExternalAction && guide.officialUrl ? (
            <a
              href={guide.officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white text-black hover:bg-white/90 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              <span>{guide.actionLabel}</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>
          ) : (
            <button
              type="button"
              onClick={handlePrimaryRecommendationClick}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white text-black hover:bg-white/90 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              <Shield className="w-4 h-4 shrink-0" />
              <span>{guide.actionLabel}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleContinueClick}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/20 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 shrink-0" />
            <span>Continue to player</span>
          </button>
        </div>

        {/* Preference Checkbox & Help Centre Link */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1 text-xs">
          <label className="inline-flex items-center gap-2 text-white/75 hover:text-white cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="w-4 h-4 rounded border-white/30 bg-black accent-white cursor-pointer"
            />
            <span>Don&apos;t show this again</span>
          </label>

          <div className="flex items-center gap-3 flex-wrap">
            {onSwitchProvider && (
              <button
                type="button"
                onClick={() => onSwitchProvider('cinezo')}
                className="text-white/65 hover:text-white underline underline-offset-4 transition-colors cursor-pointer"
              >
                Switch to Cinezo
              </button>
            )}
            <button
              type="button"
              onClick={onOpenHelpCentre}
              className="inline-flex items-center gap-1.5 text-white/75 hover:text-white underline underline-offset-4 transition-colors cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Protect Your Playback Experience</span>
            </button>
          </div>
        </div>

        {/* Honest Limitation Notice */}
        <div className="flex items-start gap-2 pt-2 border-t border-white/10 text-[11px] text-white/50 leading-relaxed">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-white/45" />
          <p>{guide.disclaimer}</p>
        </div>
      </div>
    </div>
  );
};
