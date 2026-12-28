// ULTRA+ Watch Party Avatar & Call Tile Palette Helper
// Supports HTTPS URLs, safe client-compressed raster Data URIs, 18 preset themes, and crisp initials fallback

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Film,
  Headphones,
  Flame,
  Compass,
  Crown,
  Moon,
  Sun,
  Zap,
  Heart,
  Star,
  Popcorn,
  Gamepad2,
  Clapperboard,
  Waves,
  Trees,
  Trophy,
  Orbit
} from 'lucide-react';

export interface GuestAvatarPreset {
  id: string;
  label: string;
  gradientClass: string;
  ringClass: string;
  iconKey:
    | 'sparkles'
    | 'film'
    | 'headphones'
    | 'flame'
    | 'compass'
    | 'crown'
    | 'moon'
    | 'sun'
    | 'zap'
    | 'heart'
    | 'star'
    | 'popcorn'
    | 'gamepad'
    | 'clapperboard'
    | 'waves'
    | 'trees'
    | 'trophy'
    | 'orbit';
}

export const GUEST_AVATAR_PRESETS: GuestAvatarPreset[] = [
  {
    id: 'preset:cobalt',
    label: 'Cobalt Pulse',
    gradientClass: 'from-indigo-500 via-blue-600 to-sky-500',
    ringClass: 'ring-indigo-400/50',
    iconKey: 'sparkles'
  },
  {
    id: 'preset:emerald',
    label: 'Emerald Reel',
    gradientClass: 'from-emerald-500 via-teal-600 to-cyan-500',
    ringClass: 'ring-emerald-400/50',
    iconKey: 'film'
  },
  {
    id: 'preset:magenta',
    label: 'Magenta Stage',
    gradientClass: 'from-fuchsia-500 via-pink-600 to-rose-500',
    ringClass: 'ring-fuchsia-400/50',
    iconKey: 'headphones'
  },
  {
    id: 'preset:amber',
    label: 'Amber Premiere',
    gradientClass: 'from-amber-400 via-orange-500 to-red-500',
    ringClass: 'ring-amber-400/50',
    iconKey: 'flame'
  },
  {
    id: 'preset:violet',
    label: 'Violet Orbit',
    gradientClass: 'from-violet-500 via-purple-600 to-indigo-600',
    ringClass: 'ring-violet-400/50',
    iconKey: 'compass'
  },
  {
    id: 'preset:crimson',
    label: 'Crimson VIP',
    gradientClass: 'from-rose-500 via-red-600 to-orange-600',
    ringClass: 'ring-rose-400/50',
    iconKey: 'crown'
  },
  {
    id: 'preset:midnight',
    label: 'Midnight Owl',
    gradientClass: 'from-slate-700 via-indigo-900 to-blue-800',
    ringClass: 'ring-indigo-300/40',
    iconKey: 'moon'
  },
  {
    id: 'preset:sunset',
    label: 'Sunset Drive',
    gradientClass: 'from-orange-400 via-rose-500 to-fuchsia-600',
    ringClass: 'ring-orange-300/50',
    iconKey: 'sun'
  },
  {
    id: 'preset:neon-cyan',
    label: 'Cyber Cyan',
    gradientClass: 'from-cyan-400 via-sky-500 to-indigo-600',
    ringClass: 'ring-cyan-300/50',
    iconKey: 'zap'
  },
  {
    id: 'preset:sakura',
    label: 'Sakura Bloom',
    gradientClass: 'from-pink-400 via-rose-400 to-red-400',
    ringClass: 'ring-pink-300/50',
    iconKey: 'heart'
  },
  {
    id: 'preset:aurora',
    label: 'Aurora Sky',
    gradientClass: 'from-emerald-400 via-cyan-500 to-violet-500',
    ringClass: 'ring-emerald-300/50',
    iconKey: 'star'
  },
  {
    id: 'preset:popcorn',
    label: 'Popcorn Club',
    gradientClass: 'from-yellow-400 via-amber-500 to-orange-500',
    ringClass: 'ring-yellow-300/50',
    iconKey: 'popcorn'
  },
  {
    id: 'preset:retro',
    label: 'Retro Arcade',
    gradientClass: 'from-purple-500 via-fuchsia-600 to-cyan-500',
    ringClass: 'ring-purple-300/50',
    iconKey: 'gamepad'
  },
  {
    id: 'preset:noir',
    label: 'Classic Noir',
    gradientClass: 'from-zinc-500 via-neutral-700 to-zinc-900',
    ringClass: 'ring-zinc-300/40',
    iconKey: 'clapperboard'
  },
  {
    id: 'preset:ocean',
    label: 'Deep Ocean',
    gradientClass: 'from-sky-500 via-blue-700 to-teal-700',
    ringClass: 'ring-sky-300/50',
    iconKey: 'waves'
  },
  {
    id: 'preset:forest',
    label: 'Pine Cabin',
    gradientClass: 'from-lime-500 via-emerald-600 to-green-800',
    ringClass: 'ring-lime-300/50',
    iconKey: 'trees'
  },
  {
    id: 'preset:gold',
    label: "Director's Gold",
    gradientClass: 'from-amber-300 via-yellow-500 to-amber-700',
    ringClass: 'ring-amber-200/60',
    iconKey: 'trophy'
  },
  {
    id: 'preset:cosmic',
    label: 'Cosmic Drift',
    gradientClass: 'from-indigo-500 via-violet-700 to-fuchsia-700',
    ringClass: 'ring-violet-300/50',
    iconKey: 'orbit'
  }
];

// Discord-inspired saturated call tile palette matching the reference design
export interface CallTileTone {
  bg: string;
  badgeBg: string;
}

const CALL_TILE_TONES: CallTileTone[] = [
  { bg: 'bg-[#1D743C]', badgeBg: 'bg-[#35A85C]' }, // Emerald green
  { bg: 'bg-[#941B5B]', badgeBg: 'bg-[#D8348A]' }, // Magenta / Pink
  { bg: 'bg-[#3B42B0]', badgeBg: 'bg-[#5865F2]' }, // Discord blurple / indigo
  { bg: 'bg-[#995C02]', badgeBg: 'bg-[#E6930E]' }, // Warm amber
  { bg: 'bg-[#992424]', badgeBg: 'bg-[#DE3C3C]' }, // Crimson red
  { bg: 'bg-[#464E59]', badgeBg: 'bg-[#6E7887]' } // Slate steel
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getParticipantTileTone(seed: string, index = 0): CallTileTone {
  if (!seed) return CALL_TILE_TONES[index % CALL_TILE_TONES.length];
  return CALL_TILE_TONES[hashSeed(seed) % CALL_TILE_TONES.length];
}

function renderPresetIcon(iconKey: GuestAvatarPreset['iconKey'], iconSizeClass: string) {
  switch (iconKey) {
    case 'film':
      return <Film className={iconSizeClass} />;
    case 'headphones':
      return <Headphones className={iconSizeClass} />;
    case 'flame':
      return <Flame className={iconSizeClass} />;
    case 'compass':
      return <Compass className={iconSizeClass} />;
    case 'crown':
      return <Crown className={iconSizeClass} />;
    case 'moon':
      return <Moon className={iconSizeClass} />;
    case 'sun':
      return <Sun className={iconSizeClass} />;
    case 'zap':
      return <Zap className={iconSizeClass} />;
    case 'heart':
      return <Heart className={iconSizeClass} />;
    case 'star':
      return <Star className={iconSizeClass} />;
    case 'popcorn':
      return <Popcorn className={iconSizeClass} />;
    case 'gamepad':
      return <Gamepad2 className={iconSizeClass} />;
    case 'clapperboard':
      return <Clapperboard className={iconSizeClass} />;
    case 'waves':
      return <Waves className={iconSizeClass} />;
    case 'trees':
      return <Trees className={iconSizeClass} />;
    case 'trophy':
      return <Trophy className={iconSizeClass} />;
    case 'orbit':
      return <Orbit className={iconSizeClass} />;
    default:
      return <Sparkles className={iconSizeClass} />;
  }
}

export interface WatchPartyAvatarProps {
  name: string;
  avatar?: string | null;
  seed?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<WatchPartyAvatarProps['size']>, { box: string; text: string; icon: string }> = {
  xs: { box: 'w-5 h-5', text: 'text-[10px]', icon: 'w-3 h-3' },
  sm: { box: 'w-7 h-7', text: 'text-[11px]', icon: 'w-3.5 h-3.5' },
  md: { box: 'w-9 h-9', text: 'text-xs', icon: 'w-4 h-4' },
  lg: { box: 'w-14 h-14', text: 'text-lg', icon: 'w-6 h-6' },
  xl: { box: 'w-20 h-20', text: 'text-2xl', icon: 'w-8 h-8' }
};

export const WatchPartyAvatar: React.FC<WatchPartyAvatarProps> = ({
  name,
  avatar,
  seed,
  size = 'md',
  className = ''
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const cleanAvatar = typeof avatar === 'string' ? avatar.trim() : '';
  const dims = SIZE_CLASSES[size];

  useEffect(() => {
    setImageFailed(false);
  }, [cleanAvatar]);

  const preset = cleanAvatar.startsWith('preset:')
    ? GUEST_AVATAR_PRESETS.find((p) => p.id === cleanAvatar)
    : undefined;

  if (preset) {
    return (
      <span
        className={`${dims.box} rounded-full bg-gradient-to-br ${preset.gradientClass} text-white inline-flex items-center justify-center shrink-0 select-none shadow-inner ring-1 ring-white/25 ${className}`}
        aria-hidden="true"
      >
        {renderPresetIcon(preset.iconKey, dims.icon)}
      </span>
    );
  }

  const isRenderableUrl =
    !imageFailed &&
    Boolean(cleanAvatar) &&
    (cleanAvatar.startsWith('https://') ||
      cleanAvatar.startsWith('http://localhost') ||
      cleanAvatar.startsWith('http://127.0.0.1') ||
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(cleanAvatar));

  if (isRenderableUrl) {
    return (
      <img
        src={cleanAvatar}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImageFailed(true)}
        className={`${dims.box} rounded-full object-cover shrink-0 bg-slate-800 ring-1 ring-white/20 ${className}`}
      />
    );
  }

  const tone = getParticipantTileTone(seed || name || 'viewer');
  const initial = (name || 'U').trim().charAt(0).toUpperCase() || 'U';

  return (
    <span
      className={`${dims.box} rounded-full ${tone.badgeBg} text-white font-bold ${dims.text} inline-flex items-center justify-center shrink-0 select-none shadow-md ring-1 ring-white/25 ${className}`}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
};
