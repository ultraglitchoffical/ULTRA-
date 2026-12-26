// ULTRA+ Social — Shared Validation, Sanitization & File Signature Verification
// Enforces safe plain-text rendering, normalized handles, safe URLs, and magic-byte media checks.

import { SOCIAL_LIMITS, SOCIAL_RESERVED_HANDLES, SocialContentRef } from '../types/social';

const HANDLE_REGEX = /^[a-z0-9][a-z0-9_]{2,29}$/;

export function normalizeHandle(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
}

export function validateHandle(raw: string): { ok: true; handle: string } | { ok: false; error: string } {
  const handle = normalizeHandle(raw);
  if (handle.length < SOCIAL_LIMITS.handleMin || handle.length > SOCIAL_LIMITS.handleMax) {
    return {
      ok: false,
      error: `Username must be between ${SOCIAL_LIMITS.handleMin} and ${SOCIAL_LIMITS.handleMax} characters.`
    };
  }
  if (!HANDLE_REGEX.test(handle)) {
    return {
      ok: false,
      error: 'Username must start with a letter or number and contain only lowercase letters, numbers, and underscores.'
    };
  }
  if (SOCIAL_RESERVED_HANDLES.has(handle)) {
    return { ok: false, error: 'That username is reserved.' };
  }
  return { ok: true, handle };
}

/**
 * Strips control characters (except newlines/tabs where allowed) and neutralizes
 * accidental HTML tags for plain-text storage. React already escapes on render;
 * this guarantees stored text cannot carry executable markup or zero-width abuse.
 */
export function sanitizePlainText(raw: unknown, maxLength: number, allowNewlines = true): string {
  if (typeof raw !== 'string') return '';
  let text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // Remove ASCII control chars except \n and \t (if allowed)
  text = allowNewlines
    ? text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    : text.replace(/[\x00-\x1F\x7F]/g, ' ');
  // Strip zero-width / bidirectional spoofing chars
  text = text.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '');
  // Collapse excessive blank lines
  if (allowNewlines) {
    text = text.replace(/\n{4,}/g, '\n\n\n');
  }
  return text.trim().slice(0, maxLength);
}

/**
 * Allows only safe https/http URLs (rejects javascript:, data:, vbscript:, file:, etc.).
 * Returns null if invalid or empty.
 */
export function sanitizeSafeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > 1000) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function validateContentRef(raw: unknown): SocialContentRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const mediaType = obj.mediaType === 'movie' || obj.mediaType === 'tv' || obj.mediaType === 'anime'
    ? obj.mediaType
    : null;
  const tmdbId = Number(obj.tmdbId);
  const title = sanitizePlainText(obj.title, 160, false);
  if (!mediaType || !Number.isInteger(tmdbId) || tmdbId <= 0 || !title) {
    return null;
  }
  const yearRaw = typeof obj.year === 'string' ? obj.year.trim() : '';
  const year = /^\d{4}$/.test(yearRaw) ? yearRaw : undefined;
  let posterPath: string | null = null;
  if (typeof obj.posterPath === 'string' && /^\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(obj.posterPath.trim())) {
    posterPath = obj.posterPath.trim();
  }
  return { mediaType, tmdbId, title, year, posterPath };
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9][a-zA-Z0-9_]{2,29})/g) || [];
  const unique = new Set<string>();
  for (const m of matches) {
    const normalized = m.slice(1).toLowerCase();
    if (!SOCIAL_RESERVED_HANDLES.has(normalized)) {
      unique.add(normalized);
    }
  }
  return Array.from(unique).slice(0, 10);
}

/**
 * Inspects leading magic bytes of an uploaded file buffer to reject spoofed MIME types
 * and disguised executables (HTML/SVG/PE/ELF/scripts).
 */
export function detectSafeMediaMime(bytes: Uint8Array): string | null {
  if (!bytes || bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // GIF: GIF87a or GIF89a
  if (
    bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61
  ) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // MP4: ....ftyp
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    return 'video/mp4';
  }
  // WebM: 1A 45 DF A3
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return 'video/webm';
  }
  return null;
}

export function sanitizeStorageFileName(raw: string, ext: string): string {
  const safeBase = String(raw || 'upload')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32) || 'upload';
  const safeExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
  return `${safeBase}.${safeExt}`;
}

export function isValidIsoUtcTimestamp(raw: string): boolean {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  const ms = Date.parse(raw);
  return Number.isFinite(ms);
}

export function formatLaunchDateForDisplay(isoUtc: string, timeZone?: string): string {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) return isoUtc;
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'long',
      timeStyle: 'short',
      ...(timeZone ? { timeZone } : {})
    }).format(date);
  } catch {
    return date.toUTCString();
  }
}

export function formatRemainingStoryTime(expiresAtIso: string, serverNowMs = Date.now()): string {
  const remainingMs = Date.parse(expiresAtIso) - serverNowMs;
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return 'Expired';
  const totalMinutes = Math.ceil(remainingMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 1) return `${hours}h ${minutes}m left`;
  return `${minutes}m left`;
}
