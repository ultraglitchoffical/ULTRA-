// ULTRA+ System, Appearance & Customizable Accent Theme Page

import React, { useState, useEffect } from 'react';
import {
  Settings,
  Moon,
  Sun,
  PlaySquare,
  Volume2,
  Download,
  Key,
  CheckCircle2,
  Palette,
  Eye,
  Activity,
  User,
  Heart,
  Sliders,
  Sparkles,
  Film,
  UploadCloud,
  RotateCcw,
  Shield,
  ShieldCheck,
  Globe,
  ExternalLink,
  AlertTriangle,
  HelpCircle,
  Puzzle,
  Layers,
  Check,
  Languages,
  Zap,
  Server
} from 'lucide-react';
import { useUserData } from '../context/UserDataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme, ACCENT_PRESETS } from '../context/ThemeContext';
import { useLanguage } from '../hooks/useLanguage';
import { api } from '../services/api';
import { ImdbImportModal } from '../components/personalization/ImdbImportModal';
import { TasteProfileModal } from '../components/personalization/TasteProfileModal';
import { OnboardingPersonalizeModal } from '../components/personalization/OnboardingPersonalizeModal';
import { PlaybackProtectionModal } from '../components/player/PlaybackProtectionModal';
import { LanguageSelectorModal } from '../components/ui/LanguageSelectorModal';
import { StreamDiagnosticsModal } from '../components/player/StreamDiagnosticsModal';
import { streamDiagnosticsService } from '../services/streamDiagnosticsService';
import {
  browserProtectionService,
  BrowserDetectionResult,
  RECOMMENDED_BROWSERS,
  RECOMMENDED_EXTENSIONS
} from '../services/browserProtectionService';
import { UltraPlusLogo } from '../components/ui/UltraPlusLogo';
import { SecurityPrivacyDashboard } from '../components/security/SecurityPrivacyDashboard';
import { ProfileAvatar } from '../components/profile/ProfileAvatar';
import { PWAInstallButton } from '../components/ui/PWAInstallButton';
import { usePageSEO } from '../hooks/useDocumentTitle';
import { qualityClassificationService } from '../services/playback/qualityClassificationService';
import { ParentalControlsEditor } from '../components/profile/ParentalControlsEditor';
import { ClassificationMappingReference } from '../components/profile/ClassificationMappingReference';

export type SettingsTab = 'account' | 'profile' | 'appearance' | 'playback' | 'language' | 'notifications' | 'personalization' | 'fero' | 'privacy' | 'kids' | 'accessibility' | 'security';

export const SettingsPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'Account & Streaming Settings — ULTRA+',
    description: 'Manage playback preferences, themes, privacy controls, and user profiles on ULTRA+.',
    path: '/settings',
    isPrivate: true
  });
  const {
    preferences,
    updatePreferences,
    tasteProfile,
    personalizationSettings,
    updatePersonalizationSettings,
    resetPersonalization,
    imdbImports,
    deleteImdbData
  } = useUserData();
  const {
    activeProfile,
    user,
    activeAgePolicy,
    updateActiveProfile,
    updateGuestAgePolicy
  } = useAuth();
  const { showToast } = useToast();
  const {
    themeMode,
    themeSetting,
    accentPreset,
    customAccentColor,
    setThemeMode,
    setAccentPreset,
    setCustomAccentColor,
    resetAppearance,
    accentColor,
    accentContrast
  } = useTheme();

  const [isImdbModalOpen, setIsImdbModalOpen] = useState(false);
  const [isTasteModalOpen, setIsTasteModalOpen] = useState(false);
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);
  const [isProtectionModalOpen, setIsProtectionModalOpen] = useState(false);
  const [isLanguageModalOpen, setIsLanguageModalOpen] = useState(false);
  const [isDiagnosticsModalOpen, setIsDiagnosticsModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>('appearance');

  const { currentLanguage, changeLanguage, resetLanguage } = useLanguage();

  const [protectionReport, setProtectionReport] = useState<BrowserDetectionResult | null>(null);
  const [isRetestingProtection, setIsRetestingProtection] = useState(false);
  const [silenceProtectionTips, setSilenceProtectionTips] = useState<boolean>(() => {
    return browserProtectionService.isDismissed(activeProfile?.id);
  });

  const [platformSettings, setPlatformSettings] = useState(() => qualityClassificationService.getPlatformSettings());

  useEffect(() => {
    const unsub = qualityClassificationService.subscribe(() => {
      setPlatformSettings(qualityClassificationService.getPlatformSettings());
    });
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'playback' && !protectionReport) {
      browserProtectionService.getReport().then(setProtectionReport);
    }
  }, [activeTab, protectionReport]);

  const handleRetestProtection = async () => {
    setIsRetestingProtection(true);
    try {
      const report = await browserProtectionService.getReport(true);
      setProtectionReport(report);
      showToast(
        `Browser protection status: ${report.protectionStatus === 'protected' ? 'Protected' : 'Not detected'}`,
        'info'
      );
    } catch {
      showToast('Failed to check browser protection', 'error');
    } finally {
      setIsRetestingProtection(false);
    }
  };

  const handleToggleSilenceProtectionTips = (silenced: boolean) => {
    setSilenceProtectionTips(silenced);
    if (silenced) {
      browserProtectionService.dismissPermanently(activeProfile?.id);
      showToast('Playback protection alerts silenced', 'info');
    } else {
      try {
        localStorage.removeItem('ultra_protection_recommendation_permanently_dismissed');
        if (activeProfile?.id) {
          localStorage.removeItem(`ultra_protection_recommendation_dismissed_v1_${activeProfile.id}`);
        }
      } catch {}
      showToast('Playback protection alerts enabled', 'info');
    }
  };

  const handleExport = async () => {
    try {
      const data = await api.exportData(activeProfile?.id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ultra_plus_export_${activeProfile?.name || 'user'}_${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Profile data exported successfully', 'success');
    } catch {
      showToast('Failed to export data', 'error');
    }
  };

  const handleResetAppearance = async () => {
    await resetAppearance();
    showToast('Appearance reset to ULTRA+ Black & White', 'info');
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ElementType }[] = [
    { id: 'account', label: 'Account', icon: User },
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'playback', label: 'Playback', icon: PlaySquare },
    { id: 'language', label: 'Language & Translation', icon: Languages },
    { id: 'notifications', label: 'Notifications', icon: Activity },
    { id: 'personalization', label: 'Personalization', icon: Heart },
    { id: 'fero', label: 'Fero (AI)', icon: Sparkles },
    { id: 'kids', label: 'Kids & Family', icon: User },
    { id: 'accessibility', label: 'Accessibility', icon: Eye },
    { id: 'privacy', label: 'Privacy', icon: Key },
    { id: 'security', label: 'Security', icon: Shield },
  ];

  return (
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-6 max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div className="pb-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 text-[var(--accent)] text-xs font-bold uppercase tracking-wider mb-1 ultra-plus-glow">
          <Settings className="w-4 h-4" />
          <span>Configuration</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--theme-text)] tracking-tight">
          Settings & Configuration
        </h1>
        <p className="text-xs sm:text-sm text-[var(--theme-text-secondary)] mt-1">
          Manage playback options, themes, active sessions, security, and data controls.
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-8">
        {/* Sidebar Navigation */}
        <div className="lg:w-64 shrink-0">
          <div className="flex lg:flex-col gap-2 overflow-x-auto no-scrollbar lg:overflow-visible pb-2 lg:pb-0">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                data-keep-white={activeTab === tab.id ? 'true' : undefined}
                className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all cursor-pointer whitespace-nowrap lg:whitespace-normal shrink-0 lg:shrink ${
                  activeTab === tab.id
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-[0_0_16px_var(--accent-glow)]'
                    : 'text-[var(--theme-text-secondary)] hover:text-[var(--theme-text)] hover:bg-white/[0.05]'
                }`}
              >
                <tab.icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 space-y-8 min-w-0">
          
          {/* PWA Install Page Card */}
          <PWAInstallButton variant="full" onNavigate={onNavigate} />
          
          {activeTab === 'security' && (
            <SecurityPrivacyDashboard onNavigate={onNavigate} />
          )}

          {activeTab === 'privacy' && (
            <div className="p-6 rounded-3xl glossy-panel space-y-6">
              <h3 className="text-lg font-bold text-[var(--theme-text)]">Privacy Settings</h3>
              <p className="text-sm text-[var(--theme-text-secondary)]">Manage your data sharing and privacy preferences.</p>
              
              {/* Data Export */}
              <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.05] flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-[var(--theme-text)] flex items-center gap-2">
                    <Download className="w-4 h-4 text-[var(--accent)]" />
                    <span>Export User Data</span>
                  </h3>
                  <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                    Download your watch history, watchlist, favorites, and preferences in JSON format.
                  </p>
                </div>
                <button
                  onClick={handleExport}
                  className="px-4 py-2.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] text-[var(--theme-text)] text-xs font-bold transition-all cursor-pointer border border-white/[0.05] shrink-0"
                >
                  Export JSON
                </button>
              </div>
            </div>
          )}

          {activeTab === 'appearance' && (
            <div className="p-6 rounded-3xl glossy-panel space-y-8">
              <div className="flex items-center justify-between border-b border-white/[0.05] pb-4">
                <h3 className="text-lg font-bold text-[var(--theme-text)] flex items-center gap-2">
                  <Palette className="w-5 h-5 text-[var(--accent)]" />
                  <span>Appearance & Theme</span>
                </h3>
                <button
                  onClick={handleResetAppearance}
                  className="px-4 py-2 rounded-full border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-semibold text-[var(--theme-text-secondary)] hover:text-[var(--theme-text)] transition-all cursor-pointer flex items-center gap-1.5"
                  title="Restore default ULTRA+ Black theme and White accent"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              {/* 1. Theme Selection */}
              <div className="space-y-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--theme-text-secondary)]">Base Theme</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[
                    { id: 'black', label: 'ULTRA+ Black', desc: 'True deep cinema pitch black' },
                    { id: 'white', label: 'ULTRA+ White', desc: 'Cinematic brilliant light' },
                    { id: 'obsidian', label: 'Obsidian', desc: 'Deep warm dark' },
                    { id: 'midnight', label: 'Midnight', desc: 'Deep cosmic blue' },
                    { id: 'graphite', label: 'Graphite', desc: 'Soft dark gray industrial' },
                    { id: 'cinema', label: 'Cinema', desc: 'Deep reddish-black theater' },
                    { id: 'carbon', label: 'Carbon', desc: 'High-contrast dark cool' },
                    { id: 'pearl', label: 'Pearl', desc: 'Warm bright light' },
                    { id: 'monochrome', label: 'Monochrome', desc: 'Pure black and white stark' }
                  ].map((themeOpt) => {
                    const active = themeSetting === themeOpt.id || (themeOpt.id === 'black' && themeSetting === ('dark' as any)) || (themeOpt.id === 'white' && themeSetting === ('light' as any));
                    return (
                      <button
                        key={themeOpt.id}
                        onClick={() => setThemeMode(themeOpt.id as any)}
                        className={`p-4 rounded-2xl text-left border cursor-pointer transition-all ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-bg)] shadow-[0_0_16px_var(--accent-glow)]'
                            : 'border-white/[0.05] bg-white/[0.02] hover:bg-white/[0.05]'
                        }`}
                      >
                        <p className="text-sm font-bold text-[var(--theme-text)]">{themeOpt.label}</p>
                        <p className="text-xs text-[var(--theme-text-secondary)] mt-1">{themeOpt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Approved Accent Registry */}
              <div className="space-y-4 border-t border-white/[0.05] pt-6">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--theme-text-secondary)]">
                    Accent Color
                  </p>
                  <span className="text-[10px] font-mono text-[var(--theme-text-secondary)] uppercase">
                    Active: {accentPreset === 'custom' ? `Custom (${customAccentColor})` : accentPreset}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
                  {ACCENT_PRESETS.map((preset) => {
                    const active = accentPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        onClick={() => setAccentPreset(preset.id)}
                        className={`px-4 py-3 rounded-2xl border relative cursor-pointer transition-all flex items-center gap-2 text-xs font-semibold ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--theme-text)] shadow-[0_0_16px_var(--accent-glow)]'
                            : 'border-white/[0.06] bg-white/[0.01] hover:bg-white/[0.04] text-[var(--theme-text-secondary)]'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0 border border-black/20"
                          style={{ backgroundColor: preset.color }}
                        />
                        <span className="truncate">{preset.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Custom Accent Picker */}
              <div className="space-y-4 border-t border-white/[0.05] pt-6">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--theme-text-secondary)]">Custom Accent Picker</p>
                <div className="flex items-center gap-4">
                  <div className="relative">
                    <input
                      type="color"
                      value={customAccentColor}
                      onChange={(e) => setCustomAccentColor(e.target.value)}
                      className="w-14 h-12 rounded-xl cursor-pointer bg-transparent border border-white/[0.1] outline-none"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[var(--theme-text)]">Select Custom Hex Color</p>
                    <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
                      Current active: <span className="font-mono uppercase">{accentColor}</span>.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'playback' && (
            <div className="space-y-8">
              <div className="p-6 rounded-3xl glossy-panel space-y-6">
                <h3 className="text-lg font-bold text-[var(--theme-text)] flex items-center gap-2 border-b border-white/[0.05] pb-4">
                  <PlaySquare className="w-5 h-5 text-[var(--accent)]" />
                  <span>Playback & Video Automation</span>
                </h3>

                <div className="space-y-6">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-[var(--theme-text)]">Automatic Fullscreen (Auto-FS)</p>
                        {!platformSettings.autoFsEnabled && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                            Disabled globally by platform administrator
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                        Automatically launch playback in a full-viewport Auto-FS overlay. Press ESC or click Exit Auto-FS in the top-right corner anytime without interrupting playback.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={preferences.autoFullscreenPlayback ?? platformSettings.autoFsDefaultForNewUsers}
                      disabled={!platformSettings.autoFsEnabled}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        updatePreferences({ autoFullscreenPlayback: enabled });
                        try {
                          localStorage.setItem('ultra_auto_fullscreen', enabled ? 'true' : 'false');
                        } catch {}
                      }}
                      className="w-5 h-5 rounded cursor-pointer disabled:opacity-50 shrink-0"
                      style={{ accentColor: accentColor }}
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.05] pt-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Autoplay Next Episode</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                        Automatically start the next episode with an Up Next countdown timer.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={preferences.autoplayNextEpisode}
                      onChange={(e) => updatePreferences({ autoplayNextEpisode: e.target.checked })}
                      className="w-5 h-5 rounded cursor-pointer"
                      style={{ accentColor: accentColor }}
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.05] pt-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Autoplay Video Previews</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                        Play backdrop motion previews on hero banners and featured showcases.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={preferences.autoplayPreviews}
                      onChange={(e) => updatePreferences({ autoplayPreviews: e.target.checked })}
                      className="w-5 h-5 rounded cursor-pointer"
                      style={{ accentColor: accentColor }}
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.05] pt-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Preferred Default Quality</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                        Adaptive bitrate stream quality preference for high definition playback.
                      </p>
                    </div>
                    <select
                      value={preferences.defaultPlaybackQuality}
                      onChange={(e) => updatePreferences({ defaultPlaybackQuality: e.target.value as any })}
                      className="px-4 py-2 rounded-xl bg-white/[0.03] border border-white/[0.08] text-sm font-semibold text-[var(--theme-text)] outline-none cursor-pointer"
                    >
                      <option value="auto" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">Auto (Best Available)</option>
                      <option value="1080p" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">1080p Full HD</option>
                      <option value="720p" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">720p HD</option>
                      <option value="480p" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">480p SD</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Browser Protection & Adblock Suggestions */}
              <div className="p-6 rounded-3xl glossy-panel space-y-6">
                <div className="flex items-center justify-between border-b border-white/[0.05] pb-4">
                  <h3 className="text-lg font-bold text-[var(--theme-text)] flex items-center gap-2">
                    <Shield className="w-5 h-5 text-[var(--accent)]" />
                    <span>Adblock & Browser Protection Suggestions</span>
                  </h3>
                  <button
                    onClick={() => setIsProtectionModalOpen(true)}
                    className="text-xs px-3.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-[var(--theme-text)] font-semibold border border-white/[0.08] transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <span>Protection Center</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-sm text-[var(--theme-text-secondary)] leading-relaxed">
                  Certain third-party stream hosts trigger popup ads or tab redirects that cause player crashes. You can stream seamlessly by using a browser with native ad-blocking built-in, or by installing the free uBlock Origin extension.
                </p>

                {/* Real-Time Detection Banner */}
                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <Globe className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span className="text-[var(--theme-text-secondary)]">Detected Browser:</span>
                    <strong className="text-[var(--theme-text)] font-bold">
                      {protectionReport?.browserDisplayName || 'Detecting...'}
                    </strong>
                    <span className="text-white/20 hidden sm:inline">•</span>
                    {protectionReport?.protectionStatus === 'protected' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold text-[11px]">
                        <ShieldCheck className="w-3.5 h-3.5" /> AdBlock Active
                      </span>
                    ) : protectionReport?.protectionStatus === 'not-detected' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold text-[11px]">
                        <AlertTriangle className="w-3.5 h-3.5" /> No AdBlock Detected
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 font-semibold text-[11px]">
                        <HelpCircle className="w-3.5 h-3.5" /> Inconclusive
                      </span>
                    )}
                  </div>
                  <button
                    onClick={handleRetestProtection}
                    disabled={isRetestingProtection}
                    className="text-xs text-[var(--accent)] hover:underline cursor-pointer disabled:opacity-50 ml-auto"
                  >
                    {isRetestingProtection ? 'Retesting...' : 'Retest Protection'}
                  </button>
                </div>

                {/* Recommended Browsers (Built-In Zero-Setup Protection) */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[var(--theme-text)] uppercase tracking-wider flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>Recommended Browsers (Free Native AdBlock Built-In)</span>
                    </h4>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {RECOMMENDED_BROWSERS.map((browser) => (
                      <div
                        key={browser.id}
                        className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05] hover:border-white/[0.1] transition-all flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-[var(--theme-text)] flex items-center gap-2">
                              <Globe className="w-4 h-4 text-slate-400" />
                              {browser.name}
                            </span>
                            {browser.badge && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-[var(--theme-text-secondary)] font-medium">
                                {browser.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--theme-text-secondary)] leading-relaxed">
                            {browser.tagline}
                          </p>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {browser.features.map((f, i) => (
                              <span
                                key={i}
                                className="text-[10px] px-2 py-0.5 rounded-md bg-white/[0.04] text-[var(--theme-text-secondary)] border border-white/[0.04]"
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
                          className="w-full py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[var(--theme-text)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                        >
                          <span>Get {browser.name}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>

                {/* uBlock Origin Extension */}
                <div className="space-y-3 pt-4 border-t border-white/[0.05]">
                  <h4 className="text-xs font-bold text-[var(--theme-text)] uppercase tracking-wider flex items-center gap-2">
                    <Puzzle className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>uBlock Origin Extension (For Your Existing Browser)</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {RECOMMENDED_EXTENSIONS.map((ext) => (
                      <div
                        key={ext.id}
                        className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.05] hover:border-white/[0.1] transition-all flex flex-col justify-between gap-2.5"
                      >
                        <div>
                          <p className="text-xs font-bold text-[var(--theme-text)]">{ext.name}</p>
                          <p className="text-[11px] text-[var(--theme-text-secondary)] mt-0.5">{ext.browserName}</p>
                        </div>
                        <a
                          href={ext.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-1.5 px-3 rounded-xl bg-[var(--accent)]/15 hover:bg-[var(--accent)]/25 text-[var(--accent)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                        >
                          <span>{ext.storeName}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Silence Alerts */}
                <div className="flex items-center justify-between border-t border-white/[0.05] pt-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--theme-text)]">Silence Protection Recommendations</p>
                    <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                      Don&apos;t show non-intrusive floating advisory banners when initiating playback on third-party hosts.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={silenceProtectionTips}
                    onChange={(e) => handleToggleSilenceProtectionTips(e.target.checked)}
                    className="w-5 h-5 rounded cursor-pointer"
                    style={{ accentColor: accentColor }}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'language' && (
            <div className="space-y-8">
              <div className="p-6 rounded-3xl glossy-panel space-y-6">
                <div className="flex items-center justify-between border-b border-white/[0.05] pb-4">
                  <h3 className="text-lg font-bold text-[var(--theme-text)] flex items-center gap-2">
                    <Languages className="w-5 h-5 text-[var(--accent)]" />
                    <span>Global Translation & Language Hub</span>
                  </h3>
                  <span className="text-[10px] px-3 py-1 rounded-full bg-[var(--accent)]/20 text-[var(--accent)] font-semibold border border-[var(--accent)]/30 uppercase tracking-wider">
                    Neural Proxy
                  </span>
                </div>

                <p className="text-sm text-[var(--theme-text-secondary)] leading-relaxed">
                  Calibrate your preferred default interface language. Our translation engine intercepts layout strings and propagates translation state globally across all categories, pages, and search inputs seamlessly.
                </p>

                <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.05] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Active Language</p>
                    <div className="flex items-center gap-2.5 pt-1">
                      <span className="text-2xl" role="img" aria-label="flag">
                        {currentLanguage.flag || '🌐'}
                      </span>
                      <div>
                        <p className="text-base font-bold text-[var(--theme-text)]">
                          {currentLanguage.name} ({currentLanguage.nativeName})
                        </p>
                        <p className="text-xs text-[var(--theme-text-secondary)]">
                          Code: <span className="font-mono text-[var(--accent)] uppercase font-semibold">{currentLanguage.code}</span> • Subtag cookie synchronized
                        </p>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => setIsLanguageModalOpen(true)}
                    className="w-full md:w-auto px-5 py-2.5 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-bold transition-all shadow-[0_0_12px_var(--accent-glow)] hover:scale-[1.02] active:scale-95 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Languages className="w-4 h-4" />
                    <span>Choose from 180+ Languages</span>
                  </button>
                </div>

                {/* Popular Shortcuts */}
                <div className="space-y-3 pt-2">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">Popular Quick Shortcuts</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { code: 'en', name: 'English', nativeName: 'English', flag: '🇺🇸' },
                      { code: 'es', name: 'Spanish', nativeName: 'Español', flag: '🇪🇸' },
                      { code: 'fr', name: 'French', nativeName: 'Français', flag: '🇫🇷' },
                      { code: 'de', name: 'German', nativeName: 'Deutsch', flag: '🇩🇪' },
                      { code: 'ja', name: 'Japanese', nativeName: '日本語', flag: '🇯🇵' },
                      { code: 'pt', name: 'Portuguese', nativeName: 'Português', flag: '🇵🇹' },
                      { code: 'ar', name: 'Arabic', nativeName: 'العربية', flag: '🇸🇦' },
                      { code: 'zh-CN', name: 'Chinese', nativeName: '简体中文', flag: '🇨🇳' }
                    ].map((lang) => (
                      <button
                        key={lang.code}
                        onClick={() => changeLanguage(lang.code)}
                        className={`p-3.5 rounded-xl text-left border transition-all flex items-center gap-3 cursor-pointer ${
                          currentLanguage.code === lang.code
                            ? 'bg-[var(--accent)]/10 border-[var(--accent)] shadow-[0_0_12px_var(--accent-glow)]/10'
                            : 'bg-white/[0.01] border-white/[0.04] hover:bg-white/[0.03] hover:border-white/[0.1]'
                        }`}
                      >
                        <span className="text-xl shrink-0">{lang.flag}</span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--theme-text)] truncate">{lang.name}</p>
                          <p className="text-[10px] text-[var(--theme-text-secondary)] truncate">{lang.nativeName}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Reset Translation Engine */}
                <div className="flex items-center justify-between border-t border-white/[0.05] pt-4">
                  <div>
                    <p className="text-sm font-bold text-[var(--theme-text)]">Reset Translation Engine</p>
                    <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                      Purge translator session cookies and restore the system layout to native English instantly.
                    </p>
                  </div>
                  <button
                    onClick={resetLanguage}
                    className="px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-bold text-[var(--theme-text)] transition-all border border-white/[0.08] cursor-pointer"
                  >
                    Restore Native English
                  </button>
                </div>
              </div>

              {/* Translation Advisory */}
              <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex gap-4 items-start">
                <Globe className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[var(--theme-text)] uppercase tracking-wider">Dynamic Stream Subtitles Notice</p>
                  <p className="text-xs text-[var(--theme-text-secondary)] leading-relaxed">
                    Our translation engine applies machine-translated overlays seamlessly to user controls, search systems, category tags, and informational text. Video streams and third-party media players support direct multi-language audio/subtitle tracks from inside their player overlays independently.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'personalization' && (
            <div className="space-y-8">
              {/* IMDB SYNC & ACCOUNT IMPORT */}
              <div className="p-6 rounded-3xl glossy-panel space-y-6">
                <div className="flex items-center justify-between border-b border-white/[0.05] pb-4">
                  <h3 className="text-lg font-bold text-[var(--theme-text)] flex items-center gap-2">
                    <Film className="w-5 h-5 text-[var(--accent)]" />
                    <span>IMDb Account & Ratings Sync</span>
                  </h3>
                  <span className="text-[10px] px-3 py-1 rounded-full bg-[var(--accent)]/20 text-[var(--accent)] font-semibold border border-[var(--accent)]/30 uppercase tracking-wider">
                    Taste Engine
                  </span>
                </div>

                <p className="text-sm text-[var(--theme-text-secondary)] leading-relaxed">
                  Import your IMDb export CSV file (Watchlist, Star Ratings, and Custom Lists) to sync your historical viewing preferences directly into the ULTRA+ recommendation model.
                </p>

                <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.05] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-amber-400/10 border border-amber-400/20 flex items-center justify-center text-amber-400">
                      <UploadCloud className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">
                        {imdbImports.length > 0
                          ? `${imdbImports.reduce((acc, curr) => acc + curr.matchedCount, 0)} Titles Synchronized from IMDb`
                          : 'No IMDb Data Synced'}
                      </p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                        {imdbImports.length > 0
                          ? `Last synced: ${new Date(imdbImports[0].importedAt).toLocaleDateString()}`
                          : 'Upload your ratings CSV to calibrate recommendations instantly.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    {imdbImports.length > 0 && (
                      <button
                        onClick={deleteImdbData}
                        className="px-4 py-2 rounded-full bg-red-500/15 hover:bg-red-500/25 text-red-300 text-xs font-semibold transition-colors cursor-pointer border border-red-500/20"
                      >
                        Clear Data
                      </button>
                    )}
                    <button
                      onClick={() => setIsImdbModalOpen(true)}
                      className="flex-1 sm:flex-initial px-6 py-2.5 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-sm font-bold transition-all shadow-[0_0_16px_var(--accent-glow)] hover:scale-[1.02] active:scale-95 cursor-pointer flex items-center justify-center gap-2"
                    >
                      <UploadCloud className="w-4 h-4" />
                      <span>{imdbImports.length > 0 ? 'Sync More CSVs' : 'Import IMDb CSV'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* TASTE PROFILE & PERSONALIZATION SETTINGS */}
              <div className="p-6 rounded-3xl glossy-panel space-y-6">
                <div className="flex items-center justify-between border-b border-white/[0.05] pb-4">
                  <h3 className="text-lg font-bold text-[var(--theme-text)] flex items-center gap-2">
                    <Heart className="w-5 h-5 text-[var(--accent)]" />
                    <span>Taste Profile & Recommendation Controls</span>
                  </h3>
                  <button
                    onClick={() => setIsTasteModalOpen(true)}
                    className="px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 text-[var(--theme-text)] text-xs font-semibold border border-white/10 cursor-pointer transition-colors"
                  >
                    View Taste Analytics
                  </button>
                </div>

                {/* Live Taste Profile Summary Badge */}
                <div className="p-5 rounded-2xl bg-[var(--accent)]/10 border border-[var(--accent)]/20 space-y-2">
                  <p className="text-[11px] font-bold text-[var(--accent)] uppercase tracking-wider">
                    Active Taste Profile Status ({tasteProfile.totalSignalsCount} Signals)
                  </p>
                  <p className="text-sm font-medium text-[var(--theme-text)] italic">
                    "{tasteProfile.tasteSummaryText}"
                  </p>
                </div>

                {/* Fine-Tuning Toggles */}
                <div className="space-y-5 pt-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Include Watch History</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Factor in completed titles and series progression.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={personalizationSettings.useHistory}
                      onChange={(e) => updatePersonalizationSettings({ useHistory: e.target.checked })}
                      className="w-5 h-5 rounded cursor-pointer"
                      style={{ accentColor: accentColor }}
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.05] pt-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Include Star Ratings & IMDb Data</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Heavier positive weight to highly rated titles.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={personalizationSettings.useRatings}
                      onChange={(e) => updatePersonalizationSettings({ useRatings: e.target.checked })}
                      className="w-5 h-5 rounded cursor-pointer"
                      style={{ accentColor: accentColor }}
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.05] pt-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Include Favorites & My List</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Seed core themes and genres from saved favorites.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={personalizationSettings.useFavorites}
                      onChange={(e) => updatePersonalizationSettings({ useFavorites: e.target.checked })}
                      className="w-5 h-5 rounded cursor-pointer"
                      style={{ accentColor: accentColor }}
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.05] pt-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Discovery Balance</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Balance between safe familiar matches vs adventurous surprises.</p>
                    </div>
                    <select
                      value={personalizationSettings.discoveryBalance}
                      onChange={(e) => updatePersonalizationSettings({ discoveryBalance: e.target.value as any })}
                      className="px-4 py-2 rounded-xl bg-white/[0.03] border border-white/[0.08] text-sm font-semibold text-[var(--theme-text)] outline-none cursor-pointer"
                    >
                      <option value="conservative" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">Conservative (Closest Taste)</option>
                      <option value="balanced" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">Balanced (Recommended)</option>
                      <option value="adventurous" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">Adventurous (More Surprises)</option>
                    </select>
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-between border-t border-white/[0.05]">
                  <button
                    onClick={() => setIsOnboardingModalOpen(true)}
                    className="text-xs text-[var(--accent)] hover:underline font-bold cursor-pointer"
                  >
                    Re-run Taste Calibration Wizard
                  </button>
                  <button
                    onClick={resetPersonalization}
                    className="text-xs text-red-400 hover:text-red-300 font-bold cursor-pointer"
                  >
                    Reset Taste Profile
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'fero' && (
            <div className="p-6 rounded-3xl glossy-panel space-y-6">
              <h3 className="text-lg font-bold text-[var(--theme-text)] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[var(--accent)]" />
                <span>Fero AI Assistant Settings</span>
              </h3>
              <p className="text-sm text-[var(--theme-text-secondary)]">Manage your preferences for Fero, the conversational AI discovery engine.</p>
              
              <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.05] text-center space-y-3">
                <Sparkles className="w-8 h-8 text-[var(--accent)] mx-auto opacity-50" />
                <p className="text-sm font-bold text-[var(--theme-text)]">Fero is currently active</p>
                <p className="text-xs text-[var(--theme-text-secondary)]">Fero analyzes natural language search intent to provide rich discovery options.</p>
              </div>
            </div>
          )}

          {activeTab === 'account' && (
            <div className="p-6 rounded-3xl glossy-panel space-y-6">
              <h3 className="text-lg font-bold text-[var(--theme-text)] flex items-center gap-2 border-b border-white/[0.05] pb-4">
                <User className="w-5 h-5 text-[var(--accent)]" />
                <span>Account Details</span>
              </h3>
              {user ? (
                <div className="space-y-4">
                  <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.05] flex justify-between items-center gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--theme-text)]">Email Address</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1 truncate">{user.email}</p>
                    </div>
                    <button
                      onClick={() => setActiveTab('security')}
                      className="px-4 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] text-xs font-semibold text-[var(--theme-text)] transition-colors cursor-pointer shrink-0"
                    >
                      Manage Security
                    </button>
                  </div>
                  <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.05] flex justify-between items-center gap-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Subscription Plan</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">ULTRA+ Premium (4K HDR)</p>
                    </div>
                    <button className="px-4 py-2 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold transition-colors cursor-pointer shadow-[0_0_12px_var(--accent-glow)] shrink-0">
                      Manage Plan
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[var(--theme-text)]">Guest Mode Active</p>
                    <p className="text-xs text-[var(--theme-text-secondary)] max-w-lg leading-relaxed">
                      You are browsing as a guest with no linked email account. Sign in to sync watch history, profiles, and preferences across devices.
                    </p>
                  </div>
                  <button
                    onClick={() => onNavigate('/signin')}
                    className="px-5 py-2.5 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-bold transition-all shadow-[0_0_12px_var(--accent-glow)] hover:scale-[1.02] active:scale-95 cursor-pointer shrink-0"
                  >
                    Sign In
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="p-6 rounded-3xl glossy-panel space-y-6">
              <h3 className="text-lg font-bold text-[var(--theme-text)] flex items-center gap-2 border-b border-white/[0.05] pb-4">
                <User className="w-5 h-5 text-[var(--accent)]" />
                <span>Profile Customization</span>
              </h3>
              <div className="flex flex-col md:flex-row items-center gap-6 p-6 rounded-2xl bg-white/[0.02] border border-white/[0.05]">
                <div className="w-24 h-24 rounded-full ring-4 ring-white/10 overflow-hidden shrink-0">
                   <ProfileAvatar profile={activeProfile} size="xl" showFrame={false} />
                </div>
                <div className="flex-1 text-center md:text-left space-y-2">
                  <h4 className="text-xl font-black text-[var(--theme-text)]">{activeProfile?.displayName || activeProfile?.name}</h4>
                  <p className="text-sm text-[var(--theme-text-secondary)]">
                    Profile customization (Avatar, Theme, Accent Color, Fero Preferences) is managed individually per profile.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5 justify-center md:justify-end">
                  <button 
                    onClick={() => onNavigate('/profiles')}
                    className="px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[var(--theme-text)] text-sm font-bold transition-all active:scale-95 cursor-pointer whitespace-nowrap border border-white/15"
                  >
                    Who's Watching
                  </button>
                  <button 
                    onClick={() => onNavigate('/profile')}
                    className="px-6 py-2.5 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-sm font-bold transition-all shadow-[0_0_16px_var(--accent-glow)] hover:scale-[1.02] active:scale-95 cursor-pointer whitespace-nowrap"
                  >
                    Edit Active Profile
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="p-6 rounded-3xl glossy-panel space-y-6">
              <h3 className="text-lg font-bold text-[var(--theme-text)] flex items-center gap-2 border-b border-white/[0.05] pb-4">
                <Activity className="w-5 h-5 text-[var(--accent)]" />
                <span>Notification Preferences</span>
              </h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05]">
                  <div>
                    <p className="text-sm font-bold text-[var(--theme-text)]">New Content Alerts</p>
                    <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Get notified when movies or shows on your watchlist are released.</p>
                  </div>
                  <input type="checkbox" defaultChecked className="w-5 h-5 rounded cursor-pointer" style={{ accentColor: accentColor }} />
                </div>
                <div className="flex items-center justify-between p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05]">
                  <div>
                    <p className="text-sm font-bold text-[var(--theme-text)]">Watch Party Invitations</p>
                    <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Receive alerts when friends invite you to a watch party.</p>
                  </div>
                  <input type="checkbox" defaultChecked className="w-5 h-5 rounded cursor-pointer" style={{ accentColor: accentColor }} />
                </div>
                <div className="flex items-center justify-between p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05]">
                  <div>
                    <p className="text-sm font-bold text-[var(--theme-text)]">Fero Recommendations</p>
                    <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Weekly AI-curated discovery suggestions based on your taste profile.</p>
                  </div>
                  <input type="checkbox" defaultChecked className="w-5 h-5 rounded cursor-pointer" style={{ accentColor: accentColor }} />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'kids' && (
            <div className="space-y-8">
              <div className="p-6 rounded-3xl glossy-panel space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.05] pb-4">
                  <h3 className="text-lg font-bold text-[var(--theme-text)] flex items-center gap-2">
                    <Shield className="w-5 h-5 text-[var(--accent)]" />
                    <span>Age Personalisation, Kids Mode &amp; Parental Controls</span>
                  </h3>
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-white/10 text-[var(--theme-text)] border border-white/15">
                    {activeAgePolicy.isKids ? 'Kids Mode' : activeAgePolicy.profileType.toUpperCase()} • {activeAgePolicy.maxAgeBand} ({activeAgePolicy.ratingRegion})
                  </span>
                </div>

                <ParentalControlsEditor
                  profileId={activeProfile?.id || 'guest'}
                  isGuest={!activeProfile}
                  currentPolicy={activeAgePolicy}
                  onSavePolicy={async (next, auth) => {
                    if (activeProfile) {
                      return await updateActiveProfile(
                        {
                          isKids: next.isKids,
                          profileType: next.profileType,
                          age: next.age,
                          birthYear: next.birthYear,
                          ageBand: next.maxAgeBand,
                          ratingRegion: next.ratingRegion,
                          unknownRatingPolicy: next.unknownRatingPolicy,
                          kidsModeLocked: next.kidsModeLocked,
                          blockedTmdbIds: next.blockedTmdbIds
                        },
                        { parentalPin: auth.parentalPin }
                      );
                    }
                    return await updateGuestAgePolicy(
                      {
                        profileType: next.profileType,
                        isKids: next.isKids,
                        kidsModeLocked: next.kidsModeLocked,
                        age: next.age,
                        birthYear: next.birthYear,
                        maxAgeBand: next.maxAgeBand,
                        ratingRegion: next.ratingRegion,
                        unknownRatingPolicy: next.unknownRatingPolicy,
                        blockedTmdbIds: next.blockedTmdbIds
                      },
                      { parentalPin: auth.parentalPin }
                    );
                  }}
                />
              </div>

              <div className="p-6 rounded-3xl glossy-panel">
                <ClassificationMappingReference defaultRegion={activeAgePolicy.ratingRegion} />
              </div>
            </div>
          )}

          {activeTab === 'accessibility' && (
            <div className="p-6 rounded-3xl glossy-panel space-y-6">
              <h3 className="text-lg font-bold text-[var(--theme-text)] flex items-center gap-2 border-b border-white/[0.05] pb-4">
                <Eye className="w-5 h-5 text-[var(--accent)]" />
                <span>Accessibility</span>
              </h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05]">
                  <div>
                    <p className="text-sm font-bold text-[var(--theme-text)]">Reduce Motion</p>
                    <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Minimize animations and UI transitions across the app.</p>
                  </div>
                  <input type="checkbox" className="w-5 h-5 rounded cursor-pointer" style={{ accentColor: accentColor }} />
                </div>
                <div className="flex items-center justify-between p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05]">
                  <div>
                    <p className="text-sm font-bold text-[var(--theme-text)]">High Contrast Mode</p>
                    <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Increase contrast of text and interactive elements.</p>
                  </div>
                  <input type="checkbox" className="w-5 h-5 rounded cursor-pointer" style={{ accentColor: accentColor }} />
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Modals */}
      <ImdbImportModal isOpen={isImdbModalOpen} onClose={() => setIsImdbModalOpen(false)} />
      <TasteProfileModal isOpen={isTasteModalOpen} onClose={() => setIsTasteModalOpen(false)} />
      <OnboardingPersonalizeModal
        isOpen={isOnboardingModalOpen}
        onClose={() => setIsOnboardingModalOpen(false)}
        onOpenImdbImport={() => setIsImdbModalOpen(true)}
      />
      <PlaybackProtectionModal
        isOpen={isProtectionModalOpen}
        onClose={() => setIsProtectionModalOpen(false)}
        currentProviderId="vidcore"
        initialTab="suggestions"
      />
      <LanguageSelectorModal
        isOpen={isLanguageModalOpen}
        onClose={() => setIsLanguageModalOpen(false)}
      />
      <StreamDiagnosticsModal
        isOpen={isDiagnosticsModalOpen}
        onClose={() => setIsDiagnosticsModalOpen(false)}
        currentProviderId="vidcore"
      />
    </div>
  );
};
