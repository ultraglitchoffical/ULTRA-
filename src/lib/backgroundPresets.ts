import type { BackgroundAppearancePreset, CustomBackgroundGradient } from '../types/index';

export interface BackgroundPresetOption {
  id: BackgroundAppearancePreset;
  name: string;
  description: string;
  swatchBackground: string;
  baseHex: string;
  darkBackground: string;
  lightBackground: string;
}

export const DEFAULT_CUSTOM_GRADIENT: CustomBackgroundGradient = {
  fromColor: '#1B1F2A',
  viaColor: '#13161E',
  toColor: '#0B0D12',
  angle: 145
};

export const BACKGROUND_PRESET_OPTIONS: BackgroundPresetOption[] = [
  {
    id: 'charcoal',
    name: 'Dark Grey / Charcoal',
    description: 'Clean neutral studio charcoal (default)',
    swatchBackground: 'linear-gradient(145deg, #252932 0%, #16181E 55%, #0D0E12 100%)',
    baseHex: '#121418',
    darkBackground:
      'radial-gradient(ellipse 105% 80% at 55% 12%, rgba(58, 63, 74, 0.34) 0%, rgba(28, 31, 37, 0.55) 48%, #0E1014 100%)',
    lightBackground:
      'radial-gradient(ellipse 105% 80% at 55% 12%, rgba(226, 232, 240, 0.85) 0%, rgba(241, 245, 249, 0.92) 55%, #F8FAFC 100%)'
  },
  {
    id: 'black',
    name: 'Pure Black',
    description: 'Deep OLED true black canvas',
    swatchBackground: 'linear-gradient(145deg, #0D0D0F 0%, #000000 100%)',
    baseHex: '#000000',
    darkBackground:
      'radial-gradient(ellipse 95% 75% at 50% 15%, rgba(28, 28, 32, 0.24) 0%, #030304 55%, #000000 100%)',
    lightBackground:
      'radial-gradient(ellipse 95% 75% at 50% 15%, rgba(235, 238, 242, 0.9) 0%, #F4F5F7 100%)'
  },
  {
    id: 'deep_green',
    name: 'Deep Green',
    description: 'Dark emerald cinema wash',
    swatchBackground: 'linear-gradient(145deg, #10382C 0%, #071A14 60%, #040B09 100%)',
    baseHex: '#06120E',
    darkBackground:
      'radial-gradient(ellipse 95% 75% at 60% 15%, rgba(16, 82, 62, 0.55) 0%, rgba(9, 44, 34, 0.58) 48%, #050C0A 100%)',
    lightBackground:
      'radial-gradient(ellipse 95% 75% at 60% 15%, rgba(209, 250, 229, 0.45) 0%, #F4FBF8 65%, #F8FAFC 100%)'
  },
  {
    id: 'deep_blue',
    name: 'Deep Blue',
    description: 'Midnight sapphire theater glow',
    swatchBackground: 'linear-gradient(145deg, #132C58 0%, #09152B 60%, #040914 100%)',
    baseHex: '#060E1C',
    darkBackground:
      'radial-gradient(ellipse 95% 75% at 60% 15%, rgba(26, 62, 128, 0.52) 0%, rgba(12, 28, 62, 0.58) 48%, #050A14 100%)',
    lightBackground:
      'radial-gradient(ellipse 95% 75% at 60% 15%, rgba(219, 234, 254, 0.52) 0%, #F4F8FF 65%, #F8FAFC 100%)'
  },
  {
    id: 'burgundy',
    name: 'Burgundy',
    description: 'Velvet crimson screening room',
    swatchBackground: 'linear-gradient(145deg, #4B1325 0%, #240913 60%, #0F0408 100%)',
    baseHex: '#13060A',
    darkBackground:
      'radial-gradient(ellipse 95% 75% at 60% 15%, rgba(112, 24, 52, 0.52) 0%, rgba(56, 12, 28, 0.58) 48%, #0D0407 100%)',
    lightBackground:
      'radial-gradient(ellipse 95% 75% at 60% 15%, rgba(255, 228, 230, 0.48) 0%, #FFF6F7 65%, #F8FAFC 100%)'
  },
  {
    id: 'purple',
    name: 'Purple',
    description: 'Deep ultraviolet ambient studio',
    swatchBackground: 'linear-gradient(145deg, #3A1D66 0%, #1B0D31 60%, #0B0514 100%)',
    baseHex: '#0E0718',
    darkBackground:
      'radial-gradient(ellipse 95% 75% at 60% 15%, rgba(92, 42, 152, 0.50) 0%, rgba(44, 20, 76, 0.58) 48%, #0A0512 100%)',
    lightBackground:
      'radial-gradient(ellipse 95% 75% at 60% 15%, rgba(243, 232, 255, 0.52) 0%, #FAF7FF 65%, #F8FAFC 100%)'
  },
  {
    id: 'neutral_dark',
    name: 'Neutral Dark',
    description: 'Warm matte carbon slate',
    swatchBackground: 'linear-gradient(145deg, #27272A 0%, #18181B 60%, #09090B 100%)',
    baseHex: '#111113',
    darkBackground:
      'radial-gradient(ellipse 95% 75% at 52% 16%, rgba(63, 63, 70, 0.34) 0%, rgba(30, 30, 34, 0.55) 50%, #0C0C0E 100%)',
    lightBackground:
      'radial-gradient(ellipse 95% 75% at 52% 16%, rgba(228, 228, 231, 0.65) 0%, #F4F4F5 65%, #FAFAFA 100%)'
  },
  {
    id: 'custom_gradient',
    name: 'Custom Gradient',
    description: 'Create your own multi-stop background gradient',
    swatchBackground: 'linear-gradient(135deg, #334155 0%, #1E293B 50%, #0F172A 100%)',
    baseHex: '#111318',
    darkBackground: 'linear-gradient(145deg, #1B1F2A 0%, #13161E 50%, #0B0D12 100%)',
    lightBackground: 'linear-gradient(145deg, #E2E8F0 0%, #F1F5F9 50%, #FFFFFF 100%)'
  }
];

function clampHex(value: string | undefined, fallback: string): string {
  const clean = String(value || '').trim();
  return /^#[0-9A-Fa-f]{6}$/.test(clean) ? clean : fallback;
}

export function resolveBackgroundStyle(
  preset: BackgroundAppearancePreset | undefined,
  customGradient: CustomBackgroundGradient | undefined,
  isLight: boolean
): { backgroundColor: string; backgroundImage: string } {
  const safePreset: BackgroundAppearancePreset = preset || 'charcoal';

  if (safePreset === 'custom_gradient') {
    const cfg = customGradient || DEFAULT_CUSTOM_GRADIENT;
    const from = clampHex(cfg.fromColor, DEFAULT_CUSTOM_GRADIENT.fromColor);
    const via = cfg.viaColor ? clampHex(cfg.viaColor, DEFAULT_CUSTOM_GRADIENT.viaColor || from) : '';
    const to = clampHex(cfg.toColor, DEFAULT_CUSTOM_GRADIENT.toColor);
    const angle = Number.isFinite(cfg.angle) ? Math.min(360, Math.max(0, cfg.angle)) : 145;

    const grad = via
      ? `linear-gradient(${angle}deg, ${from} 0%, ${via} 50%, ${to} 100%)`
      : `linear-gradient(${angle}deg, ${from} 0%, ${to} 100%)`;

    return {
      backgroundColor: to,
      backgroundImage: isLight
        ? `linear-gradient(180deg, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.82) 100%), ${grad}`
        : grad
    };
  }

  const found = BACKGROUND_PRESET_OPTIONS.find((p) => p.id === safePreset) || BACKGROUND_PRESET_OPTIONS[0];
  return {
    backgroundColor: isLight ? '#F8FAFC' : found.baseHex,
    backgroundImage: isLight ? found.lightBackground : found.darkBackground
  };
}
