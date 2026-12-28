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
  Server,
  Tv,
  Image as ImageIcon
} from 'lucide-react';
import { smartTvService, TvModePreference, SmartTvPlatform } from '../services/smartTvService';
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
import { AfkSettingsSection } from '../components/afk/AfkSettingsSection';
import {
  usePerformanceProfile,
  PerformancePreference,
  useBackdropQuality,
  BackdropQualityPreference
} from '../utils/performance';
import {
  BACKGROUND_PRESET_OPTIONS,
  DEFAULT_CUSTOM_GRADIENT
} from '../lib/backgroundPresets';
import type { BackgroundAppearancePreset, CustomBackgroundGradient } from '../types/index';

export type SettingsTab = 'account' | 'profile' | 'appearance' | 'playback' | 'language' | 'notifications' | 'personalization' | 'fero' | 'privacy' | 'kids' | 'accessibility' | 'security';

export const SettingsPage: React.FC<{ onNavigate: (path: string) => void }> = ({ onNavigate }) => {
  usePageSEO({
    title: 'Account & Streaming Settings — ULTRA+',
    description: 'Manage playback preferences, themes, privacy controls, and user profiles on ULTRA+.',
    path: '/settings',
    isPrivate: true
  });
  const {
    preference: perfPreference,
    effectiveProfile: effectivePerfProfile,
    snapshot: perfSnapshot,
    setPreference: setPerfPreference
  } = usePerformanceProfile();
  const {
    preference: backdropPreference,
    resolvedQuality: resolvedBackdropQuality,
    label: backdropQualityLabel,
    reason: backdropQualityReason,
    isAutoSteppedDown: isBackdropSteppedDown,
    setPreference: setBackdropPreference
  } = useBackdropQuality();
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
  const [silenceProtectionTips, setSilenceProtectionTips] = useState<boolean>(() => {
    return browserProtectionService.isProtectionDismissed(activeProfile?.id);
  });

  useEffect(() => {
    setSilenceProtectionTips(browserProtectionService.isProtectionDismissed(activeProfile?.id));
    return browserProtectionService.subscribe(() => {
      setSilenceProtectionTips(browserProtectionService.isProtectionDismissed(activeProfile?.id));
    });
  }, [activeProfile?.id]);

  const [tvPref, setTvPref] = useState<TvModePreference>(() => smartTvService.getPreference());
  const [tvPlatform, setTvPlatform] = useState<SmartTvPlatform>(() => smartTvService.getPlatform());
  const [tvActive, setTvActive] = useState<boolean>(() => smartTvService.isTvModeActive());

  useEffect(() => {
    return smartTvService.subscribe((active, plat) => {
      setTvActive(active);
      setTvPlatform(plat);
    });
  }, []);

  const handleTvPrefChange = (pref: TvModePreference) => {
    setTvPref(pref);
    smartTvService.setPreference(pref);
    showToast(`Smart TV Mode set to: ${pref}`, 'success');
  };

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

  const handleToggleSilenceProtectionTips = (silenced: boolean) => {
    setSilenceProtectionTips(silenced);
    if (silenced) {
      browserProtectionService.setProtectionDismissed(true, activeProfile?.id);
      showToast('Pre-playback protection screen hidden for this profile', 'info');
    } else {
      browserProtectionService.restoreProtectionScreen(activeProfile?.id);
      showToast('Pre-playback protection screen restored for this profile', 'info');
    }
  };

  const handleRestoreProtectionScreen = () => {
    browserProtectionService.restoreProtectionScreen(activeProfile?.id);
    setSilenceProtectionTips(false);
    showToast('Pre-playback protection screen restored for this profile', 'success');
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
    { id: 'appearance', label: 'Appearance & Experience', icon: Palette },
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
    <div className="min-h-screen pb-24 px-4 sm:px-8 md:px-12 pt-24 sm:pt-28 max-w-7xl mx-auto space-y-8">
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
          <div
            data-tv-group="sidebar"
            role="tablist"
            aria-label="Settings sections"
            className="flex lg:flex-col gap-2 overflow-x-auto no-scrollbar lg:overflow-visible pb-2 lg:pb-0"
          >
            {tabs.map(tab => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                data-tv-active={activeTab === tab.id ? 'true' : undefined}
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
        <div data-tv-group="sidebar-panel" className="flex-1 space-y-8 min-w-0">
          
          {/* PWA Install Page Card */}
          <div data-tv-zone="settings-pwa">
            <PWAInstallButton variant="full" onNavigate={onNavigate} />
          </div>
          
          {activeTab === 'security' && (
            <div data-tv-zone="settings-security">
              <SecurityPrivacyDashboard onNavigate={onNavigate} />
            </div>
          )}

          {activeTab === 'privacy' && (
            <div data-tv-zone="settings-privacy" className="p-6 rounded-3xl glossy-panel space-y-6">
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
              <div data-tv-zone="settings-appearance-header" className="flex items-center justify-between border-b border-white/[0.05] pb-4">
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
              <div data-tv-zone="settings-appearance-themes" className="space-y-4">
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

              {/* 1b. Global Background Appearance (Default & Fallback Canvas) */}
              <div data-tv-zone="settings-appearance-background" className="space-y-4 border-t border-white/[0.05] pt-6">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--theme-text-secondary)] flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>Default Background Appearance</span>
                    </p>
                    <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                      Shown whenever no title artwork is active or backdrop images fail to load. Dynamic artwork still layers smoothly during browsing.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[var(--theme-text-secondary)] uppercase">
                    {BACKGROUND_PRESET_OPTIONS.find((p) => p.id === (preferences.backgroundAppearance || 'charcoal'))?.name || 'Dark Grey / Charcoal'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {BACKGROUND_PRESET_OPTIONS.map((preset) => {
                    const active = (preferences.backgroundAppearance || 'charcoal') === preset.id;
                    const customPreview =
                      preset.id === 'custom_gradient' && preferences.customBackgroundGradient
                        ? `linear-gradient(${preferences.customBackgroundGradient.angle ?? 145}deg, ${preferences.customBackgroundGradient.fromColor} 0%, ${
                            preferences.customBackgroundGradient.viaColor || preferences.customBackgroundGradient.fromColor
                          } 50%, ${preferences.customBackgroundGradient.toColor} 100%)`
                        : preset.swatchBackground;

                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          updatePreferences({
                            backgroundAppearance: preset.id as BackgroundAppearancePreset,
                            ...(preset.id === 'custom_gradient' && !preferences.customBackgroundGradient
                              ? { customBackgroundGradient: DEFAULT_CUSTOM_GRADIENT }
                              : {})
                          })
                        }
                        className={`p-3.5 rounded-2xl text-left border cursor-pointer transition-all flex items-center gap-3 ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-bg)] shadow-[0_0_16px_var(--accent-glow)]'
                            : 'border-white/[0.05] bg-white/[0.02] hover:bg-white/[0.05]'
                        }`}
                      >
                        <span
                          className="w-9 h-9 rounded-xl shrink-0 border border-white/15 shadow-inner"
                          style={{ background: customPreview }}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--theme-text)] truncate">{preset.name}</p>
                          <p className="text-[11px] text-[var(--theme-text-secondary)] line-clamp-1 mt-0.5">{preset.description}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {(preferences.backgroundAppearance || 'charcoal') === 'custom_gradient' && (
                  <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.08] space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <p className="text-xs font-bold text-[var(--theme-text)] uppercase tracking-wider">Custom Gradient Stops</p>
                      <button
                        type="button"
                        onClick={() => updatePreferences({ customBackgroundGradient: DEFAULT_CUSTOM_GRADIENT })}
                        className="text-[11px] text-[var(--theme-text-secondary)] hover:text-[var(--theme-text)] cursor-pointer"
                      >
                        Reset Gradient
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 items-center">
                      {(['fromColor', 'viaColor', 'toColor'] as const).map((stopKey) => {
                        const cfg = preferences.customBackgroundGradient || DEFAULT_CUSTOM_GRADIENT;
                        const label = stopKey === 'fromColor' ? 'Top Color' : stopKey === 'viaColor' ? 'Mid Color' : 'Bottom Color';
                        const value = cfg[stopKey] || DEFAULT_CUSTOM_GRADIENT[stopKey] || '#13161E';
                        return (
                          <label key={stopKey} className="space-y-1.5 block">
                            <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)] block">{label}</span>
                            <div className="flex items-center gap-2">
                              <input
                                type="color"
                                value={value}
                                onChange={(e) => {
                                  const nextGrad: CustomBackgroundGradient = {
                                    ...DEFAULT_CUSTOM_GRADIENT,
                                    ...(preferences.customBackgroundGradient || {}),
                                    [stopKey]: e.target.value
                                  };
                                  updatePreferences({
                                    backgroundAppearance: 'custom_gradient',
                                    customBackgroundGradient: nextGrad
                                  });
                                }}
                                className="w-10 h-9 rounded-lg cursor-pointer bg-transparent border border-white/15"
                              />
                              <span className="text-[11px] font-mono text-[var(--theme-text-secondary)] uppercase">{value}</span>
                            </div>
                          </label>
                        );
                      })}
                      <label className="space-y-1.5 block">
                        <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)] block">
                          Angle ({(preferences.customBackgroundGradient || DEFAULT_CUSTOM_GRADIENT).angle}°)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          step={5}
                          value={(preferences.customBackgroundGradient || DEFAULT_CUSTOM_GRADIENT).angle}
                          onChange={(e) => {
                            const nextGrad: CustomBackgroundGradient = {
                              ...DEFAULT_CUSTOM_GRADIENT,
                              ...(preferences.customBackgroundGradient || {}),
                              angle: Number(e.target.value)
                            };
                            updatePreferences({
                              backgroundAppearance: 'custom_gradient',
                              customBackgroundGradient: nextGrad
                            });
                          }}
                          className="w-full cursor-pointer"
                          style={{ accentColor: accentColor }}
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Approved Accent Registry */}
              <div data-tv-zone="settings-appearance-accents" className="space-y-4 border-t border-white/[0.05] pt-6">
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
              <div data-tv-zone="settings-appearance-custom" className="space-y-4 border-t border-white/[0.05] pt-6">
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

              {/* 4. Performance & Resource Profile */}
              <div data-tv-zone="settings-appearance-perf" className="space-y-4 border-t border-white/[0.05] pt-6">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--theme-text-secondary)] flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>Performance & Resource Profile</span>
                    </p>
                    <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                      Controls visual blur complexity, image texture sizes, and background preloading to keep GPU and RAM usage smooth.
                    </p>
                  </div>
                  <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[var(--theme-text-secondary)]">
                    Active: {effectivePerfProfile}
                    {perfSnapshot.deviceMemory ? ` • ${perfSnapshot.deviceMemory}GB RAM` : ''}
                    {perfSnapshot.hardwareConcurrency ? ` • ${perfSnapshot.hardwareConcurrency} cores` : ''}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {([
                    {
                      id: 'auto',
                      label: 'Auto (Recommended)',
                      desc: 'Adapts dynamically using device hardware, network, and motion signals'
                    },
                    {
                      id: 'standard',
                      label: 'Standard',
                      desc: 'Full cinematic atmosphere, crisp HD artwork, and hover motion'
                    },
                    {
                      id: 'efficiency',
                      label: 'Efficiency',
                      desc: 'Lighter blurs and balanced poster sizes for lower GPU/battery draw'
                    },
                    {
                      id: 'low-resource',
                      label: 'Low-Resource',
                      desc: 'Disables heavy backdrop blurs, ambient mesh, and preloading'
                    }
                  ] as { id: PerformancePreference; label: string; desc: string }[]).map((opt) => {
                    const isSelected = perfPreference === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setPerfPreference(opt.id);
                          showToast(`Performance profile set to ${opt.label}`, 'success');
                        }}
                        className={`p-4 rounded-2xl text-left border cursor-pointer transition-all ${
                          isSelected
                            ? 'border-[var(--accent)] bg-[var(--accent-bg)] shadow-[0_0_16px_var(--accent-glow)]'
                            : 'border-white/[0.05] bg-white/[0.02] hover:bg-white/[0.05]'
                        }`}
                      >
                        <p className="text-sm font-bold text-[var(--theme-text)]">{opt.label}</p>
                        <p className="text-xs text-[var(--theme-text-secondary)] mt-1 leading-relaxed">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4b. Adaptive Backdrop Image Quality */}
              <div data-tv-zone="settings-appearance-backdrop-quality" className="space-y-4 border-t border-white/[0.05] pt-6">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--theme-text-secondary)] flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>Backdrop Image Quality</span>
                    </p>
                    <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                      Controls backdrop artwork sharpness across movie, series, and anime pages and carousels. Auto adapts to screen, hardware, network, and image load speed.
                    </p>
                  </div>
                  <span className={`text-[11px] font-mono px-2.5 py-1 rounded-lg border ${
                    isBackdropSteppedDown
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                      : 'bg-white/[0.04] border-white/[0.08] text-[var(--theme-text-secondary)]'
                  }`}>
                    Active: {backdropQualityLabel}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {([
                    {
                      id: 'auto',
                      label: 'Auto (Recommended)',
                      desc: 'Selects highest smooth tier and steps down automatically if loads slow down'
                    },
                    {
                      id: 'normal',
                      label: 'Normal',
                      desc: 'Fast, lightweight 780p backdrops ideal for slower networks or lower memory'
                    },
                    {
                      id: 'hd',
                      label: 'HD',
                      desc: 'Crisp high-definition 1280p hero artwork with balanced carousel cards'
                    },
                    {
                      id: '4k',
                      label: '4K',
                      desc: 'Full original-resolution cinema backdrops for large, high-DPI displays'
                    }
                  ] as { id: BackdropQualityPreference; label: string; desc: string }[]).map((opt) => {
                    const isSelected = backdropPreference === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setBackdropPreference(opt.id);
                          showToast(`Backdrop quality set to ${opt.label}`, 'success');
                        }}
                        className={`p-4 rounded-2xl text-left border cursor-pointer transition-all ${
                          isSelected
                            ? 'border-[var(--accent)] bg-[var(--accent-bg)] shadow-[0_0_16px_var(--accent-glow)]'
                            : 'border-white/[0.05] bg-white/[0.02] hover:bg-white/[0.05]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-[var(--theme-text)]">{opt.label}</p>
                          {opt.id === 'auto' && (
                            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-white/[0.06] text-[var(--theme-text-secondary)]">
                              {resolvedBackdropQuality.toUpperCase()}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--theme-text-secondary)] mt-1 leading-relaxed">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[var(--theme-text-secondary)]">
                  {backdropQualityReason}
                </p>
              </div>

              {/* 5. Smart TV & Remote Navigation */}
              <div data-tv-zone="settings-appearance-tv" className="space-y-4 border-t border-white/[0.05] pt-6">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--theme-text-secondary)] flex items-center gap-1.5">
                      <Tv className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>Smart TV & Remote Navigation</span>
                    </p>
                    <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                      Universal spatial navigation and D-pad remote controls for Samsung Tizen, LG webOS, Google TV, Android TV, Fire TV, and Hisense VIDAA.
                    </p>
                  </div>
                  <span className={`text-[11px] font-mono px-2.5 py-1 rounded-lg border ${
                    tvActive
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : 'bg-white/[0.04] border-white/[0.08] text-[var(--theme-text-secondary)]'
                  }`}>
                    {tvActive ? `TV Mode Active (${tvPlatform})` : `Standard Browser (${tvPlatform})`}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      id: 'auto',
                      label: 'Automatic (Default)',
                      desc: 'Automatically detects smart TV browsers (Tizen, webOS, Android TV, VIDAA, Fire TV)'
                    },
                    {
                      id: 'always',
                      label: 'Always Enabled',
                      desc: 'Forces TV Mode spatial D-pad navigation and high-contrast focus rings everywhere'
                    },
                    {
                      id: 'disabled',
                      label: 'Disabled',
                      desc: 'Standard desktop or mobile browser navigation'
                    }
                  ].map((tvOpt) => {
                    const active = tvPref === tvOpt.id;
                    return (
                      <button
                        key={tvOpt.id}
                        type="button"
                        onClick={() => handleTvPrefChange(tvOpt.id as TvModePreference)}
                        className={`p-4 rounded-2xl text-left border cursor-pointer transition-all ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-bg)] shadow-[0_0_16px_var(--accent-glow)]'
                            : 'border-white/[0.05] bg-white/[0.02] hover:bg-white/[0.05]'
                        }`}
                      >
                        <p className="text-sm font-bold text-[var(--theme-text)]">{tvOpt.label}</p>
                        <p className="text-xs text-[var(--theme-text-secondary)] mt-1">{tvOpt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 6. AFK Mode & Smart Screensaver */}
              <AfkSettingsSection onNavigate={onNavigate} />
            </div>
          )}

          {activeTab === 'playback' && (
            <div className="space-y-8">
              <div data-tv-zone="settings-playback-options" className="p-6 rounded-3xl glossy-panel space-y-6">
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

              {/* Browser Protection & Pre-Playback Screen Settings */}
              <div className="p-6 rounded-3xl glossy-panel space-y-6">
                <div data-tv-zone="settings-playback-protection-header" className="flex items-center justify-between gap-3 border-b border-white/[0.05] pb-4 flex-wrap">
                  <h3 className="text-lg font-bold text-[var(--theme-text)] flex items-center gap-2">
                    <Shield className="w-5 h-5 text-[var(--accent)]" />
                    <span>Player Protection &amp; Browser Guidance</span>
                  </h3>
                  <button
                    onClick={() => setIsProtectionModalOpen(true)}
                    className="text-xs px-3.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-[var(--theme-text)] font-semibold border border-white/[0.08] transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <span>Protect Your Playback Experience</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-sm text-[var(--theme-text-secondary)] leading-relaxed">
                  Five unsandboxed secondary players (VidFast, ULTRAPLAYER / VidCore, VidRock, CinemaOS, and Vidy) may display ads, pop-ups, or redirects. ULTRA+ shows a pre-playback protection screen before loading them unless dismissed for this profile.
                </p>

                {/* Honest Browser Info Banner */}
                <div data-tv-zone="settings-playback-retest" className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <Globe className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span className="text-[var(--theme-text-secondary)]">Detected Browser:</span>
                    <strong className="text-[var(--theme-text)] font-bold">
                      {protectionReport?.browserDisplayName || 'Detecting...'}
                    </strong>
                    <span className="text-white/20 hidden sm:inline">•</span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/[0.06] text-[var(--theme-text-secondary)] font-medium text-[11px]">
                      <HelpCircle className="w-3.5 h-3.5" /> Extension status cannot be verified by websites
                    </span>
                  </div>
                </div>

                {/* Recommended Browsers (Built-In Zero-Setup Protection) */}
                <div data-tv-zone="settings-playback-browsers" className="space-y-3 pt-2">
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
                <div data-tv-zone="settings-playback-extensions" className="space-y-3 pt-4 border-t border-white/[0.05]">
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

                {/* Pre-Playback Protection Screen Restore / Suppress Control */}
                <div data-tv-zone="settings-playback-silence" className="space-y-3 border-t border-white/[0.05] pt-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Pre-Playback Protection Screen</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">
                        {silenceProtectionTips
                          ? 'Currently hidden for this profile when opening unsandboxed secondary players.'
                          : 'Enabled for this profile. Appears before loading VidFast, ULTRAPLAYER, VidRock, CinemaOS, and Vidy.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleRestoreProtectionScreen}
                        className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-[var(--theme-text)] transition-colors cursor-pointer"
                      >
                        Restore protection screen
                      </button>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--theme-text-secondary)] hover:text-[var(--theme-text)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={silenceProtectionTips}
                      onChange={(e) => handleToggleSilenceProtectionTips(e.target.checked)}
                      className="w-4 h-4 rounded cursor-pointer"
                      style={{ accentColor: accentColor }}
                    />
                    <span>Don&apos;t show the pre-playback protection screen again for this profile</span>
                  </label>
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

                <div data-tv-zone="settings-language-main" className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.05] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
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
                <div data-tv-zone="settings-language-shortcuts" className="space-y-3 pt-2">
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
                <div data-tv-zone="settings-language-reset" className="flex items-center justify-between border-t border-white/[0.05] pt-4">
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
              <div data-tv-zone="settings-imdb-sync" className="p-6 rounded-3xl glossy-panel space-y-6">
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
                <div data-tv-zone="settings-taste-header" className="flex items-center justify-between border-b border-white/[0.05] pb-4">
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
                <div data-tv-zone="settings-taste-toggles" className="space-y-5 pt-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Include Watch History</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Factor in completed titles, episodes, and anime progression.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={personalizationSettings.useWatchHistory ?? personalizationSettings.useHistory ?? true}
                      onChange={(e) => updatePersonalizationSettings({ useWatchHistory: e.target.checked, useHistory: e.target.checked })}
                      className="w-5 h-5 rounded cursor-pointer"
                      style={{ accentColor: accentColor }}
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.05] pt-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Include Star Ratings &amp; IMDb Data</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Heavier positive weight to highly rated titles and dislike suppression for low scores.</p>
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
                      <p className="text-sm font-bold text-[var(--theme-text)]">Include Favorites &amp; My List</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Seed core themes and genres from saved favorites and watchlist.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={personalizationSettings.useFavorites}
                      onChange={(e) => updatePersonalizationSettings({ useFavorites: e.target.checked, useMyList: e.target.checked })}
                      className="w-5 h-5 rounded cursor-pointer"
                      style={{ accentColor: accentColor }}
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.05] pt-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Include Search &amp; Exploration Signals</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Learn from recent searches (e.g. genres, anime, regional cinema) alongside onboarding genres.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={personalizationSettings.useSearches !== false}
                      onChange={(e) => updatePersonalizationSettings({ useSearches: e.target.checked, useFavoriteGenres: e.target.checked })}
                      className="w-5 h-5 rounded cursor-pointer"
                      style={{ accentColor: accentColor }}
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.05] pt-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Hide Dismissed &amp; &quot;Not Interested&quot; Titles</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Exclude hidden titles and penalize disliked patterns across discovery rows.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={personalizationSettings.excludeNotInterested !== false}
                      onChange={(e) => updatePersonalizationSettings({ excludeNotInterested: e.target.checked, useLikesDislikes: e.target.checked })}
                      className="w-5 h-5 rounded cursor-pointer"
                      style={{ accentColor: accentColor }}
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.05] pt-4 gap-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Format Variety Mix</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Balance Movies, TV Series, and Anime across adaptive rails.</p>
                    </div>
                    <select
                      value={personalizationSettings.preferredVarietyMix || 'auto'}
                      onChange={(e) => updatePersonalizationSettings({ preferredVarietyMix: e.target.value as any })}
                      className="px-4 py-2 rounded-xl bg-white/[0.03] border border-white/[0.08] text-sm font-semibold text-[var(--theme-text)] outline-none cursor-pointer"
                    >
                      <option value="auto" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">Auto Unified Mix</option>
                      <option value="movies" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">Favor Films</option>
                      <option value="series" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">Favor Series</option>
                      <option value="cross-format" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">Cross-Format Variety</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.05] pt-4 gap-4">
                    <div>
                      <p className="text-sm font-bold text-[var(--theme-text)]">Discovery Balance</p>
                      <p className="text-xs text-[var(--theme-text-secondary)] mt-1">Balance between safe familiar matches vs adventurous surprises.</p>
                    </div>
                    <select
                      value={personalizationSettings.discoveryBalance || 'balanced'}
                      onChange={(e) => updatePersonalizationSettings({ discoveryBalance: e.target.value as any })}
                      className="px-4 py-2 rounded-xl bg-white/[0.03] border border-white/[0.08] text-sm font-semibold text-[var(--theme-text)] outline-none cursor-pointer"
                    >
                      <option value="conservative" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">Conservative (Closest Taste)</option>
                      <option value="balanced" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">Balanced (Recommended)</option>
                      <option value="adventurous" className="bg-[var(--ultra-bg-elevated)] text-[var(--theme-text)]">Adventurous (More Surprises)</option>
                    </select>
                  </div>
                </div>

                <div data-tv-zone="settings-taste-actions" className="pt-4 space-y-3 border-t border-white/[0.05]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      onClick={() => onNavigate('/onboarding')}
                      className="text-xs text-[var(--accent)] hover:underline font-bold cursor-pointer"
                    >
                      Open Full Taste Onboarding &amp; Live Preview
                    </button>
                    <button
                      onClick={resetPersonalization}
                      className="text-xs text-red-400 hover:text-red-300 font-bold cursor-pointer"
                    >
                      Reset Taste Profile
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-[var(--theme-text-secondary)]">Quick update section:</span>
                    {[
                      { label: 'Movies', step: 'movies' },
                      { label: 'TV Series', step: 'tv' },
                      { label: 'Anime', step: 'anime' },
                      { label: 'Genres', step: 'genres' },
                      { label: 'Creators', step: 'creators' },
                      { label: 'Languages', step: 'languages' },
                      { label: 'Tuners', step: 'tuners' }
                    ].map((s) => (
                      <button
                        key={s.step}
                        onClick={() => onNavigate(`/onboarding?step=${s.step}`)}
                        className="px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-[11px] font-semibold text-[var(--theme-text)] cursor-pointer transition-colors"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'fero' && (
            <div data-tv-zone="settings-fero" className="p-6 rounded-3xl glossy-panel space-y-6">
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
            <div data-tv-zone="settings-account" className="p-6 rounded-3xl glossy-panel space-y-6">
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
            <div data-tv-zone="settings-profile" className="p-6 rounded-3xl glossy-panel space-y-6">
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
                    onClick={() => onNavigate('/onboarding')}
                    className="px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[var(--theme-text)] text-sm font-bold transition-all active:scale-95 cursor-pointer whitespace-nowrap border border-white/15"
                  >
                    Personalize Feed
                  </button>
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
            <div data-tv-zone="settings-notifications" className="p-6 rounded-3xl glossy-panel space-y-6">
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
            <div data-tv-zone="settings-kids" className="space-y-8">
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
            <div data-tv-zone="settings-accessibility" className="p-6 rounded-3xl glossy-panel space-y-6">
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
      <TasteProfileModal
        isOpen={isTasteModalOpen}
        onClose={() => setIsTasteModalOpen(false)}
        onOpenOnboarding={() => {
          setIsTasteModalOpen(false);
          if (onNavigate) {
            onNavigate('/onboarding');
          } else {
            setIsOnboardingModalOpen(true);
          }
        }}
      />
      <OnboardingPersonalizeModal
        isOpen={isOnboardingModalOpen}
        onClose={() => setIsOnboardingModalOpen(false)}
        onOpenImdbImport={() => setIsImdbModalOpen(true)}
      />
      <PlaybackProtectionModal
        isOpen={isProtectionModalOpen}
        onClose={() => setIsProtectionModalOpen(false)}
        currentProviderId="vidfast"
        initialTab="help"
      />
      <LanguageSelectorModal
        isOpen={isLanguageModalOpen}
        onClose={() => setIsLanguageModalOpen(false)}
      />
      <StreamDiagnosticsModal
        isOpen={isDiagnosticsModalOpen}
        onClose={() => setIsDiagnosticsModalOpen(false)}
        currentProviderId="vidfast"
      />
    </div>
  );
};
