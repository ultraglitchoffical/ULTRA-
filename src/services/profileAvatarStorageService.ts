// ULTRA+ Profile Avatar Storage & Validation Service
// Magic-byte file validation, canvas optimization, Supabase Storage uploads, and obsolete file cleanup.

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { UserProfile } from '../types/index';

export const PROFILE_AVATAR_BUCKET = 'profile-avatars';
export const MAX_AVATAR_INPUT_BYTES = 5 * 1024 * 1024; // 5 MB raw upload limit
export const MAX_AVATAR_DIMENSION_PX = 8000;
export const OUTPUT_AVATAR_DIMENSION_PX = 512;

export type AllowedAvatarMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface AvatarValidationResult {
  valid: boolean;
  detectedMime?: AllowedAvatarMime;
  error?: string;
}

export interface CropGeometry {
  stageSize: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  naturalWidth: number;
  naturalHeight: number;
}

export interface UploadedAvatarResult {
  url: string;
  storagePath: string | null;
  isRemote: boolean;
}

/**
 * Inspect actual binary magic bytes rather than trusting filename extensions or browser MIME labels alone.
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): AllowedAvatarMime | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" .... "WEBP"
  const isRiff =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46;
  const isWebp =
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;

  if (isRiff && isWebp) {
    return 'image/webp';
  }

  return null;
}

export async function validateAvatarImageFile(file: File): Promise<AvatarValidationResult> {
  if (!file) {
    return { valid: false, error: 'Please select an image file.' };
  }

  if (file.size === 0) {
    return { valid: false, error: 'The selected file is empty.' };
  }

  if (file.size > MAX_AVATAR_INPUT_BYTES) {
    return { valid: false, error: 'Image is too large. Maximum file size is 5 MB.' };
  }

  const allowedMimes: AllowedAvatarMime[] = ['image/jpeg', 'image/png', 'image/webp'];
  if (file.type && !allowedMimes.includes(file.type as AllowedAvatarMime)) {
    return { valid: false, error: 'Unsupported format. Please upload a JPEG, PNG, or WebP image.' };
  }

  try {
    const headerSlice = file.slice(0, 16);
    const buffer = await headerSlice.arrayBuffer();
    const detectedMime = detectImageMimeFromBytes(new Uint8Array(buffer));

    if (!detectedMime) {
      return {
        valid: false,
        error: 'File content is not a valid JPEG, PNG, or WebP image.'
      };
    }

    return { valid: true, detectedMime };
  } catch {
    return { valid: false, error: 'Unable to read the selected image file.' };
  }
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        reject(new Error('Image contains no valid pixel dimensions.'));
        return;
      }
      if (img.naturalWidth > MAX_AVATAR_DIMENSION_PX || img.naturalHeight > MAX_AVATAR_DIMENSION_PX) {
        reject(new Error(`Image dimensions exceed ${MAX_AVATAR_DIMENSION_PX}px limit.`));
        return;
      }
      resolve(img);
    };
    img.onerror = () => reject(new Error('Failed to decode image content.'));
    img.src = src;
  });
}

export function clampCropOffsets(
  geometry: Omit<CropGeometry, 'offsetX' | 'offsetY'> & { offsetX: number; offsetY: number }
): { offsetX: number; offsetY: number } {
  const { stageSize, zoom, naturalWidth, naturalHeight, offsetX, offsetY } = geometry;
  const baseScale = Math.max(stageSize / naturalWidth, stageSize / naturalHeight);
  const drawnWidth = naturalWidth * baseScale * zoom;
  const drawnHeight = naturalHeight * baseScale * zoom;

  const maxX = Math.max(0, (drawnWidth - stageSize) / 2);
  const maxY = Math.max(0, (drawnHeight - stageSize) / 2);

  return {
    offsetX: Math.min(maxX, Math.max(-maxX, offsetX)) || 0,
    offsetY: Math.min(maxY, Math.max(-maxY, offsetY)) || 0
  };
}

export async function renderCroppedAvatarBlob(
  img: HTMLImageElement,
  geometry: CropGeometry,
  outputSize: number = OUTPUT_AVATAR_DIMENSION_PX
): Promise<{ blob: Blob; dataUrl: string; mimeType: 'image/webp' | 'image/jpeg' }> {
  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize image processor.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#060709';
  ctx.fillRect(0, 0, outputSize, outputSize);

  const stageRatio = outputSize / geometry.stageSize;
  const baseScale = Math.max(
    geometry.stageSize / geometry.naturalWidth,
    geometry.stageSize / geometry.naturalHeight
  );
  const finalScale = baseScale * geometry.zoom * stageRatio;

  const drawWidth = geometry.naturalWidth * finalScale;
  const drawHeight = geometry.naturalHeight * finalScale;

  const clamped = clampCropOffsets(geometry);
  const dx = (outputSize - drawWidth) / 2 + clamped.offsetX * stageRatio;
  const dy = (outputSize - drawHeight) / 2 + clamped.offsetY * stageRatio;

  ctx.drawImage(img, dx, dy, drawWidth, drawHeight);

  // Prefer WebP for compact crisp avatars; fallback to JPEG if WebP encoding isn't supported
  const exportWithMime = (mime: 'image/webp' | 'image/jpeg', quality: number): Promise<Blob | null> =>
    new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), mime, quality));

  let blob = await exportWithMime('image/webp', 0.86);
  let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';

  if (!blob || blob.type !== 'image/webp') {
    blob = await exportWithMime('image/jpeg', 0.88);
    mimeType = 'image/jpeg';
  }

  if (!blob) {
    throw new Error('Failed to encode cropped avatar image.');
  }

  const dataUrl = canvas.toDataURL(mimeType, 0.86);
  return { blob, dataUrl, mimeType };
}

export function extractAvatarStoragePath(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  if (url.startsWith('data:')) return null;

  const marker = `/storage/v1/object/public/${PROFILE_AVATAR_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;

  const rawPath = url.slice(idx + marker.length).split('?')[0];
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath;
  }
}

export async function uploadProfileAvatarImage(params: {
  userId?: string | null;
  profileId?: string | null;
  blob: Blob;
  dataUrl: string;
  mimeType: 'image/webp' | 'image/jpeg';
}): Promise<UploadedAvatarResult> {
  const { userId, profileId, blob, dataUrl, mimeType } = params;

  if (!isSupabaseConfigured || !userId) {
    return { url: dataUrl, storagePath: null, isRemote: false };
  }

  const safeProfileId = (profileId || 'profile').replace(/[^a-zA-Z0-9_-]/g, '');
  const ext = mimeType === 'image/webp' ? 'webp' : 'jpg';
  const uniqueSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  // User-owned folder prefix enforces storage.objects RLS ownership
  const storagePath = `${userId}/${safeProfileId}_${uniqueSuffix}.${ext}`;

  try {
    const { error: uploadError } = await supabase.storage
      .from(PROFILE_AVATAR_BUCKET)
      .upload(storagePath, blob, {
        contentType: mimeType,
        cacheControl: '31536000',
        upsert: false
      });

    if (uploadError) {
      console.warn('[ProfileAvatarStorage] Falling back to local optimized image:', uploadError.message);
      return { url: dataUrl, storagePath: null, isRemote: false };
    }

    const { data: publicUrlData } = supabase.storage
      .from(PROFILE_AVATAR_BUCKET)
      .getPublicUrl(storagePath);

    if (publicUrlData?.publicUrl) {
      return {
        url: publicUrlData.publicUrl,
        storagePath,
        isRemote: true
      };
    }

    return { url: dataUrl, storagePath: null, isRemote: false };
  } catch (err) {
    console.warn('[ProfileAvatarStorage] Upload error, using optimized local fallback:', err);
    return { url: dataUrl, storagePath: null, isRemote: false };
  }
}

export async function cleanupObsoleteProfileAvatar(params: {
  obsoleteUrl?: string | null;
  userId?: string | null;
  remainingProfiles: UserProfile[];
}): Promise<void> {
  const { obsoleteUrl, userId, remainingProfiles } = params;
  if (!isSupabaseConfigured || !userId || !obsoleteUrl) return;

  const storagePath = extractAvatarStoragePath(obsoleteUrl);
  if (!storagePath) return;

  // Ownership check: only ever delete files inside this authenticated user's folder
  if (!storagePath.startsWith(`${userId}/`)) return;

  // Safety check: keep the file if any other profile on the account still points to it
  const stillReferenced = remainingProfiles.some(
    (p) => p.customAvatarUrl === obsoleteUrl || p.avatar === obsoleteUrl
  );
  if (stillReferenced) return;

  try {
    await supabase.storage.from(PROFILE_AVATAR_BUCKET).remove([storagePath]);
  } catch (err) {
    console.warn('[ProfileAvatarStorage] Non-fatal cleanup error:', err);
  }
}

export async function deleteProfileAvatarByUrl(
  obsoleteUrl?: string | null,
  userId?: string | null
): Promise<void> {
  if (!isSupabaseConfigured || !userId || !obsoleteUrl) return;
  const storagePath = extractAvatarStoragePath(obsoleteUrl);
  if (!storagePath) return;
  if (!storagePath.startsWith(`${userId}/`)) return;

  try {
    await supabase.storage.from(PROFILE_AVATAR_BUCKET).remove([storagePath]);
  } catch (err) {
    console.warn('[ProfileAvatarStorage] Non-fatal orphan cleanup error:', err);
  }
}

