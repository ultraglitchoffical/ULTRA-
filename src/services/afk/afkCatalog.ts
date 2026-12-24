// ULTRA+ AFK Mode — Official Originals, Clock Presets & Community API Client

import type {
  AfkClockFont,
  AfkClockStyle,
  AfkOriginalStyle,
  AfkScreensaverDefinition,
  CommunityModerationStatus,
  CommunityScreensaver,
  CommunityScreensaverReport
} from '../../types/afk';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { auth } from '../../lib/firebase';

export const AFK_CLOCK_FONTS: Array<{
  id: AfkClockFont;
  label: string;
  family: string;
  sample: string;
}> = [
  { id: 'jakarta', label: 'Plus Jakarta Sans', family: "'Plus Jakarta Sans', system-ui, sans-serif", sample: '12:45' },
  { id: 'dm-sans', label: 'DM Sans', family: "'DM Sans', system-ui, sans-serif", sample: '12:45' },
  { id: 'orbitron', label: 'Orbitron (Nebula)', family: "'Orbitron', system-ui, sans-serif", sample: '12:45' },
  { id: 'michroma', label: 'Michroma', family: "'Michroma', system-ui, sans-serif", sample: '12:45' },
  { id: 'syncopate', label: 'Syncopate', family: "'Syncopate', system-ui, sans-serif", sample: '12:45' },
  { id: 'serif', label: 'Editorial Serif', family: "Georgia, 'Times New Roman', serif", sample: '12:45' },
  { id: 'mono', label: 'Tabular Mono', family: "ui-monospace, SFMono-Regular, Menlo, monospace", sample: '12:45' }
];

export const AFK_ORIGINAL_STYLE_LABELS: Record<AfkOriginalStyle, string> = {
  cinematic: 'Cinematic',
  minimalist: 'Minimalist',
  abstract: 'Abstract',
  ambient: 'Ambient',
  nature: 'Nature',
  space: 'Space',
  architecture: 'Architecture',
  atmospheric: 'Atmospheric',
  seasonal: 'Seasonal',
  artistic: 'Artistic'
};

export const MOVIE_TV_CAROUSEL_DEFINITION: AfkScreensaverDefinition = {
  id: 'movie-tv-carousel',
  name: 'Movie & TV Carousel',
  description:
    'Personalized cinematic showcase combining your taste profile, trending titles, classics, and curated discoveries from TMDB.',
  category: 'carousel',
  styleTag: 'carousel',
  tags: ['default', 'personalized', 'tmdb', 'cinema'],
  previewGradient: 'linear-gradient(135deg, #10141E 0%, #1F2638 45%, #090A0E 100%)',
  isDefault: true,
  isFeatured: true
};

export const ULTRA_ORIGINAL_SCREENSAVERS: AfkScreensaverDefinition[] = [
  {
    id: 'orig-velvet-cinema',
    name: 'Theater Curtain Light',
    description: 'Slowly drifting warm tungsten and charcoal gradients inspired by a darkened cinema hall before lights dim.',
    category: 'originals',
    styleTag: 'cinematic',
    tags: ['cinema', 'warm', 'slow', 'calm'],
    previewGradient: 'radial-gradient(circle at 30% 35%, #3d2c22 0%, #161316 55%, #070709 100%)',
    isFeatured: true
  },
  {
    id: 'orig-monolith-minimal',
    name: 'Charcoal Aperture',
    description: 'A quiet, minimalist obsidian canvas with a gentle breathing horizon line and crisp typographic focus.',
    category: 'originals',
    styleTag: 'minimalist',
    tags: ['minimal', 'dark', 'oled', 'focus'],
    previewGradient: 'linear-gradient(180deg, #0b0c0f 0%, #17191f 52%, #07080a 100%)',
    isFeatured: true
  },
  {
    id: 'orig-silk-shadow',
    name: 'Light & Fold',
    description: 'Soft abstract ribbons of muted slate, alabaster, and shadow moving silently across matte black.',
    category: 'originals',
    styleTag: 'abstract',
    tags: ['abstract', 'monochrome', 'soft'],
    previewGradient: 'linear-gradient(125deg, #1c1f26 0%, #3a3e48 35%, #111318 70%, #090a0d 100%)'
  },
  {
    id: 'orig-ultra-signature',
    name: 'ULTRA+ Obsidian Studio',
    description: 'Signature dark glass ambient canvas featuring a subtle drifting Nebula wordmark and soft silver aura.',
    category: 'originals',
    styleTag: 'ambient',
    tags: ['signature', 'ultra+', 'brand', 'ambient'],
    previewGradient: 'radial-gradient(circle at 50% 45%, #232730 0%, #0c0d11 58%, #040406 100%)',
    isFeatured: true
  },
  {
    id: 'orig-coastal-mist',
    name: 'Pacific Dusk',
    description: 'Layered coastal silhouettes drifting under calm twilight haze and distant slate-blue ocean reflection.',
    category: 'originals',
    styleTag: 'nature',
    tags: ['nature', 'ocean', 'twilight', 'landscape'],
    previewGradient: 'linear-gradient(180deg, #1a2433 0%, #2c3a48 45%, #121820 75%, #070a0f 100%)',
    isFeatured: true
  },
  {
    id: 'orig-deep-field',
    name: 'Quiet Observatory',
    description: 'A restrained deep-space starfield with slow parallax constellations and faint nebula dust.',
    category: 'originals',
    styleTag: 'space',
    tags: ['space', 'stars', 'night', 'observatory'],
    previewGradient: 'radial-gradient(circle at 65% 30%, #1d2236 0%, #0b0d17 50%, #040509 100%)'
  },
  {
    id: 'orig-brutalist-sun',
    name: 'Gallery Courtyard',
    description: 'Architectural light planes moving slowly across concrete arches like late afternoon sunlight in a museum.',
    category: 'originals',
    styleTag: 'architecture',
    tags: ['architecture', 'shadow', 'daylight', 'museum'],
    previewGradient: 'linear-gradient(145deg, #2d2926 0%, #1c1b1a 48%, #0f0e0e 100%)'
  },
  {
    id: 'orig-rainy-skyline',
    name: 'Midnight Skyline',
    description: 'Atmospheric layered city horizon with softly glowing window lights and faint evening mist.',
    category: 'originals',
    styleTag: 'atmospheric',
    tags: ['city', 'skyline', 'night', 'atmospheric'],
    previewGradient: 'linear-gradient(180deg, #12161f 0%, #232733 50%, #0d1016 78%, #050608 100%)'
  },
  {
    id: 'orig-autumn-ember',
    name: 'Late Autumn Hearth',
    description: 'Warm seasonal amber, cedar, and deep espresso gradients evoking quiet evenings by lamplight.',
    category: 'originals',
    styleTag: 'seasonal',
    tags: ['seasonal', 'autumn', 'warm', 'cozy'],
    previewGradient: 'radial-gradient(circle at 40% 60%, #422918 0%, #1e1510 55%, #090706 100%)'
  },
  {
    id: 'orig-ink-wash',
    name: 'Sumi Ink & Paper',
    description: 'An artistic study in soft charcoal ink plumes slowly diffusing across warm dark linen texture.',
    category: 'originals',
    styleTag: 'artistic',
    tags: ['artistic', 'ink', 'gallery', 'calm'],
    previewGradient: 'radial-gradient(ellipse at 55% 40%, #2e2e2c 0%, #161616 55%, #090909 100%)'
  }
];

export const CLOCK_SCREENSAVER_PRESETS: AfkScreensaverDefinition[] = [
  {
    id: 'clock-minimal-digital',
    name: 'Minimal Digital',
    description: 'Clean, airy digital time with generous breathing room and quiet date line.',
    category: 'clocks',
    styleTag: 'clock',
    clockStyle: 'minimal-digital',
    tags: ['clock', 'minimal', 'digital'],
    previewGradient: 'linear-gradient(180deg, #0b0c0f 0%, #060709 100%)'
  },
  {
    id: 'clock-large-digital',
    name: 'Large Digital',
    description: 'Bold full-room tabular clock built for living-room TVs and viewing from afar.',
    category: 'clocks',
    styleTag: 'clock',
    clockStyle: 'large-digital',
    tags: ['clock', 'tv', 'large'],
    previewGradient: 'radial-gradient(circle at 50% 50%, #151821 0%, #050608 100%)',
    isFeatured: true
  },
  {
    id: 'clock-elegant-typography',
    name: 'Elegant Typography',
    description: 'High-contrast editorial serif numerals reminiscent of classic film title cards.',
    category: 'clocks',
    styleTag: 'clock',
    clockStyle: 'elegant-typography',
    tags: ['clock', 'editorial', 'serif'],
    previewGradient: 'linear-gradient(135deg, #161412 0%, #090808 100%)'
  },
  {
    id: 'clock-modern-minimal',
    name: 'Modern Minimal',
    description: 'Architectural hairline divider balancing crisp time and subtle weekday notation.',
    category: 'clocks',
    styleTag: 'clock',
    clockStyle: 'modern-minimal',
    tags: ['clock', 'modern', 'clean'],
    previewGradient: 'linear-gradient(180deg, #111216 0%, #07080a 100%)'
  },
  {
    id: 'clock-classic-clock',
    name: 'Classic Analog',
    description: 'Timeless minimalist dial with precision hour, minute, and optional sweep hand.',
    category: 'clocks',
    styleTag: 'clock',
    clockStyle: 'classic-clock',
    tags: ['clock', 'analog', 'classic'],
    previewGradient: 'radial-gradient(circle at 50% 50%, #191a1f 0%, #060709 100%)'
  },
  {
    id: 'clock-flip-clock',
    name: 'Flip Clock',
    description: 'Retro-modern split-flap charcoal tiles with tactile crease shadow.',
    category: 'clocks',
    styleTag: 'clock',
    clockStyle: 'flip-clock',
    tags: ['clock', 'flip', 'retro'],
    previewGradient: 'linear-gradient(180deg, #121316 0%, #08090b 100%)',
    isFeatured: true
  },
  {
    id: 'clock-cinematic-clock',
    name: 'Cinematic Clock',
    description: 'Wide-tracked theatrical display paired with soft horizon illumination.',
    category: 'clocks',
    styleTag: 'clock',
    clockStyle: 'cinematic-clock',
    tags: ['clock', 'cinematic', 'wide'],
    previewGradient: 'radial-gradient(ellipse at 50% 80%, #22252d 0%, #07080b 75%)'
  },
  {
    id: 'clock-ultra-signature',
    name: 'ULTRA+ Signature Clock',
    description: 'Official Nebula wordmark crown above a refined obsidian timepiece.',
    category: 'clocks',
    styleTag: 'clock',
    clockStyle: 'ultra-signature',
    tags: ['clock', 'ultra+', 'signature'],
    previewGradient: 'radial-gradient(circle at 50% 40%, #1e2128 0%, #050507 100%)',
    isFeatured: true
  }
];

export const ALL_BUILT_IN_SCREENSAVERS: AfkScreensaverDefinition[] = [
  MOVIE_TV_CAROUSEL_DEFINITION,
  ...ULTRA_ORIGINAL_SCREENSAVERS,
  ...CLOCK_SCREENSAVER_PRESETS
];

export function getBuiltInScreensaverById(id: string): AfkScreensaverDefinition | undefined {
  return ALL_BUILT_IN_SCREENSAVERS.find((s) => s.id === id);
}

export function getClockFontFamily(font: AfkClockFont): string {
  return AFK_CLOCK_FONTS.find((f) => f.id === font)?.family || AFK_CLOCK_FONTS[0].family;
}

export function isClockScreensaverId(id: string): AfkClockStyle | null {
  const found = CLOCK_SCREENSAVER_PRESETS.find((c) => c.id === id);
  return found?.clockStyle || null;
}

// -------------------------------------------------------------------------
// Community Screensavers API Client (uses existing Supabase/Firebase tokens)
// -------------------------------------------------------------------------

async function getAuthHeaders(): Promise<Record<string, string>> {
  if (isSupabaseConfigured) {
    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (token) return { Authorization: `Bearer ${token}` };
    } catch {
      // fall through
    }
  }
  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) return { Authorization: `Bearer ${token}` };
  } catch {
    // unauthenticated
  }
  return {};
}

async function afkFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch(`/api/afk${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...authHeaders,
      ...(init.headers || {})
    }
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || `Request failed (${res.status})`);
  }
  return json.data as T;
}

export const afkCommunityApi = {
  listApproved: (params?: {
    category?: string;
    tag?: string;
    search?: string;
    sort?: 'popular' | 'recent' | 'rating' | 'featured';
  }) => {
    const qs = new URLSearchParams();
    if (params?.category && params.category !== 'all') qs.set('category', params.category);
    if (params?.tag) qs.set('tag', params.tag);
    if (params?.search) qs.set('search', params.search);
    if (params?.sort) qs.set('sort', params.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return afkFetch<{ items: CommunityScreensaver[]; total: number }>(`/community${suffix}`);
  },

  listMine: () => afkFetch<{ items: CommunityScreensaver[] }>('/community/mine'),

  submit: (payload: {
    title: string;
    description: string;
    category: AfkOriginalStyle;
    tags: string[];
    mediaType: 'image' | 'video';
    mediaUrl: string;
    thumbnailUrl?: string;
    width?: number;
    height?: number;
    sizeBytes?: number;
  }) =>
    afkFetch<{ item: CommunityScreensaver; message: string }>('/community', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  rate: (id: string, rating: number) =>
    afkFetch<{ item: CommunityScreensaver }>(`/community/${encodeURIComponent(id)}/rate`, {
      method: 'POST',
      body: JSON.stringify({ rating })
    }),

  report: (id: string, reason: string, details: string) =>
    afkFetch<{ report: CommunityScreensaverReport }>(`/community/${encodeURIComponent(id)}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason, details })
    }),

  recordUse: (id: string) =>
    afkFetch<{ updated: boolean }>(`/community/${encodeURIComponent(id)}/use`, {
      method: 'POST'
    }).catch(() => ({ updated: false })),

  deleteSubmission: (id: string) =>
    afkFetch<{ deleted: boolean }>(`/community/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  getModerationQueue: () =>
    afkFetch<{
      pending: CommunityScreensaver[];
      flagged: CommunityScreensaver[];
      approved: CommunityScreensaver[];
      openReports: CommunityScreensaverReport[];
    }>('/moderation/queue'),

  moderate: (
    id: string,
    patch: { status?: CommunityModerationStatus; isFeatured?: boolean; notes?: string }
  ) =>
    afkFetch<{ item: CommunityScreensaver }>(`/moderation/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch)
    })
};
