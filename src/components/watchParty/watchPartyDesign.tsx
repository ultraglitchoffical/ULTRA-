// ULTRA+ Watch Party 2.0 Design System & Personal Preference Persistence
// Reusable glossy rounded surfaces, adaptive layout presets, and room themes.

import React from 'react';
import { WatchPartyLayoutMode, WatchPartyRoomTheme } from '../../types/watchParty';

export interface WatchPartyThemeOption {
  id: WatchPartyRoomTheme;
  label: string;
  description: string;
  swatchClass: string;
  cssClass: string;
}

export const WATCH_PARTY_THEMES: WatchPartyThemeOption[] = [
  {
    id: 'midnight',
    label: 'Midnight',
    description: 'Deep slate with cool blue atmospheric glow',
    swatchClass: 'from-slate-900 via-sky-900/80 to-indigo-900/80',
    cssClass: 'wp-theme-midnight'
  },
  {
    id: 'cinema',
    label: 'Cinema',
    description: 'Obsidian room with warm projector lighting',
    swatchClass: 'from-zinc-950 via-amber-950/70 to-rose-950/60',
    cssClass: 'wp-theme-cinema'
  },
  {
    id: 'aurora',
    label: 'Aurora',
    description: 'Dark teal ambient glow inspired by northern skies',
    swatchClass: 'from-slate-950 via-teal-900/80 to-sky-950/80',
    cssClass: 'wp-theme-aurora'
  },
  {
    id: 'minimal',
    label: 'Minimal',
    description: 'Pure neutral monochrome distraction-free canvas',
    swatchClass: 'from-neutral-950 via-zinc-900 to-neutral-900',
    cssClass: 'wp-theme-minimal'
  },
  {
    id: 'cosmic',
    label: 'Cosmic',
    description: 'Indigo-violet depth with subtle starlit luminance',
    swatchClass: 'from-indigo-950 via-violet-950/85 to-slate-950',
    cssClass: 'wp-theme-cosmic'
  },
  {
    id: 'velvet',
    label: 'Velvet',
    description: 'Warm dusk plum suited for late-night screenings',
    swatchClass: 'from-stone-950 via-rose-950/80 to-orange-950/60',
    cssClass: 'wp-theme-velvet'
  }
];

export const WATCH_PARTY_LAYOUT_MODES: {
  id: WatchPartyLayoutMode;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  { id: 'standard', label: 'Standard', shortLabel: 'Standard', description: 'Balanced player and side panel' },
  { id: 'cinema', label: 'Cinema', shortLabel: 'Cinema', description: 'Maximum player stage width' },
  { id: 'chat', label: 'Chat Focus', shortLabel: 'Chat', description: 'Expanded conversation view' },
  { id: 'social', label: 'Social View', shortLabel: 'Social', description: 'Emphasise viewers, chat & call' },
  { id: 'compact', label: 'Compact', shortLabel: 'Compact', description: 'Tight spacing for smaller displays' }
];

export interface WatchPartyPersonalPrefs {
  layoutMode: WatchPartyLayoutMode;
  themeOverride: WatchPartyRoomTheme | null;
  sidePanelWidth: number;
  sidePanelPosition: 'right' | 'left';
  showReactions: boolean;
  soundboardMuted: boolean;
  soundboardVolume: number; // 0..1
  reducedEffects: boolean;
}

const PREFS_STORAGE_KEY = 'ultra_wp_personal_prefs_v2';

export const DEFAULT_WP_PERSONAL_PREFS: WatchPartyPersonalPrefs = {
  layoutMode: 'standard',
  themeOverride: null,
  sidePanelWidth: 380,
  sidePanelPosition: 'right',
  showReactions: true,
  soundboardMuted: false,
  soundboardVolume: 0.45,
  reducedEffects: false
};

export function loadWatchPartyPersonalPrefs(): WatchPartyPersonalPrefs {
  if (typeof window === 'undefined') return DEFAULT_WP_PERSONAL_PREFS;
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_WP_PERSONAL_PREFS;
    const parsed = JSON.parse(raw);
    const validLayouts: WatchPartyLayoutMode[] = ['cinema', 'standard', 'chat', 'social', 'compact'];
    const validThemes: WatchPartyRoomTheme[] = ['midnight', 'cinema', 'aurora', 'minimal', 'cosmic', 'velvet'];
    return {
      layoutMode: validLayouts.includes(parsed?.layoutMode) ? parsed.layoutMode : 'standard',
      themeOverride: validThemes.includes(parsed?.themeOverride) ? parsed.themeOverride : null,
      sidePanelWidth: Math.min(520, Math.max(296, Number(parsed?.sidePanelWidth) || 380)),
      sidePanelPosition: parsed?.sidePanelPosition === 'left' ? 'left' : 'right',
      showReactions: parsed?.showReactions !== false,
      soundboardMuted: Boolean(parsed?.soundboardMuted),
      soundboardVolume: Math.min(1, Math.max(0, Number.isFinite(Number(parsed?.soundboardVolume)) ? Number(parsed.soundboardVolume) : 0.45)),
      reducedEffects: Boolean(parsed?.reducedEffects)
    };
  } catch {
    return DEFAULT_WP_PERSONAL_PREFS;
  }
}

export function saveWatchPartyPersonalPrefs(next: WatchPartyPersonalPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function getThemeCssClass(themeId?: WatchPartyRoomTheme | null): string {
  const found = WATCH_PARTY_THEMES.find((t) => t.id === themeId);
  return found?.cssClass || 'wp-theme-midnight';
}

interface WpGlassPanelProps extends React.HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  subtle?: boolean;
  radius?: 'md' | 'lg' | 'xl';
}

export const WpGlassPanel: React.FC<WpGlassPanelProps> = ({
  elevated = false,
  subtle = false,
  radius = 'lg',
  className = '',
  children,
  ...rest
}) => {
  const radiusClass =
    radius === 'xl' ? 'rounded-[28px]' : radius === 'md' ? 'rounded-2xl' : 'rounded-3xl';
  const surfaceClass = elevated ? 'wp-glass-elevated' : subtle ? 'wp-glass-subtle' : 'wp-glass';
  return (
    <div className={`${surfaceClass} ${radiusClass} ${className}`} {...rest}>
      {children}
    </div>
  );
};

interface WpIconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  danger?: boolean;
  size?: 'sm' | 'md';
}

export const WpIconButton: React.FC<WpIconButtonProps> = ({
  active = false,
  danger = false,
  size = 'md',
  className = '',
  children,
  ...rest
}) => {
  const sizeClass = size === 'sm' ? 'min-w-[36px] min-h-[36px] rounded-xl' : 'min-w-[40px] min-h-[40px] rounded-2xl';
  const stateClass = danger
    ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/30'
    : active
    ? 'bg-white text-black border border-white shadow-sm'
    : 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 hover:text-white border border-white/[0.1]';
  return (
    <button
      type="button"
      className={`${sizeClass} ${stateClass} inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 focus-visible:outline-2 focus-visible:outline-white/70 focus-visible:outline-offset-2 ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};
