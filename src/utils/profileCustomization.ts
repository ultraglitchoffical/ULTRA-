// ULTRA+ Profile Identity & Customization Utilities

export type AvatarCategory =
  | 'Cinematic'
  | 'Gradients'
  | 'Geometric'
  | 'Animals'
  | 'Space'
  | 'Illustrated'
  | 'Portraits'
  | 'Minimal'
  | 'Dark & Neon'
  | 'Sci-Fi'
  | 'Abstract'
  | 'Dark'
  | 'Neon'
  | 'Retro'
  | 'Animated';

export interface AvatarSvgShape {
  type: 'circle' | 'rect' | 'path' | 'polygon' | 'line';
  props: Record<string, string | number>;
}

export interface PresetAvatar {
  id: string;
  name: string;
  category: AvatarCategory;
  gradient: string;
  svgIcon: string; // Legacy path fallback
  backdropStyle?: string; // Optional rich CSS background
  shapes?: AvatarSvgShape[]; // Layered vector artwork
  strokeMode?: boolean;
}

export const BROWSABLE_AVATAR_CATEGORIES: Array<{ id: 'all' | AvatarCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'Cinematic', label: 'Cinematic' },
  { id: 'Gradients', label: 'Gradients' },
  { id: 'Geometric', label: 'Geometric' },
  { id: 'Animals', label: 'Animals' },
  { id: 'Space', label: 'Space' },
  { id: 'Illustrated', label: 'Illustrated' },
  { id: 'Portraits', label: 'Portraits' },
  { id: 'Minimal', label: 'Minimal' },
  { id: 'Dark & Neon', label: 'Dark & Neon' }
];

export const PRESET_AVATARS: PresetAvatar[] = [
  // =========================================================================
  // 1. CINEMATIC ABSTRACT
  // =========================================================================
  {
    id: 'cinematic_lens',
    name: 'Anamorphic Lens',
    category: 'Cinematic',
    gradient: 'from-amber-500 via-orange-600 to-red-800',
    svgIcon: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12, r: 9, fill: 'none', stroke: 'rgba(255,255,255,0.28)', strokeWidth: 1.2 } },
      { type: 'circle', props: { cx: 12, cy: 12, r: 5.5, fill: 'rgba(255,255,255,0.18)' } },
      { type: 'circle', props: { cx: 12, cy: 12, r: 2.5, fill: '#FFFFFF' } },
      { type: 'rect', props: { x: 2, y: 11.4, width: 20, height: 1.2, rx: 0.6, fill: 'rgba(255,255,255,0.7)' } }
    ]
  },
  {
    id: 'cinematic_clapper',
    name: 'Director Frame',
    category: 'Cinematic',
    gradient: 'from-zinc-800 via-neutral-900 to-black',
    svgIcon: 'M7 4v16M17 4v16M3 8h18M3 16h18',
    shapes: [
      { type: 'rect', props: { x: 4.5, y: 6.5, width: 15, height: 11, rx: 2, fill: 'none', stroke: '#FFFFFF', strokeWidth: 1.6 } },
      { type: 'line', props: { x1: 4.5, y1: 10, x2: 19.5, y2: 10, stroke: 'rgba(255,255,255,0.6)', strokeWidth: 1.4 } },
      { type: 'polygon', props: { points: '10.5,12 10.5,15.5 14,13.75', fill: '#FFFFFF' } }
    ]
  },
  {
    id: 'cinematic_spotlight',
    name: 'Golden Stage',
    category: 'Cinematic',
    gradient: 'from-amber-400 via-yellow-600 to-stone-900',
    svgIcon: 'M12 3l8 16H4L12 3z',
    shapes: [
      { type: 'polygon', props: { points: '12,3 21,20 3,20', fill: 'rgba(255,255,255,0.22)' } },
      { type: 'circle', props: { cx: 12, cy: 13.5, r: 4, fill: 'rgba(255,255,255,0.88)' } },
      { type: 'circle', props: { cx: 12, cy: 13.5, r: 6.5, fill: 'none', stroke: 'rgba(255,255,255,0.35)', strokeWidth: 1 } }
    ]
  },
  {
    id: 'cinematic_reel',
    name: 'Silver Reel',
    category: 'Cinematic',
    gradient: 'from-slate-600 via-slate-800 to-slate-950',
    svgIcon: 'M12 2a10 10 0 100 20 10 10 0 000-20z',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12, r: 8.5, fill: 'none', stroke: 'rgba(255,255,255,0.85)', strokeWidth: 1.5 } },
      { type: 'circle', props: { cx: 12, cy: 7, r: 1.6, fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 12, cy: 17, r: 1.6, fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 7, cy: 12, r: 1.6, fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 17, cy: 12, r: 1.6, fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 12, cy: 12, r: 2, fill: 'rgba(255,255,255,0.35)' } }
    ]
  },
  {
    id: 'cinematic_noir',
    name: 'Noir Blinds',
    category: 'Cinematic',
    gradient: 'from-neutral-700 via-zinc-900 to-black',
    svgIcon: 'M4 6h16M4 10h16M4 14h16M4 18h16',
    shapes: [
      { type: 'rect', props: { x: 4, y: 5, width: 16, height: 2, rx: 1, fill: 'rgba(255,255,255,0.85)' } },
      { type: 'rect', props: { x: 4, y: 9, width: 13, height: 2, rx: 1, fill: 'rgba(255,255,255,0.65)' } },
      { type: 'rect', props: { x: 4, y: 13, width: 16, height: 2, rx: 1, fill: 'rgba(255,255,255,0.45)' } },
      { type: 'rect', props: { x: 4, y: 17, width: 10, height: 2, rx: 1, fill: 'rgba(255,255,255,0.28)' } }
    ]
  },

  // =========================================================================
  // 2. ELEGANT GRADIENTS
  // =========================================================================
  {
    id: 'gradient_aurora',
    name: 'Aurora Borealis',
    category: 'Gradients',
    gradient: 'from-emerald-400 via-teal-600 to-indigo-950',
    svgIcon: 'M12 2a10 10 0 100 20 10 10 0 000-20z',
    backdropStyle: 'radial-gradient(circle at 28% 24%, #34d399 0%, #0d9488 42%, #1e1b4b 100%)',
    shapes: [
      { type: 'path', props: { d: 'M3 15c4-4 7 2 11-2s5-5 7-4', fill: 'none', stroke: 'rgba(255,255,255,0.45)', strokeWidth: 1.5, strokeLinecap: 'round' } },
      { type: 'circle', props: { cx: 16.5, cy: 7.5, r: 2.2, fill: 'rgba(255,255,255,0.3)' } }
    ]
  },
  {
    id: 'gradient_velvet',
    name: 'Velvet Indigo',
    category: 'Gradients',
    gradient: 'from-indigo-400 via-violet-700 to-slate-950',
    svgIcon: 'M12 2a10 10 0 100 20 10 10 0 000-20z',
    backdropStyle: 'radial-gradient(circle at 75% 25%, #818cf8 0%, #4338ca 48%, #090b16 100%)',
    shapes: [
      { type: 'circle', props: { cx: 9.5, cy: 13, r: 5.5, fill: 'rgba(255,255,255,0.12)' } },
      { type: 'circle', props: { cx: 14.5, cy: 10, r: 4, fill: 'rgba(255,255,255,0.18)' } }
    ]
  },
  {
    id: 'gradient_solar',
    name: 'Solar Dusk',
    category: 'Gradients',
    gradient: 'from-rose-400 via-orange-500 to-purple-950',
    svgIcon: 'M12 2a10 10 0 100 20 10 10 0 000-20z',
    backdropStyle: 'linear-gradient(145deg, #fb7185 0%, #f97316 42%, #3b0764 100%)',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12.5, r: 4.5, fill: 'rgba(255,255,255,0.85)' } },
      { type: 'rect', props: { x: 3, y: 13.5, width: 18, height: 1.2, rx: 0.6, fill: 'rgba(255,255,255,0.45)' } }
    ]
  },
  {
    id: 'gradient_cobalt',
    name: 'Cobalt Mist',
    category: 'Gradients',
    gradient: 'from-sky-400 via-blue-700 to-slate-950',
    svgIcon: 'M12 2a10 10 0 100 20 10 10 0 000-20z',
    backdropStyle: 'radial-gradient(circle at 30% 75%, #38bdf8 0%, #1d4ed8 48%, #020617 100%)',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12, r: 7, fill: 'none', stroke: 'rgba(255,255,255,0.28)', strokeWidth: 1 } }
    ]
  },
  {
    id: 'gradient_crimson',
    name: 'Velvet Ember',
    category: 'Gradients',
    gradient: 'from-red-500 via-rose-800 to-neutral-950',
    svgIcon: 'M12 2a10 10 0 100 20 10 10 0 000-20z',
    backdropStyle: 'radial-gradient(circle at 65% 28%, #f43f5e 0%, #9f1239 50%, #09090b 100%)',
    shapes: [
      { type: 'polygon', props: { points: '12,6.5 17,12 12,17.5 7,12', fill: 'rgba(255,255,255,0.22)' } }
    ]
  },

  // =========================================================================
  // 3. MINIMAL GEOMETRIC
  // =========================================================================
  {
    id: 'geometric_prism',
    name: 'Prism Hex',
    category: 'Geometric',
    gradient: 'from-violet-600 via-purple-700 to-blue-900',
    svgIcon: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z',
    shapes: [
      { type: 'polygon', props: { points: '12,3.5 19.5,7.8 19.5,16.2 12,20.5 4.5,16.2 4.5,7.8', fill: 'none', stroke: '#FFFFFF', strokeWidth: 1.6 } },
      { type: 'polygon', props: { points: '12,7 16.5,9.6 16.5,14.4 12,17 7.5,14.4 7.5,9.6', fill: 'rgba(255,255,255,0.28)' } },
      { type: 'circle', props: { cx: 12, cy: 12, r: 1.8, fill: '#FFFFFF' } }
    ]
  },
  {
    id: 'geometric_cube',
    name: 'Isometric Cube',
    category: 'Geometric',
    gradient: 'from-cyan-600 via-blue-800 to-slate-950',
    svgIcon: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z',
    shapes: [
      { type: 'polygon', props: { points: '12,4 19,8 12,12 5,8', fill: 'rgba(255,255,255,0.92)' } },
      { type: 'polygon', props: { points: '5,8 12,12 12,20 5,16', fill: 'rgba(255,255,255,0.55)' } },
      { type: 'polygon', props: { points: '19,8 19,16 12,20 12,12', fill: 'rgba(255,255,255,0.28)' } }
    ]
  },
  {
    id: 'geometric_concentric',
    name: 'Concentric Rings',
    category: 'Geometric',
    gradient: 'from-emerald-500 via-teal-800 to-slate-950',
    svgIcon: 'M12 2a10 10 0 100 20 10 10 0 000-20z',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12, r: 8.5, fill: 'none', stroke: 'rgba(255,255,255,0.35)', strokeWidth: 1.4 } },
      { type: 'circle', props: { cx: 12, cy: 12, r: 5.5, fill: 'none', stroke: 'rgba(255,255,255,0.68)', strokeWidth: 1.6 } },
      { type: 'circle', props: { cx: 12, cy: 12, r: 2.5, fill: '#FFFFFF' } }
    ]
  },
  {
    id: 'geometric_bauhaus',
    name: 'Bauhaus Arc',
    category: 'Geometric',
    gradient: 'from-amber-500 via-rose-600 to-indigo-950',
    svgIcon: 'M12 3l9 18H3L12 3z',
    shapes: [
      { type: 'circle', props: { cx: 9, cy: 9, r: 3.5, fill: 'rgba(255,255,255,0.9)' } },
      { type: 'polygon', props: { points: '12,19 19,19 19,8', fill: 'rgba(255,255,255,0.45)' } },
      { type: 'rect', props: { x: 5, y: 14.5, width: 7, height: 4.5, rx: 1, fill: 'rgba(255,255,255,0.72)' } }
    ]
  },
  {
    id: 'geometric_diamond',
    name: 'Diamond Facet',
    category: 'Geometric',
    gradient: 'from-sky-500 via-indigo-700 to-zinc-950',
    svgIcon: 'M12 2l9 10-9 10-9-10L12 2z',
    shapes: [
      { type: 'polygon', props: { points: '12,3.5 19.5,12 12,20.5 4.5,12', fill: 'none', stroke: '#FFFFFF', strokeWidth: 1.6 } },
      { type: 'polygon', props: { points: '12,3.5 15.5,12 12,20.5 8.5,12', fill: 'rgba(255,255,255,0.28)' } },
      { type: 'line', props: { x1: 4.5, y1: 12, x2: 19.5, y2: 12, stroke: 'rgba(255,255,255,0.75)', strokeWidth: 1.2 } }
    ]
  },

  // =========================================================================
  // 4. ANIMALS (ORIGINAL STYLIZED VECTOR ART)
  // =========================================================================
  {
    id: 'animal_fox',
    name: 'Arctic Fox',
    category: 'Animals',
    gradient: 'from-orange-500 via-amber-600 to-stone-900',
    svgIcon: 'M4 5l4 4h8l4-4-2 10-6 5-6-5L4 5z',
    shapes: [
      { type: 'polygon', props: { points: '5,5 9.5,8.5 6.5,13', fill: 'rgba(255,255,255,0.9)' } },
      { type: 'polygon', props: { points: '19,5 14.5,8.5 17.5,13', fill: 'rgba(255,255,255,0.9)' } },
      { type: 'polygon', props: { points: '6.5,13 9.5,8.5 14.5,8.5 17.5,13 12,19', fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 9.8, cy: 12.2, r: 0.9, fill: '#18181b' } },
      { type: 'circle', props: { cx: 14.2, cy: 12.2, r: 0.9, fill: '#18181b' } },
      { type: 'polygon', props: { points: '11,16.5 13,16.5 12,18', fill: '#18181b' } }
    ]
  },
  {
    id: 'animal_owl',
    name: 'Midnight Owl',
    category: 'Animals',
    gradient: 'from-indigo-600 via-slate-800 to-zinc-950',
    svgIcon: 'M12 4a8 8 0 00-8 8v5l8 3 8-3v-5a8 8 0 00-8-8z',
    shapes: [
      { type: 'path', props: { d: 'M6 7l3 2h6l3-2v8c0 3-6 5-6 5s-6-2-6-5V7z', fill: 'rgba(255,255,255,0.18)', stroke: '#FFFFFF', strokeWidth: 1.4 } },
      { type: 'circle', props: { cx: 9.5, cy: 11.5, r: 2.1, fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 14.5, cy: 11.5, r: 2.1, fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 9.5, cy: 11.5, r: 0.9, fill: '#0f172a' } },
      { type: 'circle', props: { cx: 14.5, cy: 11.5, r: 0.9, fill: '#0f172a' } },
      { type: 'polygon', props: { points: '11.2,13.5 12.8,13.5 12,15.2', fill: '#fbbf24' } }
    ]
  },
  {
    id: 'animal_panther',
    name: 'Shadow Panther',
    category: 'Animals',
    gradient: 'from-purple-700 via-zinc-900 to-black',
    svgIcon: 'M5 5l3 3h8l3-3v8l-7 6-7-6V5z',
    shapes: [
      { type: 'polygon', props: { points: '5.5,5.5 9,8.5 15,8.5 18.5,5.5 18,13.5 12,19 6,13.5', fill: 'rgba(255,255,255,0.16)', stroke: 'rgba(255,255,255,0.85)', strokeWidth: 1.4 } },
      { type: 'polygon', props: { points: '8,11.5 10.8,12.5 8.5,13', fill: '#38bdf8' } },
      { type: 'polygon', props: { points: '16,11.5 13.2,12.5 15.5,13', fill: '#38bdf8' } },
      { type: 'polygon', props: { points: '10.8,15.5 13.2,15.5 12,17', fill: 'rgba(255,255,255,0.8)' } }
    ]
  },
  {
    id: 'animal_wolf',
    name: 'Timber Wolf',
    category: 'Animals',
    gradient: 'from-slate-500 via-slate-700 to-slate-950',
    svgIcon: 'M5 4l3 5h8l3-5-1 11-6 5-6-5L5 4z',
    shapes: [
      { type: 'polygon', props: { points: '6,4.5 9.5,9 14.5,9 18,4.5 17.5,13.5 12,19.5 6.5,13.5', fill: 'rgba(255,255,255,0.2)', stroke: '#FFFFFF', strokeWidth: 1.4 } },
      { type: 'polygon', props: { points: '12,10 15.5,13.5 12,18.5 8.5,13.5', fill: 'rgba(255,255,255,0.75)' } },
      { type: 'circle', props: { cx: 9.2, cy: 11.5, r: 0.85, fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 14.8, cy: 11.5, r: 0.85, fill: '#FFFFFF' } }
    ]
  },
  {
    id: 'animal_cat',
    name: 'Velvet Cat',
    category: 'Animals',
    gradient: 'from-teal-500 via-emerald-700 to-slate-950',
    svgIcon: 'M6 5l3 3h6l3-3v8a6 6 0 11-12 0V5z',
    shapes: [
      { type: 'path', props: { d: 'M6.5 6l3 2.5h5L17.5 6v6.5a5.5 5.5 0 01-11 0V6z', fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 9.8, cy: 12, r: 1, fill: '#0f172a' } },
      { type: 'circle', props: { cx: 14.2, cy: 12, r: 1, fill: '#0f172a' } },
      { type: 'path', props: { d: 'M11 14.8l1 .8 1-.8', fill: 'none', stroke: '#0f172a', strokeWidth: 1.2, strokeLinecap: 'round' } }
    ]
  },

  // =========================================================================
  // 5. SPACE ARTWORK
  // =========================================================================
  {
    id: 'space_nebula',
    name: 'Deep Nebula',
    category: 'Space',
    gradient: 'from-purple-600 via-pink-600 to-blue-950',
    svgIcon: 'M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12, r: 7.5, fill: 'rgba(255,255,255,0.12)' } },
      { type: 'path', props: { d: 'M12 4.5l1.6 4.9 5.1.1-4.1 3 1.5 4.9-4.1-3-4.1 3 1.5-4.9-4.1-3 5.1-.1z', fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 18, cy: 6.5, r: 0.9, fill: 'rgba(255,255,255,0.85)' } },
      { type: 'circle', props: { cx: 6, cy: 17.5, r: 0.7, fill: 'rgba(255,255,255,0.65)' } }
    ]
  },
  {
    id: 'space_saturn',
    name: 'Saturn Orbit',
    category: 'Space',
    gradient: 'from-amber-400 via-orange-700 to-indigo-950',
    svgIcon: 'M12 7a5 5 0 100 10 5 5 0 000-10z',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12, r: 4.5, fill: '#FFFFFF' } },
      { type: 'path', props: { d: 'M3.5 14.5c2.2 1.8 14.8-3.2 17-5', fill: 'none', stroke: 'rgba(255,255,255,0.85)', strokeWidth: 1.6, strokeLinecap: 'round' } },
      { type: 'circle', props: { cx: 18, cy: 6, r: 0.9, fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 5.5, cy: 8, r: 0.65, fill: 'rgba(255,255,255,0.75)' } }
    ]
  },
  {
    id: 'space_eclipse',
    name: 'Lunar Eclipse',
    category: 'Space',
    gradient: 'from-blue-500 via-indigo-900 to-black',
    svgIcon: 'M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12, r: 6.2, fill: 'rgba(255,255,255,0.95)' } },
      { type: 'circle', props: { cx: 13.4, cy: 11.4, r: 5.4, fill: '#0b1024' } },
      { type: 'circle', props: { cx: 17.5, cy: 6.5, r: 0.85, fill: '#FFFFFF' } }
    ]
  },
  {
    id: 'space_supernova',
    name: 'Cosmic Supernova',
    category: 'Space',
    gradient: 'from-fuchsia-600 via-purple-700 to-slate-950',
    svgIcon: 'M12 3v18m9-9H3',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12, r: 3.2, fill: '#FFFFFF' } },
      { type: 'line', props: { x1: 12, y1: 3.5, x2: 12, y2: 20.5, stroke: '#FFFFFF', strokeWidth: 1.5, strokeLinecap: 'round' } },
      { type: 'line', props: { x1: 3.5, y1: 12, x2: 20.5, y2: 12, stroke: '#FFFFFF', strokeWidth: 1.5, strokeLinecap: 'round' } },
      { type: 'line', props: { x1: 6.5, y1: 6.5, x2: 17.5, y2: 17.5, stroke: 'rgba(255,255,255,0.5)', strokeWidth: 1.2, strokeLinecap: 'round' } },
      { type: 'line', props: { x1: 17.5, y1: 6.5, x2: 6.5, y2: 17.5, stroke: 'rgba(255,255,255,0.5)', strokeWidth: 1.2, strokeLinecap: 'round' } }
    ]
  },
  {
    id: 'space_rocket',
    name: 'Starlight Launch',
    category: 'Space',
    gradient: 'from-cyan-500 via-blue-700 to-slate-950',
    svgIcon: 'M12 3l4 8-4 8-4-8 4-8z',
    shapes: [
      { type: 'path', props: { d: 'M12 4c2.8 2.4 4 5.8 3.6 9.5L12 16l-3.6-2.5C8 9.8 9.2 6.4 12 4z', fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 12, cy: 9.8, r: 1.4, fill: '#1d4ed8' } },
      { type: 'path', props: { d: 'M8.4 13.5L6 16h3.2M15.6 13.5L18 16h-3.2', fill: 'rgba(255,255,255,0.75)' } },
      { type: 'path', props: { d: 'M10.8 17l1.2 3 1.2-3', fill: '#fbbf24' } }
    ]
  },

  // =========================================================================
  // 6. COLOURFUL ILLUSTRATED
  // =========================================================================
  {
    id: 'illustrated_wave',
    name: 'Ocean Wave',
    category: 'Illustrated',
    gradient: 'from-cyan-400 via-sky-600 to-blue-900',
    svgIcon: 'M3 15c3-4 6 0 9-4s6 0 9-4',
    shapes: [
      { type: 'circle', props: { cx: 16, cy: 7.5, r: 2.6, fill: 'rgba(255,255,255,0.85)' } },
      { type: 'path', props: { d: 'M2 15.5c3-3.5 5.5-3.5 8.5 0s5.5 3.5 11.5-2V21H2v-5.5z', fill: 'rgba(255,255,255,0.28)' } },
      { type: 'path', props: { d: 'M2 14c3.2-3.2 6-3.2 9 0s5.5 3 11-1.5', fill: 'none', stroke: '#FFFFFF', strokeWidth: 1.8, strokeLinecap: 'round' } }
    ]
  },
  {
    id: 'illustrated_crane',
    name: 'Origami Flight',
    category: 'Illustrated',
    gradient: 'from-rose-400 via-pink-600 to-indigo-900',
    svgIcon: 'M4 12l8-6 8 6-8 6-8-6z',
    shapes: [
      { type: 'polygon', props: { points: '4,13 12,6 15,13', fill: '#FFFFFF' } },
      { type: 'polygon', props: { points: '12,6 20,10 15,13', fill: 'rgba(255,255,255,0.65)' } },
      { type: 'polygon', props: { points: '8.5,13 15,13 12,18.5', fill: 'rgba(255,255,255,0.4)' } }
    ]
  },
  {
    id: 'illustrated_peaks',
    name: 'Horizon Peaks',
    category: 'Illustrated',
    gradient: 'from-violet-500 via-fuchsia-600 to-orange-500',
    svgIcon: 'M3 18l6-9 4 5 3-4 5 8H3z',
    shapes: [
      { type: 'circle', props: { cx: 16.5, cy: 7.5, r: 2.4, fill: 'rgba(255,255,255,0.9)' } },
      { type: 'polygon', props: { points: '3,18.5 9.5,8.5 14,15 16.5,11.5 21,18.5', fill: 'rgba(255,255,255,0.88)' } },
      { type: 'polygon', props: { points: '9.5,8.5 11.4,11.5 9.8,12.2 8.2,11.2', fill: 'rgba(15,23,42,0.22)' } }
    ]
  },
  {
    id: 'illustrated_bot',
    name: 'Synth Bot',
    category: 'Illustrated',
    gradient: 'from-emerald-400 via-cyan-600 to-blue-900',
    svgIcon: 'M6 8h12a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6a2 2 0 012-2z',
    shapes: [
      { type: 'line', props: { x1: 12, y1: 4.5, x2: 12, y2: 7.5, stroke: '#FFFFFF', strokeWidth: 1.5, strokeLinecap: 'round' } },
      { type: 'circle', props: { cx: 12, cy: 4, r: 1.1, fill: '#FFFFFF' } },
      { type: 'rect', props: { x: 5.5, y: 7.5, width: 13, height: 10, rx: 3, fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 9.5, cy: 12, r: 1.4, fill: '#0e7490' } },
      { type: 'circle', props: { cx: 14.5, cy: 12, r: 1.4, fill: '#0e7490' } },
      { type: 'rect', props: { x: 9.5, y: 14.8, width: 5, height: 1.2, rx: 0.6, fill: '#0e7490' } }
    ]
  },
  {
    id: 'illustrated_leaf',
    name: 'Botanical Ember',
    category: 'Illustrated',
    gradient: 'from-lime-400 via-emerald-600 to-teal-950',
    svgIcon: 'M12 4c5 0 8 3 8 8s-4 8-8 8-8-3-8-8 3-8 8-8z',
    shapes: [
      { type: 'path', props: { d: 'M18 6C11.5 6 7 10.5 7 17c6.5 0 11-4.5 11-11z', fill: '#FFFFFF' } },
      { type: 'path', props: { d: 'M7 17l7.5-7.5', fill: 'none', stroke: '#065f46', strokeWidth: 1.4, strokeLinecap: 'round' } }
    ]
  },

  // =========================================================================
  // 7. ARTISTIC PORTRAITS (ABSTRACT / COPYRIGHT-FREE SILHOUETTES)
  // =========================================================================
  {
    id: 'portrait_muse',
    name: 'Monochrome Muse',
    category: 'Portraits',
    gradient: 'from-stone-500 via-neutral-800 to-black',
    svgIcon: 'M12 12a4 4 0 100-8 4 4 0 000 8zm-7 8a7 7 0 0114 0',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 9.2, r: 3.6, fill: '#FFFFFF' } },
      { type: 'path', props: { d: 'M5.5 20.5a6.5 6.5 0 0113 0', fill: 'rgba(255,255,255,0.88)' } }
    ]
  },
  {
    id: 'portrait_visor',
    name: 'Cyber Visor',
    category: 'Portraits',
    gradient: 'from-blue-600 via-indigo-800 to-slate-950',
    svgIcon: 'M12 12a4 4 0 100-8 4 4 0 000 8zm-7 8a7 7 0 0114 0',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 9.4, r: 3.7, fill: 'rgba(255,255,255,0.92)' } },
      { type: 'rect', props: { x: 8.6, y: 8.2, width: 6.8, height: 2.1, rx: 1, fill: '#06b6d4' } },
      { type: 'path', props: { d: 'M5.5 20.5a6.5 6.5 0 0113 0', fill: 'rgba(255,255,255,0.5)' } }
    ]
  },
  {
    id: 'portrait_noir',
    name: 'Noir Silhouette',
    category: 'Portraits',
    gradient: 'from-amber-600 via-stone-800 to-black',
    svgIcon: 'M12 12a4 4 0 100-8 4 4 0 000 8zm-7 8a7 7 0 0114 0',
    shapes: [
      { type: 'rect', props: { x: 6.5, y: 6.8, width: 11, height: 1.4, rx: 0.7, fill: '#FFFFFF' } },
      { type: 'path', props: { d: 'M8.5 7l1-2.5h5l1 2.5z', fill: 'rgba(255,255,255,0.85)' } },
      { type: 'circle', props: { cx: 12, cy: 10.6, r: 2.8, fill: 'rgba(255,255,255,0.55)' } },
      { type: 'path', props: { d: 'M6 20.5a6 6 0 0112 0', fill: 'rgba(255,255,255,0.85)' } }
    ]
  },
  {
    id: 'portrait_dusk',
    name: 'Dusk Traveler',
    category: 'Portraits',
    gradient: 'from-rose-500 via-purple-700 to-slate-950',
    svgIcon: 'M12 12a4 4 0 100-8 4 4 0 000 8zm-7 8a7 7 0 0114 0',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12, r: 7.5, fill: 'rgba(255,255,255,0.14)' } },
      { type: 'circle', props: { cx: 12, cy: 9.4, r: 3.4, fill: '#FFFFFF' } },
      { type: 'path', props: { d: 'M6 20a6 6 0 0112 0', fill: '#FFFFFF' } }
    ]
  },

  // =========================================================================
  // 8. MINIMAL SYMBOLS & SHAPES
  // =========================================================================
  {
    id: 'minimal_zen',
    name: 'Minimal Sphere',
    category: 'Minimal',
    gradient: 'from-slate-200 via-slate-400 to-slate-700',
    svgIcon: 'M12 2a10 10 0 100 20 10 10 0 000-20z',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12, r: 6.5, fill: 'rgba(255,255,255,0.92)' } },
      { type: 'circle', props: { cx: 10.2, cy: 10.2, r: 2.1, fill: 'rgba(15,23,42,0.12)' } }
    ]
  },
  {
    id: 'minimal_compass',
    name: 'North Star',
    category: 'Minimal',
    gradient: 'from-zinc-700 via-slate-800 to-black',
    svgIcon: 'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3z',
    shapes: [
      { type: 'polygon', props: { points: '12,3.5 14.2,9.8 20.5,12 14.2,14.2 12,20.5 9.8,14.2 3.5,12 9.8,9.8', fill: '#FFFFFF' } },
      { type: 'circle', props: { cx: 12, cy: 12, r: 1.5, fill: '#0f172a' } }
    ]
  },
  {
    id: 'minimal_wave',
    name: 'Audio Pulse',
    category: 'Minimal',
    gradient: 'from-neutral-700 via-zinc-900 to-black',
    svgIcon: 'M4 12h2M8 8v8M12 5v14M16 8v8M20 12h-2',
    shapes: [
      { type: 'rect', props: { x: 4.5, y: 10, width: 2, height: 4, rx: 1, fill: 'rgba(255,255,255,0.55)' } },
      { type: 'rect', props: { x: 8, y: 7.5, width: 2, height: 9, rx: 1, fill: 'rgba(255,255,255,0.8)' } },
      { type: 'rect', props: { x: 11.5, y: 5, width: 2, height: 14, rx: 1, fill: '#FFFFFF' } },
      { type: 'rect', props: { x: 15, y: 7.5, width: 2, height: 9, rx: 1, fill: 'rgba(255,255,255,0.8)' } },
      { type: 'rect', props: { x: 18.5, y: 10, width: 2, height: 4, rx: 1, fill: 'rgba(255,255,255,0.55)' } }
    ]
  },
  {
    id: 'minimal_crown',
    name: 'Zenith Crown',
    category: 'Minimal',
    gradient: 'from-amber-500 via-yellow-600 to-neutral-950',
    svgIcon: 'M4 17l2-9 6 4 6-4 2 9H4z',
    shapes: [
      { type: 'polygon', props: { points: '4.5,17 6,8.5 12,12.5 18,8.5 19.5,17', fill: '#FFFFFF' } },
      { type: 'rect', props: { x: 5, y: 18, width: 14, height: 1.5, rx: 0.75, fill: 'rgba(255,255,255,0.7)' } }
    ]
  },
  {
    id: 'minimal_infinity',
    name: 'Infinity Loop',
    category: 'Minimal',
    gradient: 'from-blue-600 via-slate-800 to-black',
    svgIcon: 'M18.178 8c5.096 0 5.096 8 0 8-5.095 0-7.133-8-12.739-8-4.585 0-4.585 8 0 8 5.606 0 7.644-8 12.74-8z',
    shapes: [
      { type: 'path', props: { d: 'M17.5 8.5c4.2 0 4.2 7 0 7-4.2 0-6.8-7-11-7-4.2 0-4.2 7 0 7 4.2 0 6.8-7 11-7z', fill: 'none', stroke: '#FFFFFF', strokeWidth: 1.9, strokeLinecap: 'round' } }
    ]
  },

  // =========================================================================
  // 9. DARK & NEON (INCLUDES LEGACY IDS FOR FULL COMPATIBILITY)
  // =========================================================================
  {
    id: 'dark_monolith',
    name: 'Titanium Monolith',
    category: 'Dark & Neon',
    gradient: 'from-zinc-700 via-neutral-900 to-black',
    svgIcon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
    shapes: [
      { type: 'rect', props: { x: 8, y: 4.5, width: 8, height: 15, rx: 1.5, fill: 'rgba(255,255,255,0.15)', stroke: 'rgba(255,255,255,0.85)', strokeWidth: 1.4 } },
      { type: 'rect', props: { x: 10.5, y: 7, width: 3, height: 10, rx: 0.8, fill: 'rgba(255,255,255,0.85)' } }
    ]
  },
  {
    id: 'scifi_cyber',
    name: 'Cyber Core',
    category: 'Dark & Neon',
    gradient: 'from-cyan-500 via-blue-600 to-indigo-950',
    svgIcon: 'M13 10V3L4 14h7v7l9-11h-7z',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12, r: 8, fill: 'none', stroke: 'rgba(255,255,255,0.28)', strokeWidth: 1.2 } },
      { type: 'polygon', props: { points: '13,4.5 6,13.5 11.5,13.5 10.5,19.5 18,10.5 12.5,10.5', fill: '#FFFFFF' } }
    ]
  },
  {
    id: 'scifi_quantum',
    name: 'Quantum Portal',
    category: 'Dark & Neon',
    gradient: 'from-teal-400 via-emerald-600 to-cyan-950',
    svgIcon: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0z M12 7v10M7 12h10',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12, r: 7.5, fill: 'none', stroke: '#FFFFFF', strokeWidth: 1.6 } },
      { type: 'circle', props: { cx: 12, cy: 12, r: 3.5, fill: 'rgba(255,255,255,0.35)' } },
      { type: 'line', props: { x1: 12, y1: 6.5, x2: 12, y2: 17.5, stroke: '#FFFFFF', strokeWidth: 1.4, strokeLinecap: 'round' } },
      { type: 'line', props: { x1: 6.5, y1: 12, x2: 17.5, y2: 12, stroke: '#FFFFFF', strokeWidth: 1.4, strokeLinecap: 'round' } }
    ]
  },
  {
    id: 'neon_synth',
    name: 'Neon Horizon',
    category: 'Dark & Neon',
    gradient: 'from-pink-500 via-purple-600 to-indigo-900',
    svgIcon: 'M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 10.5, r: 5, fill: 'rgba(255,255,255,0.88)' } },
      { type: 'rect', props: { x: 3.5, y: 12, width: 17, height: 1.4, fill: '#311042' } },
      { type: 'rect', props: { x: 4.5, y: 14.5, width: 15, height: 1.2, fill: '#311042' } },
      { type: 'rect', props: { x: 6, y: 17, width: 12, height: 1, fill: 'rgba(255,255,255,0.5)' } }
    ]
  },
  {
    id: 'neon_pulse',
    name: 'Electric Pulse',
    category: 'Dark & Neon',
    gradient: 'from-lime-400 via-emerald-500 to-cyan-800',
    svgIcon: 'M13 10V3L4 14h7v7l9-11h-7z',
    shapes: [
      { type: 'path', props: { d: 'M3.5 12h4l2.2-5 3.6 10 2.5-5h4.7', fill: 'none', stroke: '#FFFFFF', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } }
    ]
  },
  {
    id: 'retro_arcade',
    name: 'Arcade Play',
    category: 'Dark & Neon',
    gradient: 'from-rose-500 via-red-600 to-orange-600',
    svgIcon: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z',
    shapes: [
      { type: 'circle', props: { cx: 12, cy: 12, r: 7.5, fill: 'rgba(255,255,255,0.16)', stroke: '#FFFFFF', strokeWidth: 1.5 } },
      { type: 'polygon', props: { points: '10,8.5 10,15.5 16,12', fill: '#FFFFFF' } }
    ]
  }
];

export function getPresetAvatarById(id?: string | null): PresetAvatar {
  if (!id) return PRESET_AVATARS[0];
  return PRESET_AVATARS.find((p) => p.id === id) || PRESET_AVATARS[0];
}

export interface ProfileFrame {
  id: 'none' | 'classic' | 'gloss' | 'glow' | 'nebula' | 'cinema' | 'premium';
  name: string;
  cssClass: string;
}

export const PROFILE_FRAMES: ProfileFrame[] = [
  { id: 'none', name: 'None', cssClass: 'border-transparent' },
  { id: 'classic', name: 'Classic', cssClass: 'border-2 border-white/40 shadow-sm' },
  { id: 'gloss', name: 'Gloss', cssClass: 'border-2 border-white/80 shadow-md backdrop-blur-md ring-2 ring-white/20' },
  { id: 'glow', name: 'Glow', cssClass: 'border-2 border-[var(--accent)] shadow-[0_0_15px_var(--accent)]' },
  { id: 'nebula', name: 'Nebula', cssClass: 'border-2 border-purple-500/80 shadow-[0_0_20px_rgba(168,85,247,0.5)]' },
  { id: 'cinema', name: 'Cinema', cssClass: 'border-2 border-amber-400/90 shadow-[0_0_20px_rgba(251,191,36,0.4)]' },
  { id: 'premium', name: 'Premium Gold', cssClass: 'border-2 border-yellow-300 shadow-[0_0_25px_rgba(234,179,8,0.6)] ring-2 ring-amber-400/30' }
];

export interface AccentColorOption {
  id: string;
  name: string;
  hex: string;
  twClass: string;
}

export const ACCENT_COLOR_OPTIONS: AccentColorOption[] = [
  { id: 'electric_blue', name: 'Electric Blue', hex: '#3B82F6', twClass: 'bg-blue-500' },
  { id: 'neon_crimson', name: 'Neon Crimson', hex: '#EF4444', twClass: 'bg-red-500' },
  { id: 'emerald_green', name: 'Emerald Green', hex: '#10B981', twClass: 'bg-emerald-500' },
  { id: 'royal_violet', name: 'Royal Violet', hex: '#8B5CF6', twClass: 'bg-purple-500' },
  { id: 'sunset_orange', name: 'Sunset Orange', hex: '#F97316', twClass: 'bg-orange-500' },
  { id: 'cyberpunk_pink', name: 'Cyberpunk Pink', hex: '#EC4899', twClass: 'bg-pink-500' },
  { id: 'cyber_yellow', name: 'Cyber Gold', hex: '#EAB308', twClass: 'bg-yellow-500' },
  { id: 'indigo_cyber', name: 'Indigo Cyber', hex: '#6366F1', twClass: 'bg-indigo-500' },
  { id: 'cyan_pulse', name: 'Cyan Pulse', hex: '#06B6D4', twClass: 'bg-cyan-500' },
  { id: 'mint_green', name: 'Mint Glow', hex: '#34D399', twClass: 'bg-teal-400' },
  { id: 'rose_velvet', name: 'Rose Velvet', hex: '#F43F5E', twClass: 'bg-rose-500' },
  { id: 'titanium_white', name: 'Titanium White', hex: '#F8FAFC', twClass: 'bg-slate-100' }
];

export const PROFILE_BACKGROUNDS = [
  { id: 'default', name: 'ULTRA+ Default', class: 'bg-gradient-to-br from-slate-900 via-black to-zinc-950' },
  { id: 'solid_black', name: 'Solid Black', class: 'bg-black' },
  { id: 'soft_gradient', name: 'Soft Gradient', class: 'bg-gradient-to-br from-neutral-900 via-slate-900 to-stone-900' },
  { id: 'abstract', name: 'Abstract Nebula', class: 'bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-900/40 via-slate-950 to-black' },
  { id: 'cinematic', name: 'Cinematic Atmosphere', class: 'bg-gradient-to-tr from-amber-950/40 via-slate-950 to-neutral-950' },
  { id: 'custom', name: 'Custom Backdrop', class: 'bg-slate-900' }
];

export interface AppearancePreset {
  id: 'cinema' | 'minimal' | 'neon' | 'classic' | 'custom';
  name: string;
  description: string;
  accentColor: string;
  profileFrame: 'none' | 'classic' | 'gloss' | 'glow' | 'nebula' | 'cinema' | 'premium';
  profileBackground: 'default' | 'solid_black' | 'soft_gradient' | 'abstract' | 'cinematic' | 'custom';
  profileTheme: 'dark' | 'light' | 'system';
}

export const APPEARANCE_PRESETS: AppearancePreset[] = [
  {
    id: 'cinema',
    name: 'Cinema',
    description: 'Dark cinematic atmosphere with warm gold accents and rich backdrop blur.',
    accentColor: '#EAB308',
    profileFrame: 'cinema',
    profileBackground: 'cinematic',
    profileTheme: 'dark'
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Ultra-clean dark layout with titanium white highlights and zero frame distractions.',
    accentColor: '#F8FAFC',
    profileFrame: 'none',
    profileBackground: 'solid_black',
    profileTheme: 'dark'
  },
  {
    id: 'neon',
    name: 'Neon',
    description: 'High-energy cyberpunk aesthetic with pink/purple glow and abstract nebula.',
    accentColor: '#EC4899',
    profileFrame: 'glow',
    profileBackground: 'abstract',
    profileTheme: 'dark'
  },
  {
    id: 'classic',
    name: 'Classic ULTRA+',
    description: 'Signature electric blue layout with classic framed avatar and slate gradient.',
    accentColor: '#3B82F6',
    profileFrame: 'classic',
    profileBackground: 'default',
    profileTheme: 'dark'
  },
  {
    id: 'custom',
    name: 'Custom',
    description: 'Fully personalized controls over every frame, color, theme, and backdrop.',
    accentColor: '#3B82F6',
    profileFrame: 'none',
    profileBackground: 'default',
    profileTheme: 'dark'
  }
];

export function applyProfileCustomization(profile: any) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (!profile) {
    root.style.removeProperty('--ultra-accent');
    root.style.removeProperty('--ultra-accent-glow');
    root.style.removeProperty('--ultra-accent-surface');
    root.setAttribute('data-theme', 'dark');
    return;
  }

  // 1. Accent Color
  const accentHex = profile.accentColor || '#3B82F6';
  root.style.setProperty('--ultra-accent', accentHex);
  root.style.setProperty('--ultra-accent-glow', `${accentHex}66`);
  root.style.setProperty('--ultra-accent-surface', `${accentHex}1A`);

  // 2. Profile Theme
  const theme = profile.profileTheme || 'dark';
  root.setAttribute('data-theme', theme);

  // 3. Accessibility Settings
  if (profile.accessibilityPreferences?.reducedMotion) {
    root.classList.add('reduce-motion');
  } else {
    root.classList.remove('reduce-motion');
  }

  if (profile.accessibilityPreferences?.contrastMode === 'high') {
    root.classList.add('high-contrast');
  } else {
    root.classList.remove('high-contrast');
  }
}

// Reserved handles to prevent impersonation
export const RESERVED_USERNAMES = [
  'admin', 'administrator', 'system', 'ultra', 'ultrastream', 'ultraplus',
  'official', 'support', 'help', 'mod', 'moderator', 'staff', 'bot', 'security',
  'dev', 'developer', 'root', 'owner'
];

export function validateUsername(username: string): { valid: boolean; error?: string } {
  const clean = username.trim().toLowerCase().replace(/^@/, '');
  if (!clean) return { valid: true }; // username is optional
  if (clean.length < 3 || clean.length > 20) {
    return { valid: false, error: 'Username must be between 3 and 20 characters.' };
  }
  if (!/^[a-zA-Z0-9_]+$/.test(clean)) {
    return { valid: false, error: 'Username can only contain letters, numbers, and underscores.' };
  }
  if (RESERVED_USERNAMES.includes(clean)) {
    return { valid: false, error: 'This username is reserved for system use.' };
  }
  return { valid: true };
}
