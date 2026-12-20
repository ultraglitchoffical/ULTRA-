// ULTRA+ Playback Protection Center & Help Centre Modal
// Transparent, honest, non-mandatory browser protection guidance, Help Centre section, and provider matrix.

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Shield,
  HelpCircle,
  X,
  ExternalLink,
  Info,
  Tv,
  Globe,
  Download,
  Puzzle,
  Layers,
  Check,
  BookOpen,
  RotateCcw,
  RefreshCw
} from 'lucide-react';
import {
  browserProtectionService,
  BrowserDetectionResult,
  BROWSER_PROTECTION_GUIDES,
  HONEST_DETECTION_NOTE,
  PROVIDER_COMPATIBILITY_MATRIX,
  ProviderRiskInfo,
  RECOMMENDED_BROWSERS,
  RECOMMENDED_EXTENSIONS,
  isProviderProtectionScreenEligible
} from '../../services/browserProtectionService';
import { PLAYBACK_PROVIDERS } from '../../services/playback/providerRegistry';
import { useAuth } from '../../context/AuthContext';

export type ProtectionModalTab = 'suggestions' | 'help' | 'matrix';

interface PlaybackProtectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentProviderId: string;
  initialTab?: ProtectionModalTab;
}

export const PlaybackProtectionModal: React.FC<PlaybackProtectionModalProps> = ({
  isOpen,
  onClose,
  currentProviderId,
  initialTab = 'help'
}) => {
  const { activeProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<ProtectionModalTab>(initialTab);
  const [report, setReport] = useState<BrowserDetectionResult | null>(null);
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(() => {
    return browserProtectionService.isProtectionDismissed(activeProfile?.id);
  });

  useEffect(() => {
    if (isOpen) {
      browserProtectionService.getReport().then(setReport);
      setActiveTab(initialTab);
      setDontShowAgain(browserProtectionService.isProtectionDismissed(activeProfile?.id));
    }
  }, [isOpen, initialTab, activeProfile?.id]);

  useEffect(() => {
    return browserProtectionService.subscribe(() => {
      setDontShowAgain(browserProtectionService.isProtectionDismissed(activeProfile?.id));
    });
  }, [activeProfile?.id]);

  const handleToggleDontShowAgain = (checked: boolean) => {
    setDontShowAgain(checked);
    browserProtectionService.setProtectionDismissed(checked, activeProfile?.id);
  };

  const handleRestoreScreen = () => {
    browserProtectionService.restoreProtectionScreen(activeProfile?.id);
    setDontShowAgain(false);
  };

  if (!isOpen) return null;

  const normalizedProvider = (currentProviderId || 'cinezo').toLowerCase();
  const providerInfo: ProviderRiskInfo =
    PROVIDER_COMPATIBILITY_MATRIX[normalizedProvider] ||
    PROVIDER_COMPATIBILITY_MATRIX.cinezo;

  const detectedBrowser = report?.browser || browserProtectionService.detectBrowser().browser;
  const activeGuide = browserProtectionService.getGuideForBrowser(detectedBrowser);
  const isOpera = detectedBrowser === 'opera';
  const isBrave = detectedBrowser === 'brave';

  return (
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Playback Protection Center"
        data-tv-modal="true"
        className="fixed inset-0 z-[10010] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="relative w-full max-w-2xl bg-slate-950 border border-white/12 rounded-2xl shadow-2xl overflow-hidden text-slate-200 my-6"
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-black/60">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-white shrink-0">
                <Shield className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-white tracking-wide">
                  Player Help &amp; Protection Centre
                </h2>
                <p className="text-xs text-slate-400">
                  Browser guidance, Help Centre instructions, and provider scope
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              data-tv-modal-close="true"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              title="Close"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Tab Switcher */}
          <div className="px-4 sm:px-5 pt-3 pb-0 border-b border-white/10 flex items-center gap-1.5 overflow-x-auto bg-black/40">
            <button
              type="button"
              onClick={() => setActiveTab('help')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'help'
                  ? 'border-white text-white bg-white/[0.06]'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Protect Your Playback Experience</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('suggestions')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'suggestions'
                  ? 'border-white text-white bg-white/[0.06]'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Browser Guidance</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('matrix')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'matrix'
                  ? 'border-white text-white bg-white/[0.06]'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Provider Matrix</span>
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-5 max-h-[68vh] overflow-y-auto">
            {/* Honest Browser Summary Strip (never claims blocker active/inactive) */}
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Globe className="w-4 h-4 text-white/70 shrink-0" />
                <span className="text-slate-300">
                  Browser:{' '}
                  <strong className="text-white">
                    {report?.browserDisplayName || activeGuide.browserDisplayName}
                  </strong>
                </span>
              </div>
              <span className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Extension status cannot be verified by websites</span>
              </span>
            </div>

            {/* TAB 1: HELP CENTRE — PROTECT YOUR PLAYBACK EXPERIENCE */}
            {activeTab === 'help' && (
              <div className="space-y-4 text-xs">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-white">
                    Protect Your Playback Experience
                  </h3>
                  <p className="text-slate-400 leading-relaxed">
                    {HONEST_DETECTION_NOTE} An ad blocker reduces unwanted interruptions, but does not guarantee an external player is safe.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                    <h4 className="font-bold text-white">Why external players display ads</h4>
                    <p className="text-slate-300 leading-relaxed">
                      Free third-party video hosts often monetize their embedded players through pop-ups, pop-unders, overlay ads, or redirect scripts. ULTRA+ does not control or inject advertisements into those external hosts.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                    <h4 className="font-bold text-white">Why unsandboxed external players need extra browser protection</h4>
                    <p className="text-slate-300 leading-relaxed">
                      Five secondary ULTRA+ providers — <strong>VidFast</strong>, <strong>ULTRAPLAYER (VidCore)</strong>, <strong>VidRock</strong>, <strong>CinemaOS</strong>, and <strong>Vidy</strong> — run without an iframe sandbox so their players can function properly. Because the browser cannot restrict them with a sandbox, they may open unwanted tabs or redirects unless your browser helps filter them.
                    </p>
                  </div>

                  {/* Browser-by-Browser Official Guidance */}
                  <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                    <h4 className="font-bold text-white">Browser-specific recommendations</h4>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {RECOMMENDED_EXTENSIONS.map((ext) => (
                        <div
                          key={ext.id}
                          className="p-3 rounded-lg bg-black/50 border border-white/10 flex flex-col justify-between gap-2"
                        >
                          <div className="space-y-1">
                            <p className="font-bold text-white">{ext.browserName}</p>
                            <p className="text-[11px] text-slate-300 font-semibold">{ext.name}</p>
                            {ext.note && (
                              <p className="text-[10px] text-slate-400 leading-snug">{ext.note}</p>
                            )}
                          </div>
                          <a
                            href={ext.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg bg-white text-black hover:bg-white/90 text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            <span>Official Store</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <div className="p-3 rounded-lg bg-black/50 border border-white/10 space-y-1.5">
                        <p className="font-bold text-white">Brave — Built-in Brave Shields</p>
                        <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-300 leading-relaxed">
                          {BROWSER_PROTECTION_GUIDES.brave.steps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>
                      </div>
                      <div className="p-3 rounded-lg bg-black/50 border border-white/10 space-y-1.5">
                        <p className="font-bold text-white">Opera — Built-in Ad Blocker</p>
                        <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-300 leading-relaxed">
                          {BROWSER_PROTECTION_GUIDES.opera.steps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  </div>

                  {/* Restoring Screen & Switching Providers */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                      <h4 className="font-bold text-white flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore the protection screen</span>
                      </h4>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Open <strong>Settings → Playback → Pre-Playback Protection Screen</strong> to restore the screen for your current profile, or use the button below.
                      </p>
                      <button
                        type="button"
                        onClick={handleRestoreScreen}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore for this profile</span>
                      </button>
                    </div>

                    <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                      <h4 className="font-bold text-white flex items-center gap-1.5">
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Switch providers if interrupted</span>
                      </h4>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        If a secondary player displays disruptive pop-ups or fails to load, use the server selector above the player to switch to a sandboxed provider such as <strong>Cinezo</strong>, <strong>Cinesrc</strong>, <strong>VidZen</strong>, or <strong>NXSHA</strong>.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: BROWSER GUIDANCE */}
            {activeTab === 'suggestions' && (
              <div className="space-y-5">
                {/* Active browser contextual note */}
                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/12 text-xs space-y-1.5">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-white/80" />
                    <span>{activeGuide.recommendationTitle}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    {activeGuide.recommendationSummary}
                  </p>
                  <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-400 pt-1">
                    {activeGuide.steps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>

                {/* Official Extension Links (skip emphasizing when on Brave/Opera, keep available in Help Centre) */}
                <div className="space-y-2.5">
                  <div>
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                      <Puzzle className="w-3.5 h-3.5" />
                      <span>Official Extension Listings</span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {isBrave || isOpera
                        ? 'Your browser includes built-in ad-blocking features, so installing another extension is not recommended by default. These official links are listed for reference on other browsers.'
                        : 'Only official store listings are linked below.'}
                    </p>
                  </div>

                  <div className="space-y-2">
                    {RECOMMENDED_EXTENSIONS.map((ext) => {
                      const isMatch = detectedBrowser === ext.browserType;
                      return (
                        <div
                          key={ext.id}
                          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                            isMatch
                              ? 'bg-white/[0.06] border-white/30'
                              : 'bg-black/40 border-white/10'
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-white">{ext.name}</span>
                              <span className="text-[10px] text-slate-400">({ext.storeName})</span>
                              {isMatch && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/15 text-white font-semibold inline-flex items-center gap-1">
                                  <Check className="w-3 h-3" /> Your browser
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400">{ext.recommendedFor}</p>
                          </div>
                          <a
                            href={ext.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3.5 py-1.5 rounded-lg bg-white text-black hover:bg-white/90 text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <span>Open Store</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Browsers with built-in ad-blocking */}
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                    Browsers With Built-In Protection
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {RECOMMENDED_BROWSERS.map((browser) => (
                      <div
                        key={browser.id}
                        className="p-3 rounded-xl bg-black/40 border border-white/10 flex flex-col justify-between gap-2.5"
                      >
                        <div className="space-y-1">
                          <span className="text-xs font-bold text-white block">{browser.name}</span>
                          <p className="text-[11px] text-slate-400 leading-relaxed">{browser.tagline}</p>
                        </div>
                        <a
                          href={browser.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-1.5 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <span>Visit Site</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: PROVIDER MATRIX */}
            {activeTab === 'matrix' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="text-xs text-slate-400 flex items-center gap-1.5">
                      <Tv className="w-3.5 h-3.5 text-white/70" />
                      Active Provider
                    </div>
                    <div className="text-sm font-bold text-white">{providerInfo.providerName}</div>
                    <div className="text-[11px] text-slate-400">
                      Sandbox: {providerInfo.sandboxStatus}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="text-xs text-slate-400">Pre-Playback Screen</div>
                    <div className="text-sm font-bold text-white">
                      {isProviderProtectionScreenEligible(normalizedProvider)
                        ? 'Enabled (Unsandboxed Secondary)'
                        : 'Excluded'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {providerInfo.popupRiskLabel}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Active Provider Protection Scope
                  </h4>
                  <div className="rounded-xl border border-white/10 overflow-x-auto text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-black/60 text-slate-400 border-b border-white/10 font-medium text-[11px]">
                        <tr>
                          <th className="p-2.5">Provider</th>
                          <th className="p-2.5">Tier</th>
                          <th className="p-2.5">Sandbox</th>
                          <th className="p-2.5">Protection Screen</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10 text-slate-300 text-[11px]">
                        {PLAYBACK_PROVIDERS.map((p) => {
                          const eligible = isProviderProtectionScreenEligible(p.id);
                          const isCurrent = normalizedProvider === p.id;
                          return (
                            <tr
                              key={p.id}
                              className={isCurrent ? 'bg-white/[0.06] font-semibold' : ''}
                            >
                              <td className="p-2.5 text-white">{p.name}</td>
                              <td className="p-2.5 capitalize text-slate-400">{p.tier}</td>
                              <td className="p-2.5 text-slate-300">
                                {p.sandboxEnabled ? 'ON' : 'OFF'}
                              </td>
                              <td className="p-2.5">
                                {eligible ? (
                                  <span className="text-white font-semibold">Shown before playback</span>
                                ) : (
                                  <span className="text-slate-500">Excluded</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Primary providers (Cinezo), Cinesrc, NXSHA (sandboxed), and all other sandboxed providers are excluded. Strigil and MoviesAPI.to are not active providers.
                  </p>
                </div>
              </div>
            )}

            {/* Profile-scoped preference */}
            <div className="pt-3 flex items-center justify-between border-t border-white/10">
              <label className="flex items-center gap-2 text-xs text-slate-300 hover:text-white cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={dontShowAgain}
                  onChange={(e) => handleToggleDontShowAgain(e.target.checked)}
                  className="w-4 h-4 rounded border-white/30 bg-black accent-white cursor-pointer"
                />
                <span>Don&apos;t show the pre-playback protection screen again for this profile</span>
              </label>
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-white/10 bg-black/60 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-400">
              Preference is saved for your current profile only
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-white text-black hover:bg-white/90 text-xs font-bold transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
