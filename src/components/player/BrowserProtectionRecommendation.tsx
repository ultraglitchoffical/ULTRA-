// ULTRA+ Non-Mandatory Browser Protection Recommendation Banner / Toast
// Respectful, non-blocking, accessible, with real conservative detection and user control

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldAlert, Shield, X, Info, ChevronRight, Check } from 'lucide-react';
import {
  browserProtectionService,
  BrowserDetectionResult,
  ProviderRiskInfo,
  PROVIDER_COMPATIBILITY_MATRIX
} from '../../services/browserProtectionService';
import { useAuth } from '../../context/AuthContext';
import { PlaybackProtectionModal } from './PlaybackProtectionModal';

interface BrowserProtectionRecommendationProps {
  providerId: string;
}

export const BrowserProtectionRecommendation: React.FC<BrowserProtectionRecommendationProps> = ({
  providerId
}) => {
  const { activeProfile } = useAuth();
  const [isVisible, setIsVisible] = useState(false);
  const [report, setReport] = useState<BrowserDetectionResult | null>(null);
  const [providerRisk, setProviderRisk] = useState<ProviderRiskInfo | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;

    // Check if recommendation should be surfaced
    browserProtectionService
      .shouldShowRecommendation(providerId, activeProfile?.id)
      .then(({ shouldShow, report: detectionReport, providerRisk: risk }) => {
        if (!isMounted) return;
        setReport(detectionReport);
        setProviderRisk(risk);
        // Only show if not dismissed for this session
        if (shouldShow && !browserProtectionService.isSessionDismissed(activeProfile?.id)) {
          setIsVisible(true);
        } else {
          setIsVisible(false);
        }
      })
      .catch(() => {
        if (isMounted) setIsVisible(false);
      });

    return () => {
      isMounted = false;
    };
  }, [providerId, activeProfile?.id]);

  const handleContinueAnyway = () => {
    setIsVisible(false);
    browserProtectionService.dismissForSession(activeProfile?.id);
  };

  const handleDontShowAgain = () => {
    setIsVisible(false);
    browserProtectionService.dismissPermanently(activeProfile?.id);
  };

  const handleLearnMore = () => {
    setIsModalOpen(true);
  };

  if (!isVisible && !isModalOpen) return null;

  const isOpera = report?.isOpera || false;

  return (
    <>
      <AnimatePresence>
        {isVisible && (
          <motion.aside
            role="region"
            aria-label="Browser playback protection recommendation"
            initial={{ opacity: 0, y: 30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="fixed bottom-6 right-6 z-40 max-w-md w-[calc(100vw-2.5rem)] sm:w-auto sm:min-w-[360px] bg-slate-900/95 border border-slate-700/80 rounded-2xl shadow-2xl backdrop-blur-xl p-4 text-slate-200"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 shrink-0 mt-0.5">
                <ShieldAlert className="w-5 h-5" />
              </div>

              <div className="flex-1 space-y-1.5 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-white tracking-wide flex items-center gap-1.5">
                    {isOpera ? (
                      <span>Opera Browsing Protection</span>
                    ) : (
                      <span>Want a cleaner playback experience?</span>
                    )}
                  </h4>
                  <button
                    onClick={handleContinueAnyway}
                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Dismiss"
                    aria-label="Dismiss recommendation"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {isOpera ? (
                    <>
                      Opera includes built-in browsing protection that may reduce unwanted advertising and pop-ups from this provider. Check your browser settings to ensure it is active.
                    </>
                  ) : (
                    <>
                      Your browser may allow some advertising or pop-up behavior from{' '}
                      <strong>{providerRisk?.providerName || 'this provider'}</strong>. You can optionally use your browser&apos;s built-in protection or an ad blocker.
                    </>
                  )}
                </p>

                {/* Actions */}
                <div className="pt-2 flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleLearnMore}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <span>Adblock suggestions</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={handleContinueAnyway}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium transition-colors cursor-pointer"
                  >
                    Continue anyway
                  </button>

                  <button
                    onClick={handleDontShowAgain}
                    className="text-[11px] text-slate-500 hover:text-slate-400 underline ml-auto transition-colors cursor-pointer"
                  >
                    Don&apos;t show again
                  </button>
                </div>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <PlaybackProtectionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        currentProviderId={providerId}
        initialTab="suggestions"
      />
    </>
  );
};
