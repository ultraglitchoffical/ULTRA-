// ULTRA+ AFK Mode — Settings Panel (Mounted under Settings → Appearance & Experience)

import React from 'react';
import {
  Moon,
  Play,
  LayoutGrid,
  Shuffle,
  Clock,
  Sparkles,
  Zap,
  RotateCcw,
  Heart,
  SlidersHorizontal
} from 'lucide-react';
import { useAfk } from '../../context/AfkContext';
import { useToast } from '../../context/ToastContext';
import {
  AFK_CLOCK_FONTS,
  CLOCK_SCREENSAVER_PRESETS,
  getBuiltInScreensaverById
} from '../../services/afk/afkCatalog';
import {
  AFK_TIMER_OPTIONS,
  AfkAnimationIntensity,
  AfkClockAlignment,
  AfkClockFont,
  AfkClockFontWeight,
  AfkClockPosition,
  AfkClockSize,
  AfkClockStyle,
  AfkDateFormat,
  AfkTimerOption,
  AfkTransitionStyle
} from '../../types/afk';

interface AfkSettingsSectionProps {
  onNavigate?: (path: string) => void;
}

const POSITION_OPTIONS: Array<{ value: AfkClockPosition; label: string }> = [
  { value: 'top-left', label: 'Top Left' },
  { value: 'top-center', label: 'Top Center' },
  { value: 'top-right', label: 'Top Right' },
  { value: 'center', label: 'Center' },
  { value: 'bottom-left', label: 'Bottom Left' },
  { value: 'bottom-center', label: 'Bottom Center' },
  { value: 'bottom-right', label: 'Bottom Right' }
];

const SHUFFLE_DURATIONS = [2, 5, 10, 15, 30, 60];
const SLIDE_DURATIONS = [8, 12, 14, 16, 20, 30];

export const AfkSettingsSection: React.FC<AfkSettingsSectionProps> = () => {
  const {
    settings,
    updateSettings,
    updateClockSettings,
    resetSettings,
    openPreview,
    openGallery,
    enterAfk,
    personalItems
  } = useAfk();
  const { showToast } = useToast();

  const activeDef = getBuiltInScreensaverById(settings.activeScreensaverId);
  const personalActive = personalItems.find((p) => p.id === settings.activeScreensaverId);
  const activeName =
    activeDef?.name ||
    personalActive?.title ||
    (settings.activeScreensaverId.startsWith('css_') ? 'Community Screensaver' : 'Movie & TV Carousel');

  const handleReset = () => {
    resetSettings();
    showToast('AFK Mode reset to defaults (Movie & TV Carousel, 1 hour timer).', 'info');
  };

  return (
    <div data-tv-zone="settings-appearance-afk" className="space-y-6 border-t border-white/[0.05] pt-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--theme-text-secondary)] flex items-center gap-1.5">
            <Moon className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>AFK Mode & Smart Screensaver</span>
          </p>
          <p className="text-xs text-[var(--theme-text-secondary)] mt-1 max-w-2xl leading-relaxed">
            Automatically transitions ULTRA+ into a lightweight ambient screensaver when you step away. Never
            interrupts active playback, Watch Parties, or open dialogs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openGallery}
            className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-[var(--theme-text)] cursor-pointer inline-flex items-center gap-1.5 transition-colors"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Browse Gallery</span>
          </button>
          <button
            type="button"
            onClick={() => openPreview(settings.activeScreensaverId, false)}
            className="px-3.5 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-bold hover:opacity-90 cursor-pointer inline-flex items-center gap-1.5 transition-opacity"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Preview Now</span>
          </button>
          <button
            type="button"
            onClick={enterAfk}
            className="px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-semibold text-[var(--theme-text-secondary)] hover:text-[var(--theme-text)] cursor-pointer transition-colors"
          >
            Enter AFK
          </button>
        </div>
      </div>

      {/* Master Toggle & Activation Timer */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-[var(--theme-text)]">Enable Automatic AFK Mode</p>
            <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
              Start screensaver automatically after inactivity.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) => updateSettings({ enabled: e.target.checked })}
            aria-label="Enable automatic AFK mode"
            className="w-5 h-5 accent-[var(--accent)] cursor-pointer shrink-0"
          />
        </div>

        <label className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-[var(--theme-text)]">Inactivity Timer</p>
            <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
              Default is 1 hour. Select Never to launch manually.
            </p>
          </div>
          <select
            value={String(settings.timerMinutes)}
            onChange={(e) => {
              const raw = e.target.value;
              const val: AfkTimerOption = raw === 'never' ? 'never' : (Number(raw) as AfkTimerOption);
              updateSettings({ timerMinutes: val });
            }}
            aria-label="AFK inactivity timer"
            className="px-3 py-2 rounded-xl bg-[#111318] border border-white/15 text-xs font-semibold text-white shrink-0"
          >
            {AFK_TIMER_OPTIONS.map((opt) => (
              <option key={String(opt.value)} value={String(opt.value)}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Active Screensaver & Shuffle */}
      <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[var(--theme-text-secondary)] font-semibold">
              Active Screensaver
            </p>
            <p className="text-base font-bold text-[var(--theme-text)] mt-0.5">{activeName}</p>
            <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5 inline-flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <Heart className="w-3 h-3" /> {settings.favoriteIds.length} favorites
              </span>
              <span className="inline-flex items-center gap-1">
                <Shuffle className="w-3 h-3" /> {settings.shuffleIds.length} in shuffle queue
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openGallery}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              Change
            </button>
            <button
              type="button"
              onClick={() => openPreview(undefined, true)}
              className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs font-semibold text-[var(--theme-text-secondary)] hover:text-white cursor-pointer inline-flex items-center gap-1.5"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Preview Shuffle</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/[0.05]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[var(--theme-text)]">Screensaver Shuffle</p>
              <p className="text-[11px] text-[var(--theme-text-secondary)]">
                Rotate through selected screensavers without back-to-back repeats.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.shuffleEnabled}
              onChange={(e) => updateSettings({ shuffleEnabled: e.target.checked })}
              aria-label="Enable screensaver shuffle"
              className="w-4 h-4 accent-[var(--accent)] cursor-pointer shrink-0"
            />
          </div>

          <label className="flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-[var(--theme-text)]">Rotate Every</span>
            <select
              value={settings.shuffleDurationMinutes}
              onChange={(e) => updateSettings({ shuffleDurationMinutes: Number(e.target.value) })}
              className="px-3 py-1.5 rounded-xl bg-[#111318] border border-white/15 text-xs text-white"
            >
              {SHUFFLE_DURATIONS.map((m) => (
                <option key={m} value={m}>
                  {m === 60 ? '1 hour' : `${m} minutes`}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Clock Overlay Customization */}
      <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[var(--theme-text)] flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[var(--accent)]" />
              <span>Clock & Date Overlay</span>
            </p>
            <p className="text-xs text-[var(--theme-text-secondary)] mt-0.5">
              Display a customizable timepiece over any screensaver.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.clockOverlay.enabled}
            onChange={(e) => updateClockSettings({ enabled: e.target.checked })}
            aria-label="Show clock overlay"
            className="w-5 h-5 accent-[var(--accent)] cursor-pointer"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-white/[0.05]">
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)]">Clock Style</span>
            <select
              value={settings.clockOverlay.style}
              onChange={(e) => updateClockSettings({ style: e.target.value as AfkClockStyle })}
              className="w-full px-3 py-2 rounded-xl bg-[#111318] border border-white/15 text-xs text-white"
            >
              {CLOCK_SCREENSAVER_PRESETS.map((c) => (
                <option key={c.id} value={c.clockStyle}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)]">Font</span>
            <select
              value={settings.clockOverlay.font}
              onChange={(e) => updateClockSettings({ font: e.target.value as AfkClockFont })}
              className="w-full px-3 py-2 rounded-xl bg-[#111318] border border-white/15 text-xs text-white"
            >
              {AFK_CLOCK_FONTS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)]">Position</span>
            <select
              value={settings.clockOverlay.position}
              onChange={(e) => updateClockSettings({ position: e.target.value as AfkClockPosition })}
              className="w-full px-3 py-2 rounded-xl bg-[#111318] border border-white/15 text-xs text-white"
            >
              {POSITION_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)]">Size</span>
            <select
              value={settings.clockOverlay.size}
              onChange={(e) => updateClockSettings({ size: e.target.value as AfkClockSize })}
              className="w-full px-3 py-2 rounded-xl bg-[#111318] border border-white/15 text-xs text-white"
            >
              <option value="sm">Small</option>
              <option value="md">Medium</option>
              <option value="lg">Large</option>
              <option value="xl">Extra Large</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)]">Weight</span>
            <select
              value={settings.clockOverlay.fontWeight}
              onChange={(e) => updateClockSettings({ fontWeight: e.target.value as AfkClockFontWeight })}
              className="w-full px-3 py-2 rounded-xl bg-[#111318] border border-white/15 text-xs text-white"
            >
              <option value="400">Regular</option>
              <option value="600">Semi-Bold</option>
              <option value="700">Bold</option>
              <option value="800">Extra Bold</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)]">Alignment</span>
            <select
              value={settings.clockOverlay.alignment}
              onChange={(e) => updateClockSettings({ alignment: e.target.value as AfkClockAlignment })}
              className="w-full px-3 py-2 rounded-xl bg-[#111318] border border-white/15 text-xs text-white"
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)]">Date Format</span>
            <select
              value={settings.clockOverlay.dateFormat}
              onChange={(e) => updateClockSettings({ dateFormat: e.target.value as AfkDateFormat })}
              className="w-full px-3 py-2 rounded-xl bg-[#111318] border border-white/15 text-xs text-white"
            >
              <option value="short">Short (Fri, Dec 20)</option>
              <option value="long">Long (Friday, December 20, 2026)</option>
              <option value="numeric">Numeric (12/20/2026)</option>
              <option value="weekday-only">Weekday Only</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)]">Text Color</span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={settings.clockOverlay.color}
                onChange={(e) => updateClockSettings({ color: e.target.value })}
                className="w-10 h-9 rounded-lg border border-white/15 bg-transparent cursor-pointer"
              />
              <span className="text-xs font-mono text-white/70">{settings.clockOverlay.color}</span>
            </div>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--theme-text-secondary)]">
              Opacity ({Math.round(settings.clockOverlay.opacity * 100)}%)
            </span>
            <input
              type="range"
              min={0.35}
              max={1}
              step={0.05}
              value={settings.clockOverlay.opacity}
              onChange={(e) => updateClockSettings({ opacity: Number(e.target.value) })}
              className="w-full accent-[var(--accent)] cursor-pointer mt-2"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-[var(--theme-text-secondary)]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.clockOverlay.format24h}
              onChange={(e) => updateClockSettings({ format24h: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            <span>24-hour format</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.clockOverlay.showSeconds}
              onChange={(e) => updateClockSettings({ showSeconds: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            <span>Show seconds</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.clockOverlay.showDate}
              onChange={(e) => updateClockSettings({ showDate: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            <span>Show date</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.clockOverlay.backdropScrim}
              onChange={(e) => updateClockSettings({ backdropScrim: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            <span>Subtle backdrop scrim</span>
          </label>
        </div>
      </div>

      {/* Carousel Personalization, Transitions & Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-4">
          <p className="text-sm font-bold text-[var(--theme-text)] flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            <span>Movie & TV Carousel</span>
          </p>

          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--theme-text-secondary)]">Use Personalization Engine</span>
              <input
                type="checkbox"
                checked={settings.carouselPersonalized}
                onChange={(e) => updateSettings({ carouselPersonalized: e.target.checked })}
                className="accent-[var(--accent)] cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--theme-text-secondary)]">Show overview text</span>
              <input
                type="checkbox"
                checked={settings.carouselShowDescription}
                onChange={(e) => updateSettings({ carouselShowDescription: e.target.checked })}
                className="accent-[var(--accent)] cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--theme-text-secondary)]">Show TMDB rating</span>
              <input
                type="checkbox"
                checked={settings.carouselShowRating}
                onChange={(e) => updateSettings({ carouselShowRating: e.target.checked })}
                className="accent-[var(--accent)] cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--theme-text-secondary)]">Content diversity</span>
              <select
                value={settings.carouselDiversity}
                onChange={(e) =>
                  updateSettings({
                    carouselDiversity: e.target.value as 'high' | 'balanced' | 'focused'
                  })
                }
                className="px-3 py-1.5 rounded-xl bg-[#111318] border border-white/15 text-xs text-white"
              >
                <option value="high">High (Broad discovery)</option>
                <option value="balanced">Balanced</option>
                <option value="focused">Focused on taste profile</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--theme-text-secondary)]">Slide duration</span>
              <select
                value={settings.carouselSlideSeconds}
                onChange={(e) => updateSettings({ carouselSlideSeconds: Number(e.target.value) })}
                className="px-3 py-1.5 rounded-xl bg-[#111318] border border-white/15 text-xs text-white"
              >
                {SLIDE_DURATIONS.map((s) => (
                  <option key={s} value={s}>
                    {s} seconds
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-4">
          <p className="text-sm font-bold text-[var(--theme-text)] flex items-center gap-1.5">
            <SlidersHorizontal className="w-4 h-4 text-[var(--accent)]" />
            <span>Motion & Performance</span>
          </p>

          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--theme-text-secondary)]">Transition style</span>
              <select
                value={settings.transitionStyle}
                onChange={(e) =>
                  updateSettings({ transitionStyle: e.target.value as AfkTransitionStyle })
                }
                className="px-3 py-1.5 rounded-xl bg-[#111318] border border-white/15 text-xs text-white"
              >
                <option value="cinematic">Cinematic zoom fade</option>
                <option value="fade">Fade</option>
                <option value="crossfade">Crossfade</option>
                <option value="slide">Slide</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--theme-text-secondary)]">Animation intensity</span>
              <select
                value={settings.animationIntensity}
                onChange={(e) =>
                  updateSettings({ animationIntensity: e.target.value as AfkAnimationIntensity })
                }
                className="px-3 py-1.5 rounded-xl bg-[#111318] border border-white/15 text-xs text-white"
              >
                <option value="full">Full</option>
                <option value="subtle">Subtle (Recommended)</option>
                <option value="minimal">Minimal</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--theme-text-secondary)]">Image quality strategy</span>
              <select
                value={settings.imageQualityStrategy}
                onChange={(e) =>
                  updateSettings({
                    imageQualityStrategy: e.target.value as 'auto' | 'balanced' | 'data-saver'
                  })
                }
                className="px-3 py-1.5 rounded-xl bg-[#111318] border border-white/15 text-xs text-white"
              >
                <option value="auto">Auto (Device-aware)</option>
                <option value="balanced">Balanced</option>
                <option value="data-saver">Data Saver</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--theme-text-secondary)] inline-flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                Lightweight AFK mode
              </span>
              <input
                type="checkbox"
                checked={settings.lightweightMode}
                onChange={(e) => updateSettings({ lightweightMode: e.target.checked })}
                className="accent-[var(--accent)] cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--theme-text-secondary)]">Pause background animations</span>
              <input
                type="checkbox"
                checked={settings.pauseBackgroundAnimations}
                onChange={(e) => updateSettings({ pauseBackgroundAnimations: e.target.checked })}
                className="accent-[var(--accent)] cursor-pointer"
              />
            </label>
          </div>
          <p className="text-[11px] text-[var(--theme-text-secondary)]">
            Automatically honors your system reduced-motion setting.
          </p>
        </div>
      </div>

      {/* Reset AFK Defaults */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleReset}
          className="px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-semibold text-[var(--theme-text-secondary)] hover:text-white cursor-pointer inline-flex items-center gap-1.5 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset AFK Defaults</span>
        </button>
      </div>
    </div>
  );
};
