// ULTRA+ Cinematic Atmosphere Color Extractor
// Extracts vibrant, dominant, and harmonic ambient colors from hero artwork
// With intelligent HSL clamping for deep cinematic contrast and zero-latency caching.

export interface AtmospherePalette {
  primary: string;       // rgb(r, g, b)
  secondary: string;     // rgb(r, g, b)
  accent: string;        // rgb(r, g, b)
  primaryHex: string;
  secondaryHex: string;
  glowRgba: string;      // rgba(r, g, b, 0.45)
  ambientRgba: string;   // rgba(r, g, b, 0.25)
  deepRgba: string;      // rgba(r, g, b, 0.12)
  gradientStyle: string; // CSS radial & linear gradient string
}

// In-memory LRU palette cache to ensure 0-latency and zero duplicate canvas processing
const paletteCache = new Map<string, AtmospherePalette>();
const MAX_CACHE_SIZE = 60;

// Deterministic cinematic fallback palettes based on string hashes (genre, title, or id)
const FALLBACK_PALETTES: AtmospherePalette[] = [
  {
    primary: 'rgb(28, 70, 145)',
    secondary: 'rgb(18, 42, 95)',
    accent: 'rgb(72, 140, 240)',
    primaryHex: '#1c4691',
    secondaryHex: '#122a5f',
    glowRgba: 'rgba(28, 70, 145, 0.78)',
    ambientRgba: 'rgba(28, 70, 145, 0.45)',
    deepRgba: 'rgba(28, 70, 145, 0.20)',
    gradientStyle: 'radial-gradient(circle at 50% 20%, rgba(28, 70, 145, 0.78) 0%, rgba(18, 42, 95, 0.5) 50%, transparent 85%)'
  },
  {
    primary: 'rgb(140, 32, 55)',
    secondary: 'rgb(85, 18, 35)',
    accent: 'rgb(225, 65, 95)',
    primaryHex: '#8c2037',
    secondaryHex: '#551223',
    glowRgba: 'rgba(140, 32, 55, 0.78)',
    ambientRgba: 'rgba(140, 32, 55, 0.45)',
    deepRgba: 'rgba(140, 32, 55, 0.20)',
    gradientStyle: 'radial-gradient(circle at 50% 20%, rgba(140, 32, 55, 0.78) 0%, rgba(85, 18, 35, 0.5) 50%, transparent 85%)'
  },
  {
    primary: 'rgb(42, 46, 56)',
    secondary: 'rgb(22, 24, 30)',
    accent: 'rgb(98, 106, 124)',
    primaryHex: '#2a2e38',
    secondaryHex: '#16181e',
    glowRgba: 'rgba(42, 46, 56, 0.72)',
    ambientRgba: 'rgba(28, 31, 38, 0.48)',
    deepRgba: 'rgba(18, 20, 24, 0.28)',
    gradientStyle: 'radial-gradient(circle at 50% 20%, rgba(42, 46, 56, 0.65) 0%, rgba(22, 24, 30, 0.55) 55%, transparent 88%)'
  },
  {
    primary: 'rgb(115, 45, 155)',
    secondary: 'rgb(68, 25, 95)',
    accent: 'rgb(185, 85, 235)',
    primaryHex: '#732d9b',
    secondaryHex: '#44195f',
    glowRgba: 'rgba(115, 45, 155, 0.78)',
    ambientRgba: 'rgba(115, 45, 155, 0.45)',
    deepRgba: 'rgba(115, 45, 155, 0.20)',
    gradientStyle: 'radial-gradient(circle at 50% 20%, rgba(115, 45, 155, 0.78) 0%, rgba(68, 25, 95, 0.5) 50%, transparent 85%)'
  },
  {
    primary: 'rgb(155, 80, 25)',
    secondary: 'rgb(95, 48, 14)',
    accent: 'rgb(235, 135, 45)',
    primaryHex: '#9b5019',
    secondaryHex: '#5f300e',
    glowRgba: 'rgba(155, 80, 25, 0.78)',
    ambientRgba: 'rgba(155, 80, 25, 0.45)',
    deepRgba: 'rgba(155, 80, 25, 0.20)',
    gradientStyle: 'radial-gradient(circle at 50% 20%, rgba(155, 80, 25, 0.78) 0%, rgba(95, 48, 14, 0.5) 50%, transparent 85%)'
  }
];

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h * 360, s * 100, l * 100];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h /= 360;
  s /= 100;
  l /= 100;
  let r: number, g: number, b: number;

  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

// Clamp colors to deep, rich cinematic brightness (preventing oversaturated or washed-out blinding tones)
function createCinematicPalette(dominantRgb: [number, number, number], secondaryRgb?: [number, number, number]): AtmospherePalette {
  const [h1, s1, l1] = rgbToHsl(dominantRgb[0], dominantRgb[1], dominantRgb[2]);
  
  // Clamp primary to cinematic ambient range with rich saturation (55-85%) and vibrant lightness (28-42%)
  const clampedS1 = Math.min(Math.max(s1, 55), 85);
  const clampedL1 = Math.min(Math.max(l1 || 32, 28), 42);
  const [pr, pg, pb] = hslToRgb(h1, clampedS1, clampedL1);

  // Derive secondary (analogous/complementary hue shifted by 25 deg, slightly deeper)
  let h2 = (h1 + 25) % 360;
  let s2 = clampedS1 * 0.85;
  if (secondaryRgb) {
    const [rawH2, rawS2] = rgbToHsl(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2]);
    if (Math.abs(rawH2 - h1) > 15) {
      h2 = rawH2;
      s2 = Math.min(Math.max(rawS2, 45), 75);
    }
  }
  const [sr, sg, sb] = hslToRgb(h2, s2, Math.max(clampedL1 - 8, 22));

  // Accent color (higher lightness for specular reflections)
  const [ar, ag, ab] = hslToRgb(h1, Math.min(clampedS1 + 10, 90), 52);

  const primary = `rgb(${pr}, ${pg}, ${pb})`;
  const secondary = `rgb(${sr}, ${sg}, ${sb})`;
  const accent = `rgb(${ar}, ${ag}, ${ab})`;
  const primaryHex = rgbToHex(pr, pg, pb);
  const secondaryHex = rgbToHex(sr, sg, sb);
  const glowRgba = `rgba(${pr}, ${pg}, ${pb}, 0.82)`;
  const ambientRgba = `rgba(${pr}, ${pg}, ${pb}, 0.48)`;
  const deepRgba = `rgba(${pr}, ${pg}, ${pb}, 0.22)`;

  const gradientStyle = `radial-gradient(circle at 50% 15%, rgba(${pr}, ${pg}, ${pb}, 0.80) 0%, rgba(${sr}, ${sg}, ${sb}, 0.50) 45%, transparent 85%)`;

  return {
    primary,
    secondary,
    accent,
    primaryHex,
    secondaryHex,
    glowRgba,
    ambientRgba,
    deepRgba,
    gradientStyle
  };
}

export function getFallbackPalette(seed: string | number = 'default'): AtmospherePalette {
  const str = String(seed);
  if (str === 'global_cinema' || str === 'default' || str === '') {
    return FALLBACK_PALETTES[2];
  }
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % FALLBACK_PALETTES.length;
  return FALLBACK_PALETTES[index];
}

/**
 * Extracts dominant atmosphere colors from an image URL using offscreen canvas sampling.
 * Highly optimized (48x48 pixel downscaling, ~1ms execution), cached, and resilient to CORS.
 */
export async function extractAtmospherePalette(imageUrl: string, cacheKey?: string): Promise<AtmospherePalette> {
  const key = cacheKey || imageUrl;
  if (!imageUrl) {
    return getFallbackPalette(key);
  }

  const cached = paletteCache.get(key);
  if (cached) {
    paletteCache.delete(key);
    paletteCache.set(key, cached);
    return cached;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    let settled = false;

    const cleanupImg = () => {
      img.onload = null;
      img.onerror = null;
      img.src = '';
    };

    // Fallback timer in case image hangs or CORS is blocked
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanupImg();
      const fallback = getFallbackPalette(key);
      paletteCache.set(key, fallback);
      resolve(fallback);
    }, 1200);

    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      let canvas: HTMLCanvasElement | null = null;
      try {
        canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          const fallback = getFallbackPalette(key);
          paletteCache.set(key, fallback);
          resolve(fallback);
          return;
        }

        // Downscale to 48x48 for ultra-fast sampling
        const width = 48;
        const height = 48;
        canvas.width = width;
        canvas.height = height;

        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;

        // Color quantization / binning (filter out extreme blacks & whites)
        const colorBuckets: { [bucketKey: string]: { r: number; g: number; b: number; count: number; sat: number } } = {};
        
        for (let i = 0; i < data.length; i += 16) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];

          if (a < 128) continue;

          const brightness = (r + g + b) / 3;
          if (brightness < 18 || brightness > 238) continue;

          const [, s] = rgbToHsl(r, g, b);
          if (s < 12) continue;

          const qR = Math.floor(r / 32) * 32;
          const qG = Math.floor(g / 32) * 32;
          const qB = Math.floor(b / 32) * 32;
          const bKey = `${qR},${qG},${qB}`;

          if (!colorBuckets[bKey]) {
            colorBuckets[bKey] = { r: qR, g: qG, b: qB, count: 1, sat: s };
          } else {
            colorBuckets[bKey].count += 1;
            colorBuckets[bKey].sat = Math.max(colorBuckets[bKey].sat, s);
          }
        }

        const sorted = Object.values(colorBuckets).sort((a, b) => {
          const scoreA = a.count * Math.pow(a.sat / 50, 1.3);
          const scoreB = b.count * Math.pow(b.sat / 50, 1.3);
          return scoreB - scoreA;
        });

        if (sorted.length > 0) {
          const dominant = sorted[0];
          const secondary = sorted.length > 1 ? sorted[1] : undefined;
          const palette = createCinematicPalette(
            [dominant.r, dominant.g, dominant.b],
            secondary ? [secondary.r, secondary.g, secondary.b] : undefined
          );

          if (paletteCache.size >= MAX_CACHE_SIZE) {
            const firstKey = paletteCache.keys().next().value;
            if (firstKey) paletteCache.delete(firstKey);
          }

          paletteCache.set(key, palette);
          resolve(palette);
        } else {
          const fallback = getFallbackPalette(key);
          paletteCache.set(key, fallback);
          resolve(fallback);
        }
      } catch {
        const fallback = getFallbackPalette(key);
        paletteCache.set(key, fallback);
        resolve(fallback);
      } finally {
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
          canvas = null;
        }
        cleanupImg();
      }
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      cleanupImg();
      const fallback = getFallbackPalette(key);
      paletteCache.set(key, fallback);
      resolve(fallback);
    };

    img.src = imageUrl;
  });
}
