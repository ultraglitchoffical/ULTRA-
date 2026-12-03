import {
  OBSIDIAN_THEME_SURFACES,
  MIDNIGHT_THEME_SURFACES,
  GRAPHITE_THEME_SURFACES,
  CINEMA_THEME_SURFACES,
  PEARL_THEME_SURFACES,
  CARBON_THEME_SURFACES,
  MONOCHROME_THEME_SURFACES
} from './themeTokens';

// ULTRA+ Centralized Theme & Accent System
// Single Source of Truth for Base Appearance, Accent Presets, Surface Tokens, and State Colors

export type BaseThemeMode = 'black' | 'white' | 'system' | 'obsidian' | 'midnight' | 'graphite' | 'cinema' | 'pearl' | 'carbon' | 'monochrome';
export type ResolvedThemeMode = 'black' | 'white' | 'obsidian' | 'midnight' | 'graphite' | 'cinema' | 'pearl' | 'carbon' | 'monochrome';

export interface AccentTokens {
  accent: string;
  accentHover: string;
  accentActive: string;
  accentSoft: string;
  accentSurface: string;
  accentGlow: string;
  accentContrast: string;
  accentBorder: string;
}

export interface AccentPreset extends AccentTokens {
  id: string;
  name: string;
  color: string; // Base Hex
  category?: 'core' | 'vibrant' | 'metallic';
}

export interface SurfaceTokens {
  bgPrimary: string;
  bgSecondary: string;
  surfacePrimary: string;
  surfaceSecondary: string;
  surfaceElevated: string;
  surfaceOverlay: string;
  surfaceModal: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  textDisabled: string;
  textInverse: string;
  borderSubtle: string;
  borderDefault: string;
  borderStrong: string;
}

// ---------------------------------------------------------------------------
// COLOR MATH UTILITIES & CONTRAST VALIDATION
// ---------------------------------------------------------------------------

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  let cleanHex = hex.replace(/^#/, '');
  if (cleanHex.length === 3) {
    cleanHex = cleanHex.split('').map((c) => c + c).join('');
  }
  const bigint = parseInt(cleanHex, 16) || 0;
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255
  };
}

export function getLuminance(r: number, g: number, b: number): number {
  const a = [r, g, b].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
}

export function adjustBrightness(hex: string, percent: number): string {
  const { r, g, b } = hexToRgb(hex);
  const adjust = (val: number) => {
    const res = Math.round(val * (1 + percent / 100));
    return Math.max(0, Math.min(255, res));
  };
  const toHex = (c: number) => c.toString(16).padStart(2, '0');
  return `#${toHex(adjust(r))}${toHex(adjust(g))}${toHex(adjust(b))}`;
}

export function computeAccentTokens(hexColor: string): AccentTokens {
  const cleanHex = hexColor && /^#[0-9A-F]{6}$/i.test(hexColor) ? hexColor : '#FFFFFF';
  const { r, g, b } = hexToRgb(cleanHex);
  const luminance = getLuminance(r, g, b);

  const accentHover = adjustBrightness(cleanHex, luminance > 0.5 ? -12 : 14);
  const accentActive = adjustBrightness(cleanHex, luminance > 0.5 ? -24 : 24);
  const accentSoft = `rgba(${r}, ${g}, ${b}, 0.15)`;
  const accentSurface = `rgba(${r}, ${g}, ${b}, 0.08)`;
  const accentGlow = `rgba(${r}, ${g}, ${b}, 0.35)`;
  const accentContrast = luminance > 0.45 ? '#000000' : '#FFFFFF';
  const accentBorder = `rgba(${r}, ${g}, ${b}, 0.32)`;

  return {
    accent: cleanHex,
    accentHover,
    accentActive,
    accentSoft,
    accentSurface,
    accentGlow,
    accentContrast,
    accentBorder
  };
}

// ---------------------------------------------------------------------------
// APPROVED ACCENT REGISTRY (19 PRESETS + CUSTOM)
// ---------------------------------------------------------------------------

export const APPROVED_ACCENT_PRESETS: AccentPreset[] = [
  { id: 'white', name: 'White', color: '#FFFFFF', category: 'vibrant', ...computeAccentTokens('#FFFFFF') },
  { id: 'silver', name: 'Silver', color: '#C0C0C0', category: 'vibrant', ...computeAccentTokens('#C0C0C0') },
  { id: 'platinum', name: 'Platinum', color: '#E5E4E2', category: 'vibrant', ...computeAccentTokens('#E5E4E2') },
  { id: 'ice', name: 'Ice', color: '#A5F2F3', category: 'vibrant', ...computeAccentTokens('#A5F2F3') },
  { id: 'cyan', name: 'Cyan', color: '#06B6D4', category: 'vibrant', ...computeAccentTokens('#06B6D4') },
  { id: 'aqua', name: 'Aqua', color: '#00FFFF', category: 'vibrant', ...computeAccentTokens('#00FFFF') },
  { id: 'electricblue', name: 'Electric Blue', color: '#7DF9FF', category: 'vibrant', ...computeAccentTokens('#7DF9FF') },
  { id: 'azure', name: 'Azure', color: '#007FFF', category: 'vibrant', ...computeAccentTokens('#007FFF') },
  { id: 'royalblue', name: 'Royal Blue', color: '#4169E1', category: 'vibrant', ...computeAccentTokens('#4169E1') },
  { id: 'violet', name: 'Violet', color: '#8B5CF6', category: 'vibrant', ...computeAccentTokens('#8B5CF6') },
  { id: 'deeppurple', name: 'Deep Purple', color: '#673AB7', category: 'vibrant', ...computeAccentTokens('#673AB7') },
  { id: 'lavender', name: 'Lavender', color: '#E6E6FA', category: 'vibrant', ...computeAccentTokens('#E6E6FA') },
  { id: 'magenta', name: 'Magenta', color: '#FF00FF', category: 'vibrant', ...computeAccentTokens('#FF00FF') },
  { id: 'pink', name: 'Pink', color: '#EC4899', category: 'vibrant', ...computeAccentTokens('#EC4899') },
  { id: 'crimson', name: 'Crimson', color: '#DC143C', category: 'vibrant', ...computeAccentTokens('#DC143C') },
  { id: 'ruby', name: 'Ruby', color: '#E0115F', category: 'vibrant', ...computeAccentTokens('#E0115F') },
  { id: 'red', name: 'Red', color: '#EF4444', category: 'vibrant', ...computeAccentTokens('#EF4444') },
  { id: 'orange', name: 'Orange', color: '#F97316', category: 'vibrant', ...computeAccentTokens('#F97316') },
  { id: 'amber', name: 'Amber', color: '#F59E0B', category: 'vibrant', ...computeAccentTokens('#F59E0B') },
  { id: 'gold', name: 'Gold', color: '#FFD700', category: 'vibrant', ...computeAccentTokens('#FFD700') },
  { id: 'yellow', name: 'Yellow', color: '#EAB308', category: 'vibrant', ...computeAccentTokens('#EAB308') },
  { id: 'lime', name: 'Lime', color: '#84CC16', category: 'vibrant', ...computeAccentTokens('#84CC16') },
  { id: 'green', name: 'Green', color: '#22C55E', category: 'vibrant', ...computeAccentTokens('#22C55E') },
  { id: 'emerald', name: 'Emerald', color: '#10B981', category: 'vibrant', ...computeAccentTokens('#10B981') },
  { id: 'teal', name: 'Teal', color: '#14B8A6', category: 'vibrant', ...computeAccentTokens('#14B8A6') },
];


export const APPROVED_ACCENT_GRADIENTS: { id: string; name: string; from: string; to: string; category?: string }[] = [
  { id: 'electric-violet', name: 'Electric Blue → Violet', from: '#7DF9FF', to: '#8B5CF6', category: 'vibrant' },
  { id: 'crimson-orange', name: 'Crimson → Orange', from: '#DC143C', to: '#F97316', category: 'vibrant' },
  { id: 'cyan-blue', name: 'Cyan → Azure Blue', from: '#06B6D4', to: '#007FFF', category: 'vibrant' },
  { id: 'gold-amber', name: 'Gold → Amber', from: '#FFD700', to: '#F59E0B', category: 'vibrant' },
  { id: 'emerald-teal', name: 'Emerald → Teal', from: '#10B981', to: '#14B8A6', category: 'vibrant' },
  { id: 'silver-white', name: 'Obsidian → Silver', from: '#64748B', to: '#FFFFFF', category: 'subtle' },
  { id: 'black-crimson', name: 'Charcoal → Crimson', from: '#334155', to: '#EF4444', category: 'subtle' },
  { id: 'magenta-pink', name: 'Magenta → Rose Pink', from: '#FF00FF', to: '#EC4899', category: 'vibrant' },
];

export const DEFAULT_BASE_THEME: BaseThemeMode = 'black';
export const DEFAULT_ACCENT_PRESET_ID = 'white';

export function getAccentGradientTokens(gradientId?: string) {
  const match = APPROVED_ACCENT_GRADIENTS.find(g => g.id === gradientId) || APPROVED_ACCENT_GRADIENTS[0];
  return {
    from: match.from,
    to: match.to,
    css: `linear-gradient(135deg, ${match.from}, ${match.to})`
  };
}

export function getAccentTokens(presetId: string, customHex?: string): AccentTokens {
  if (presetId === 'custom' && customHex) {
    return computeAccentTokens(customHex);
  }
  const match = APPROVED_ACCENT_PRESETS.find((p) => p.id === presetId);
  if (match) {
    return match;
  }
  return computeAccentTokens('#FFFFFF');
}

// ---------------------------------------------------------------------------
// SURFACE TOKENS (BLACK vs WHITE)
// ---------------------------------------------------------------------------

export const BLACK_THEME_SURFACES: SurfaceTokens = {
  bgPrimary: '#000000',
  bgSecondary: '#08080A',
  surfacePrimary: '#0E0F12',
  surfaceSecondary: '#16181D',
  surfaceElevated: '#1F222A',
  surfaceOverlay: 'rgba(0, 0, 0, 0.78)',
  surfaceModal: '#121318',
  textPrimary: '#FFFFFF',
  textSecondary: '#94A3B8',
  textTertiary: '#64748B',
  textDisabled: '#334155',
  textInverse: '#000000',
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderDefault: 'rgba(255, 255, 255, 0.14)',
  borderStrong: 'rgba(255, 255, 255, 0.25)'
};

export const WHITE_THEME_SURFACES: SurfaceTokens = {
  bgPrimary: '#FFFFFF',
  bgSecondary: '#F7F8FA',
  surfacePrimary: '#FFFFFF',
  surfaceSecondary: '#F1F3F6',
  surfaceElevated: '#E5E8EE',
  surfaceOverlay: 'rgba(255, 255, 255, 0.92)',
  surfaceModal: '#FFFFFF',
  textPrimary: '#000000',
  textSecondary: '#000000',
  textTertiary: '#171717',
  textDisabled: '#525252',
  textInverse: '#FFFFFF',
  borderSubtle: 'rgba(0, 0, 0, 0.08)',
  borderDefault: 'rgba(0, 0, 0, 0.14)',
  borderStrong: 'rgba(0, 0, 0, 0.28)'
};

// Immutable State Colors
export const STATE_COLORS = {
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#3B82F6'
};

// ---------------------------------------------------------------------------
// CENTRALIZED CSS STYLESHEET GENERATOR
// ---------------------------------------------------------------------------

export function generateThemeStylesheet(
  resolvedMode: ResolvedThemeMode,
  accentTokens: AccentTokens,
  heroAmbient?: string | null,
  gradientConfig?: { enabled: boolean; gradientPreset?: string }
): string {
  let surfaces = BLACK_THEME_SURFACES;
  if (resolvedMode === 'white') surfaces = WHITE_THEME_SURFACES;
  else if (resolvedMode === 'obsidian') surfaces = OBSIDIAN_THEME_SURFACES;
  else if (resolvedMode === 'midnight') surfaces = MIDNIGHT_THEME_SURFACES;
  else if (resolvedMode === 'graphite') surfaces = GRAPHITE_THEME_SURFACES;
  else if (resolvedMode === 'cinema') surfaces = CINEMA_THEME_SURFACES;
  else if (resolvedMode === 'pearl') surfaces = PEARL_THEME_SURFACES;
  else if (resolvedMode === 'carbon') surfaces = CARBON_THEME_SURFACES;
  else if (resolvedMode === 'monochrome') surfaces = MONOCHROME_THEME_SURFACES;

  // In ULTRA+ White or Pearl mode, resolve high-luminance accents cleanly to crisp #000000 black ink
  let effectiveAccentTokens = accentTokens;
  if (resolvedMode === 'white' || resolvedMode === 'pearl') {
    const { r, g, b } = hexToRgb(accentTokens.accent);
    const lum = getLuminance(r, g, b);
    if (lum > 0.72) {
      effectiveAccentTokens = computeAccentTokens('#000000');
    }
  }

  const gradientTokens = gradientConfig?.enabled ? getAccentGradientTokens(gradientConfig.gradientPreset) : null;
  const accentGradientCss = gradientTokens ? gradientTokens.css : `linear-gradient(135deg, ${effectiveAccentTokens.accent}, ${effectiveAccentTokens.accentHover})`;

  const resolvedHeroGlow = heroAmbient
    ? (heroAmbient.startsWith('rgba') ? heroAmbient : (() => {
        const rgb = hexToRgb(heroAmbient);
        return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.25)`;
      })())
    : effectiveAccentTokens.accentGlow;

  return `
    :root {
      /* Base Theme Surface Tokens */
      --ultra-bg-primary: ${surfaces.bgPrimary};
      --ultra-bg-secondary: ${surfaces.bgSecondary};
      --ultra-surface-primary: ${surfaces.surfacePrimary};
      --ultra-surface-secondary: ${surfaces.surfaceSecondary};
      --ultra-surface-elevated: ${surfaces.surfaceElevated};
      --ultra-surface-overlay: ${surfaces.surfaceOverlay};
      --ultra-surface-modal: ${surfaces.surfaceModal};

      /* Text Tokens */
      --ultra-text-primary: ${surfaces.textPrimary};
      --ultra-text-secondary: ${surfaces.textSecondary};
      --ultra-text-tertiary: ${surfaces.textTertiary};
      --ultra-text-disabled: ${surfaces.textDisabled};
      --ultra-text-inverse: ${surfaces.textInverse};

      /* Border Tokens */
      --ultra-border-subtle: ${surfaces.borderSubtle};
      --ultra-border-default: ${surfaces.borderDefault};
      --ultra-border-strong: ${surfaces.borderStrong};
      --ultra-border-accent: ${effectiveAccentTokens.accent};
      --ultra-border-focus: ${effectiveAccentTokens.accent};

      /* Accent Tokens */
      --ultra-accent: ${effectiveAccentTokens.accent};
      --ultra-accent-hover: ${effectiveAccentTokens.accentHover};
      --ultra-accent-active: ${effectiveAccentTokens.accentActive};
      --ultra-accent-soft: ${effectiveAccentTokens.accentSoft};
      --ultra-accent-surface: ${effectiveAccentTokens.accentSurface};
      --ultra-accent-glow: ${effectiveAccentTokens.accentGlow};
      --ultra-accent-contrast: ${effectiveAccentTokens.accentContrast};
      --ultra-accent-border: ${effectiveAccentTokens.accentBorder};
      --ultra-accent-gradient: ${accentGradientCss};

      /* State Colors (Immutable) */
      --ultra-success: ${STATE_COLORS.success};
      --ultra-warning: ${STATE_COLORS.warning};
      --ultra-error: ${STATE_COLORS.error};
      --ultra-info: ${STATE_COLORS.info};

      /* Glow & Ambient */
      --ultra-glow-subtle: 0 0 8px ${effectiveAccentTokens.accentGlow};
      --ultra-glow-default: 0 0 16px ${effectiveAccentTokens.accentGlow};
      --ultra-glow-strong: 0 0 28px ${effectiveAccentTokens.accentGlow};
      --hero-ambient: ${resolvedHeroGlow};

      /* Backwards-Compatible Legacy Mappings */
      --theme-bg: ${surfaces.bgPrimary};
      --theme-card: ${surfaces.surfacePrimary};
      --theme-text: ${surfaces.textPrimary};
      --theme-text-secondary: ${surfaces.textSecondary};
      --theme-border: ${surfaces.borderSubtle};
      --theme-border-hover: ${surfaces.borderDefault};

      --accent: ${effectiveAccentTokens.accent};
      --accent-hover: ${effectiveAccentTokens.accentHover};
      --accent-active: ${effectiveAccentTokens.accentActive};
      --accent-glow: ${effectiveAccentTokens.accentGlow};
      --accent-bg: ${effectiveAccentTokens.accentSurface};
      --accent-contrast: ${effectiveAccentTokens.accentContrast};
      --accent-text: ${effectiveAccentTokens.accent};
      --accent-gradient: ${accentGradientCss};
    }

    /* Primary Body Base */
    body {
      background-color: var(--ultra-bg-primary) !important;
      color: var(--ultra-text-primary) !important;
    }

    /* Scrollbars */
    .custom-scrollbar::-webkit-scrollbar-track {
      background: var(--ultra-bg-primary) !important;
    }
    .custom-scrollbar::-webkit-scrollbar-thumb {
      background: var(--ultra-border-default) !important;
    }
    .custom-scrollbar::-webkit-scrollbar-thumb:hover {
      background: var(--ultra-accent) !important;
    }

    /* Glossy Utilities */
    .glossy-panel {
      background: var(--ultra-surface-primary) !important;
      border: 1px solid var(--ultra-border-subtle) !important;
      color: var(--ultra-text-primary) !important;
    }

    .glossy-card {
      background: var(--ultra-surface-primary) !important;
      border: 1px solid var(--ultra-border-subtle) !important;
      color: var(--ultra-text-primary) !important;
    }
    .glossy-card:hover {
      border-color: var(--ultra-accent) !important;
      box-shadow: 0 12px 28px -6px rgba(0, 0, 0, 0.2), 0 0 16px var(--ultra-accent-glow) !important;
    }

    .ultra-plus-glow {
      text-shadow: 0 0 12px var(--ultra-accent-glow), 0 0 28px var(--ultra-accent-glow) !important;
    }
    .glow-pill {
      box-shadow: 0 0 12px -2px var(--ultra-accent-glow) !important;
    }

    /* ULTRA+ Light Mode (White & Pearl) Architectural Polish & Black Typography */
    html.light,
    html[data-theme="white"],
    html[data-theme="pearl"] {
      color-scheme: light;
    }

    html.light body,
    html[data-theme="white"] body,
    html[data-theme="pearl"] body {
      background-color: var(--ultra-bg-primary) !important;
      color: #000000 !important;
    }

    /* Elevated Crisp Surfaces in Light Mode */
    html.light .glossy-panel {
      background: rgba(255, 255, 255, 0.94) !important;
      backdrop-filter: blur(20px) !important;
      -webkit-backdrop-filter: blur(20px) !important;
      border-color: rgba(0, 0, 0, 0.08) !important;
      color: #000000 !important;
      box-shadow: 0 4px 24px -4px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.04) !important;
    }

    html.light .glossy-card {
      background: #FFFFFF !important;
      border-color: rgba(0, 0, 0, 0.09) !important;
      color: #000000 !important;
      box-shadow: 0 2px 12px rgba(0, 0, 0, 0.05) !important;
    }

    html.light .glossy-card:hover {
      border-color: rgba(0, 0, 0, 0.25) !important;
      box-shadow: 0 14px 32px -6px rgba(0, 0, 0, 0.12), 0 0 18px var(--ultra-accent-glow) !important;
    }

    html.light .glossy-button-primary {
      background: linear-gradient(135deg, #18181B 0%, #000000 100%) !important;
      color: #FFFFFF !important;
      border-color: rgba(0, 0, 0, 0.25) !important;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18) !important;
    }

    html.light .glossy-button-secondary {
      background: rgba(255, 255, 255, 0.92) !important;
      color: #000000 !important;
      border-color: rgba(0, 0, 0, 0.12) !important;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08) !important;
    }

    html.light .glossy-button-secondary:hover {
      background: #FFFFFF !important;
      border-color: rgba(0, 0, 0, 0.25) !important;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12) !important;
    }

    /* Architectural Light Surface Remapping for Dark-First Containers */
    html.light :is(.bg-slate-950, .bg-slate-900, .bg-neutral-950, .bg-neutral-900, .bg-zinc-950, .bg-zinc-900):not([data-keep-dark="true"]) {
      background-color: #FFFFFF !important;
      border-color: rgba(0, 0, 0, 0.09) !important;
    }

    html.light :is(.bg-slate-800, .bg-neutral-800):not([data-keep-dark="true"]) {
      background-color: #F3F4F6 !important;
      border-color: rgba(0, 0, 0, 0.10) !important;
    }

    html.light [class*="bg-[#060709]"]:not([data-keep-dark="true"]),
    html.light [class*="bg-[#07090F]"]:not([data-keep-dark="true"]),
    html.light [class*="bg-[#0A0D14]"]:not([data-keep-dark="true"]),
    html.light [class*="bg-[#0B0D13]"]:not([data-keep-dark="true"]),
    html.light [class*="bg-[#0B0F17]"]:not([data-keep-dark="true"]),
    html.light [class*="bg-[#0D1117]"]:not([data-keep-dark="true"]) {
      background-color: rgba(255, 255, 255, 0.96) !important;
      border-color: rgba(0, 0, 0, 0.09) !important;
    }

    html.light :is(.border-slate-800, .border-slate-700, .border-white\\/5, .border-white\\/10, .border-white\\/15, .border-white\\/20):not([data-keep-dark="true"]) {
      border-color: rgba(0, 0, 0, 0.1) !important;
    }

    /* Crisp #000000 Black Ink Enforcement Across All Light Surfaces */
    html.light :is(
      .text-white,
      .text-slate-100,
      .text-slate-200,
      .text-slate-300,
      .text-slate-400,
      .text-slate-500,
      .text-neutral-100,
      .text-neutral-200,
      .text-neutral-300,
      .text-neutral-400,
      .text-gray-200,
      .text-gray-300,
      .text-gray-400,
      .text-zinc-300,
      .text-zinc-400,
      .text-emerald-300,
      .text-amber-300,
      .text-rose-300,
      .text-indigo-300,
      .text-purple-300,
      .text-cyan-300
    ):not([data-keep-white="true"]):not([data-keep-white="true"] *) {
      color: #000000 !important;
    }

    html.light [data-keep-white="true"],
    html.light [data-keep-white="true"] * {
      color: #FFFFFF !important;
    }

    /* Forms, Inputs & Selects in Light Mode */
    html.light input:not([type="checkbox"]):not([type="radio"]):not([type="color"]),
    html.light select,
    html.light textarea {
      background-color: #F7F8FA !important;
      color: #000000 !important;
      border-color: rgba(0, 0, 0, 0.14) !important;
    }

    html.light input::placeholder,
    html.light textarea::placeholder {
      color: #52525B !important;
    }

    html.light select option {
      background-color: #FFFFFF !important;
      color: #000000 !important;
    }

    /* Modal Backdrop Blur in Light Mode */
    html.light :is(.bg-black\\/80, .bg-black\\/85, .bg-black\\/90, .bg-black\\/75, .bg-black\\/70):not([data-keep-dark="true"]) {
      background-color: rgba(15, 23, 42, 0.35) !important;
    }

    /* Hero & Card Contrast Vignettes in Light Mode */
    html.light .hero-gradient-bottom {
      background: linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.45) 40%, rgba(255,255,255,0.92) 80%, var(--ultra-bg-primary) 100%) !important;
    }

    html.light .hero-gradient-left {
      background: linear-gradient(90deg, var(--ultra-bg-primary) 0%, rgba(255,255,255,0.94) 32%, rgba(255,255,255,0.62) 65%, rgba(255,255,255,0) 100%) !important;
    }

    html.light .card-gradient-overlay {
      background: linear-gradient(0deg, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.78) 45%, rgba(255,255,255,0) 100%) !important;
    }
  `;
}
