// ULTRA+ Playback Protection Center Modal
// Transparent, honest, non-mandatory browser protection, adblock suggestions, and provider compatibility panel

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  HelpCircle,
  X,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Info,
  Tv,
  Globe,
  Download,
  Puzzle,
  Sparkles,
  Layers,
  Check
} from 'lucide-react';
import {
  browserProtectionService,
  BrowserDetectionResult,
  PROVIDER_COMPATIBILITY_MATRIX,
  ProviderRiskInfo,
  RECOMMENDED_BROWSERS,
  RECOMMENDED_EXTENSIONS
} from '../../services/browserProtectionService';
import { useAuth } from '../../context/AuthContext';

interface PlaybackProtectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentProviderId: string;
  initialTab?: 'suggestions' | 'matrix';
}

export const PlaybackProtectionModal: React.FC<PlaybackProtectionModalProps> = ({
  isOpen,
  onClose,
  currentProviderId,
  initialTab = 'suggestions'
}) => {
  const { activeProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'suggestions' | 'matrix'>(initialTab);
  const [report, setReport] = useState<BrowserDetectionResult | null>(null);
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(() => {
    return browserProtectionService.isDismissed(activeProfile?.id);
  });
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      browserProtectionService.getReport().then(setReport);
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const handleRefreshDetection = async () => {
    setIsRefreshing(true);
    const newReport = await browserProtectionService.getReport(true);
    setReport(newReport);
    setIsRefreshing(false);
  };

  const handleToggleDontShowAgain = (checked: boolean) => {
    setDontShowAgain(checked);
    if (checked) {
      browserProtectionService.dismissPermanently(activeProfile?.id);
    } else {
      try {
        localStorage.removeItem('ultra_protection_recommendation_permanently_dismissed');
        if (activeProfile?.id) {
          localStorage.removeItem(`ultra_protection_recommendation_dismissed_v1_${activeProfile.id}`);
        }
      } catch {
        // Ignored
      }
    }
  };

  if (!isOpen) return null;

  const normalizedProvider = (currentProviderId || 'vidcore').toLowerCase();
  const providerInfo: ProviderRiskInfo =
    PROVIDER_COMPATIBILITY_MATRIX[normalizedProvider] || PROVIDER_COMPATIBILITY_MATRIX.vidcore;

  const isOpera = report?.isOpera || false;
  const isBrave = report?.browser === 'brave';
  const protectionStatus = report?.protectionStatus || 'unknown';

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="relative w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden text-slate-200 my-6"
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/70">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 shrink-0">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white tracking-wide flex items-center gap-2">
                  <span>Playback Protection Center</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 font-normal">
                    Ad-Free Guidance
                  </span>
                </h2>
                <p className="text-xs text-slate-400">
                  Recommended browsers, extensions, and provider compatibility for smooth streaming
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Close"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Quick Tab Switcher */}
          <div className="px-4 sm:px-5 pt-3 pb-0 border-b border-slate-800/80 flex items-center gap-2 bg-slate-950/40">
            <button
              onClick={() => setActiveTab('suggestions')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'suggestions'
                  ? 'border-indigo-500 text-white bg-slate-800/60'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/20'
              }`}
            >
              <Download className="w-3.5 h-3.5 text-indigo-400" />
              <span>Adblock &amp; Browser Suggestions</span>
            </button>
            <button
              onClick={() => setActiveTab('matrix')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'matrix'
                  ? 'border-indigo-500 text-white bg-slate-800/60'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/20'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-purple-400" />
              <span>Status &amp; Provider Matrix</span>
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-5 max-h-[72vh] overflow-y-auto">
            {/* Real Detection Summary Strip */}
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-indigo-400" />
                <span>
                  Detected:{' '}
                  <strong className="text-white">
                    {report?.browserDisplayName || 'Browser'}
                  </strong>
                </span>
                <span className="text-slate-600">•</span>
                <span className="flex items-center gap-1.5">
                  {protectionStatus === 'protected' ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" /> AdBlock Active
                    </span>
                  ) : protectionStatus === 'not-detected' ? (
                    <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                      <AlertTriangle className="w-3.5 h-3.5" /> No AdBlock Interception
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-400 font-medium">
                      <HelpCircle className="w-3.5 h-3.5" /> Status Inconclusive
                    </span>
                  )}
                </span>
              </div>
              <button
                onClick={handleRefreshDetection}
                disabled={isRefreshing}
                className="text-[11px] text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer underline disabled:opacity-50 ml-auto"
              >
                {isRefreshing ? 'Retesting...' : 'Retest Protection'}
              </button>
            </div>

            {/* TAB 1: ADBLOCK & BROWSER SUGGESTIONS */}
            {activeTab === 'suggestions' && (
              <div className="space-y-5">
                {/* Opera / Brave Active Context Advice */}
                {isOpera && (
                  <div className="p-3.5 rounded-xl bg-indigo-950/40 border border-indigo-500/30 text-xs text-slate-300 space-y-1.5">
                    <div className="font-bold text-indigo-300 flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-indigo-400" />
                      <span>You are using Opera</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-300">
                      Opera includes built-in free ad &amp; popup blocking. If you notice unwanted popups from third-party streams, click the shield icon in your URL address bar or enable <strong>&ldquo;Block ads&rdquo;</strong> in <em>Settings &gt; Privacy &amp; Security</em>.
                    </p>
                  </div>
                )}

                {isBrave && (
                  <div className="p-3.5 rounded-xl bg-orange-950/40 border border-orange-500/30 text-xs text-slate-300 space-y-1.5">
                    <div className="font-bold text-orange-300 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-orange-400" />
                      <span>You are using Brave</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-300">
                      Brave Shields automatically blocks most advertising and aggressive popup scripts. Ensure the lion icon in your address bar has <strong>Shields UP</strong> for uninterrupted playback.
                    </p>
                  </div>
                )}

                {/* Section 1: Browsers with Built-In Adblock */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        <span>Recommended Browsers (Built-In Zero-Setup Protection)</span>
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        These browsers come with native ad, tracker, and popup blockers pre-installed.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {RECOMMENDED_BROWSERS.map((browser) => {
                      const isCurrent =
                        (browser.id === 'opera' && isOpera) ||
                        (browser.id === 'brave' && isBrave);

                      return (
                        <div
                          key={browser.id}
                          className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                            isCurrent
                              ? 'bg-slate-900 border-indigo-500/60 ring-1 ring-indigo-500/30'
                              : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                                <Globe className="w-3.5 h-3.5 text-slate-400" />
                                {browser.name}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {isCurrent && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 font-semibold">
                                    Your Browser
                                  </span>
                                )}
                                {browser.badge && !isCurrent && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-medium">
                                    {browser.badge}
                                  </span>
                                )}
                              </div>
                            </div>
                            <p className="text-[11px] text-slate-400 leading-relaxed">
                              {browser.tagline}
                            </p>
                            <div className="flex flex-wrap gap-1 pt-1">
                              {browser.features.map((f, i) => (
                                <span
                                  key={i}
                                  className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-400 border border-slate-700/50"
                                >
                                  {f}
                                </span>
                              ))}
                            </div>
                          </div>

                          <a
                            href={browser.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                          >
                            <span>Get {browser.name}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Section 2: uBlock Origin Extensions */}
                <div className="space-y-3 pt-2 border-t border-slate-800/80">
                  <div>
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                      <Puzzle className="w-3.5 h-3.5 text-indigo-400" />
                      <span>uBlock Origin Extension (For Your Existing Browser)</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Prefer keeping your current browser? Install the official, community-standard open-source content blocker.
                    </p>
                  </div>

                  <div className="space-y-2">
                    {RECOMMENDED_EXTENSIONS.map((ext) => {
                      const isMatch = report?.browser === ext.browserType;

                      return (
                        <div
                          key={ext.id}
                          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-all ${
                            isMatch
                              ? 'bg-slate-900 border-indigo-500/50 ring-1 ring-indigo-500/30'
                              : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-white">
                                {ext.name}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                ({ext.storeName})
                              </span>
                              {isMatch && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold flex items-center gap-1">
                                  <Check className="w-3 h-3" /> Matches your browser
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400">
                              {ext.recommendedFor}
                            </p>
                          </div>

                          <a
                            href={ext.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shrink-0 cursor-pointer"
                          >
                            <span>Install from {ext.storeName.split(' ')[0]}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-950/40 border border-slate-800/80 text-[11px] text-slate-400 leading-relaxed">
                  <span className="text-slate-300 font-semibold">Non-intrusive note:</span> ULTRA+ never mandates downloading any browser or extension. Streaming works with any standard modern browser. These links are provided to ensure the cleanest possible experience without popups.
                </div>
              </div>
            )}

            {/* TAB 2: STATUS & PROVIDER MATRIX */}
            {activeTab === 'matrix' && (
              <div className="space-y-4">
                {/* Status Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Current Provider */}
                  <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-1">
                    <div className="text-xs text-slate-400 flex items-center gap-1.5">
                      <Tv className="w-3.5 h-3.5 text-purple-400" />
                      Active Provider
                    </div>
                    <div className="text-sm font-semibold text-white">
                      {providerInfo.providerName}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Sandbox: {providerInfo.sandboxStatus} (Compatible embed)
                    </div>
                  </div>

                  {/* Pop-up Risk Card */}
                  <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-1">
                    <div className="text-xs text-slate-400 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      Potential Pop-up Risk
                    </div>
                    <div className="text-xs font-semibold text-slate-200">
                      {providerInfo.popupRiskLabel}
                    </div>
                    <div className="text-[11px] text-slate-400 line-clamp-2">
                      {providerInfo.popupRiskDescription}
                    </div>
                  </div>
                </div>

                {/* Educational Notice */}
                <div className="p-3.5 rounded-xl bg-slate-950/50 border border-slate-800 text-xs text-slate-300 space-y-2">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-blue-400" />
                    How Content Blockers Help
                  </div>
                  <p className="leading-relaxed text-slate-400 text-[11px]">
                    Free third-party video hosts rely on programmatic advertising scripts. Content blockers prevent unwanted tabs from triggering when clicking player controls, keeping your audio, video, and subtitle feeds stable.
                  </p>
                </div>

                {/* Compatibility Table */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Provider Compatibility Matrix
                  </h4>
                  <div className="rounded-xl border border-slate-800 overflow-hidden text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 font-medium text-[11px]">
                        <tr>
                          <th className="p-2.5">Provider</th>
                          <th className="p-2.5">Sandbox</th>
                          <th className="p-2.5">Observed Pop-up Risk</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 text-slate-300 text-[11px]">
                        <tr className={normalizedProvider === 'vidspark' ? 'bg-indigo-950/20 font-semibold' : ''}>
                          <td className="p-2.5">Vidspark</td>
                          <td className="p-2.5 text-slate-400">OFF</td>
                          <td className="p-2.5 text-emerald-400">Primary clean container (Verified)</td>
                        </tr>
                        <tr className={normalizedProvider === 'vidrock' ? 'bg-indigo-950/20 font-semibold' : ''}>
                          <td className="p-2.5">VidRock</td>
                          <td className="p-2.5 text-slate-400">OFF</td>
                          <td className="p-2.5 text-emerald-400">No known issue</td>
                        </tr>
                        <tr className={normalizedProvider === 'vidfast' ? 'bg-indigo-950/20 font-semibold' : ''}>
                          <td className="p-2.5">VidFast</td>
                          <td className="p-2.5 text-slate-400">OFF</td>
                          <td className="p-2.5 text-amber-400">Possible popup scripts</td>
                        </tr>
                        <tr className={normalizedProvider === 'cinemaos' ? 'bg-indigo-950/20 font-semibold' : ''}>
                          <td className="p-2.5">CinemaOS</td>
                          <td className="p-2.5 text-slate-400">OFF</td>
                          <td className="p-2.5 text-amber-400">Possible popup scripts</td>
                        </tr>
                        <tr className={normalizedProvider === 'vidcore' ? 'bg-indigo-950/20 font-semibold' : ''}>
                          <td className="p-2.5">VidCore</td>
                          <td className="p-2.5 text-slate-400">OFF</td>
                          <td className="p-2.5 text-emerald-400">Clean container (No popups)</td>
                        </tr>
                        <tr className={normalizedProvider === 'ultraplayer' ? 'bg-indigo-950/20 font-semibold' : ''}>
                          <td className="p-2.5">ULTRAPLAYER</td>
                          <td className="p-2.5 text-slate-400">OFF</td>
                          <td className="p-2.5 text-emerald-400">Clean container (No popups)</td>
                        </tr>
                        <tr className={normalizedProvider === 'nxsha' ? 'bg-indigo-950/20 font-semibold' : ''}>
                          <td className="p-2.5">NXSHA</td>
                          <td className="p-2.5 text-slate-400">ON</td>
                          <td className="p-2.5 text-amber-400">Observed in testing (Sandboxed)</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Don't show again preference */}
            <div className="pt-2 flex items-center justify-between border-t border-slate-800/80">
              <label className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={dontShowAgain}
                  onChange={(e) => handleToggleDontShowAgain(e.target.checked)}
                  className="rounded bg-slate-800 border-slate-700 text-indigo-600 focus:ring-0 focus:ring-offset-0"
                />
                <span>Don&apos;t show browser protection alerts during playback</span>
              </label>
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500">
              Settings persist across sessions
            </span>
            <button
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Close &amp; Continue Playback
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

