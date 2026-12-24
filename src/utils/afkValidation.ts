// ULTRA+ AFK Mode — Untrusted Media & URL Validation Helpers
// Used by both browser upload UI and server-side community screensaver endpoints.

export const PERSONAL_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif'
] as const;

export const COMMUNITY_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif'
] as const;

export const COMMUNITY_VIDEO_MIME_TYPES = ['video/mp4', 'video/webm'] as const;

export const MAX_PERSONAL_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
export const MAX_PERSONAL_STORAGE_BYTES = 60 * 1024 * 1024; // 60 MB total in browser IndexedDB
export const MAX_COMMUNITY_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_COMMUNITY_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB

export const MIN_MEDIA_WIDTH = 640;
export const MIN_MEDIA_HEIGHT = 360;
export const MAX_MEDIA_WIDTH = 7680;
export const MAX_MEDIA_HEIGHT = 4320;

const SAFE_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|avif)(\?.*)?$/i;
const SAFE_VIDEO_EXTENSIONS = /\.(mp4|webm)(\?.*)?$/i;
const BLOCKED_EXTENSIONS = /\.(svg|html?|js|mjs|cjs|php|exe|sh|bat|cmd|zip|rar|jar|xml|swf)(\?.*)?$/i;

function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().trim();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  // IPv4 private / link-local ranges
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 0) return true;
  }
  return false;
}

export interface MediaUrlValidationResult {
  valid: boolean;
  sanitizedUrl?: string;
  error?: string;
}

/**
 * Validates an external community screensaver media URL.
 * Rejects javascript:, data:, blob:, SVG/HTML/executable files, and private/local network hosts.
 */
export function validateCommunityMediaUrl(
  rawUrl: string,
  mediaType: 'image' | 'video'
): MediaUrlValidationResult {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, error: 'A valid HTTPS media URL is required.' };
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length > 1000) {
    return { valid: false, error: 'URL exceeds the maximum allowed length.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only HTTPS media URLs are permitted.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Embedded credentials in URLs are not allowed.' };
  }

  if (isPrivateOrLocalHost(parsed.hostname)) {
    return { valid: false, error: 'Private or local network URLs are not allowed.' };
  }

  const pathname = parsed.pathname.toLowerCase();
  if (BLOCKED_EXTENSIONS.test(pathname)) {
    return { valid: false, error: 'Executable, script, HTML, and SVG files are strictly blocked.' };
  }

  if (mediaType === 'image' && !SAFE_IMAGE_EXTENSIONS.test(pathname)) {
    return {
      valid: false,
      error: 'Community image URLs must point directly to a JPG, PNG, WebP, or AVIF file.'
    };
  }

  if (mediaType === 'video' && !SAFE_VIDEO_EXTENSIONS.test(pathname)) {
    return {
      valid: false,
      error: 'Community video URLs must point directly to an MP4 or WebM file.'
    };
  }

  return { valid: true, sanitizedUrl: parsed.toString() };
}

export function validateMediaDimensions(
  width: number,
  height: number
): { valid: boolean; error?: string } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { valid: false, error: 'Could not verify image dimensions.' };
  }
  if (width < MIN_MEDIA_WIDTH || height < MIN_MEDIA_HEIGHT) {
    return {
      valid: false,
      error: `Image must be at least ${MIN_MEDIA_WIDTH}×${MIN_MEDIA_HEIGHT}px.`
    };
  }
  if (width > MAX_MEDIA_WIDTH || height > MAX_MEDIA_HEIGHT) {
    return {
      valid: false,
      error: `Image cannot exceed ${MAX_MEDIA_WIDTH}×${MAX_MEDIA_HEIGHT}px.`
    };
  }
  return { valid: true };
}

export function validatePersonalImageFile(
  file: File,
  currentTotalBytes = 0
): { valid: boolean; error?: string } {
  if (!file) return { valid: false, error: 'No file selected.' };
  if (!(PERSONAL_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return {
      valid: false,
      error: 'Unsupported format. Please upload a JPG, PNG, WebP, or AVIF image (SVG and scripts are blocked).'
    };
  }
  if (BLOCKED_EXTENSIONS.test(file.name)) {
    return { valid: false, error: 'Blocked file extension.' };
  }
  if (file.size <= 0 || file.size > MAX_PERSONAL_IMAGE_BYTES) {
    return {
      valid: false,
      error: `Image size must be under ${Math.round(MAX_PERSONAL_IMAGE_BYTES / (1024 * 1024))} MB.`
    };
  }
  if (currentTotalBytes + file.size > MAX_PERSONAL_STORAGE_BYTES) {
    return {
      valid: false,
      error: `Personal screensaver storage limit (${Math.round(MAX_PERSONAL_STORAGE_BYTES / (1024 * 1024))} MB) reached. Remove an image to add more.`
    };
  }
  return { valid: true };
}

export function sanitizePlainText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeTagList(input: unknown, maxTags = 6): string[] {
  const arr = Array.isArray(input)
    ? input
    : typeof input === 'string'
    ? input.split(',')
    : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of arr) {
    const clean = sanitizePlainText(raw, 24).toLowerCase().replace(/[^a-z0-9\- ]/g, '').trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= maxTags) break;
  }
  return out;
}
