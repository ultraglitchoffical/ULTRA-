// ULTRA+ Custom Emoji Ecosystem Service
// Real Supabase-backed storage & database CRUD with binary magic-byte, size & dimension validation.
// No mock/fabricated emoji packs — returns honest empty/unavailable states if migration isn't applied yet.

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { CustomEmojiItem, EmojiPackRecord } from '../types/watchParty';

export const EMOJI_MAX_STATIC_BYTES = 256 * 1024; // 256 KB
export const EMOJI_MAX_ANIMATED_BYTES = 512 * 1024; // 512 KB
export const EMOJI_MAX_DIMENSION = 256;
export const EMOJI_MIN_DIMENSION = 16;

const EMOJI_RECENT_KEY = 'ultra_wp_recent_emojis_v2';
const EMOJI_FAV_KEY = 'ultra_wp_fav_emojis_v2';

export type EmojiSortOption = 'popular' | 'recent' | 'trending' | 'favorites' | 'recommended';

export interface ValidatedEmojiAsset {
  file: File;
  mimeType: 'image/png' | 'image/webp' | 'image/gif';
  extension: 'png' | 'webp' | 'gif';
  width: number;
  height: number;
  isAnimated: boolean;
}

export function normalizeShortcode(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

function detectImageSignature(bytes: Uint8Array): {
  mimeType: 'image/png' | 'image/webp' | 'image/gif';
  extension: 'png' | 'webp' | 'gif';
  isAnimated: boolean;
} | null {
  if (bytes.length < 12) return null;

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
    return { mimeType: 'image/png', extension: 'png', isAnimated: false };
  }

  // GIF: GIF87a or GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return { mimeType: 'image/gif', extension: 'gif', isAnimated: true };
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    // Check VP8X animation flag (chunk byte 20 bit 1)
    let isAnimated = false;
    if (
      bytes.length > 20 &&
      bytes[12] === 0x56 &&
      bytes[13] === 0x50 &&
      bytes[14] === 0x38 &&
      bytes[15] === 0x58
    ) {
      isAnimated = (bytes[20] & 0x02) !== 0;
    }
    return { mimeType: 'image/webp', extension: 'webp', isAnimated };
  }

  return null;
}

async function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dims = { width: img.naturalWidth, height: img.naturalHeight };
      URL.revokeObjectURL(objectUrl);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image file.'));
    };
    img.src = objectUrl;
  });
}

export async function validateEmojiFile(file: File): Promise<ValidatedEmojiAsset> {
  if (!file) throw new Error('Select an image file first.');
  if (file.size === 0) throw new Error('Selected file is empty.');
  if (file.size > EMOJI_MAX_ANIMATED_BYTES) {
    throw new Error('Emoji file must be 512 KB or smaller.');
  }

  const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const detected = detectImageSignature(head);
  if (!detected) {
    throw new Error('Unsupported file format. Only valid PNG, WebP, and GIF images are allowed.');
  }

  if (!detected.isAnimated && file.size > EMOJI_MAX_STATIC_BYTES) {
    throw new Error('Static PNG/WebP emojis must be 256 KB or smaller.');
  }

  const { width, height } = await readImageDimensions(file);
  if (width < EMOJI_MIN_DIMENSION || height < EMOJI_MIN_DIMENSION) {
    throw new Error(`Emoji dimensions must be at least ${EMOJI_MIN_DIMENSION}×${EMOJI_MIN_DIMENSION}px.`);
  }
  if (width > EMOJI_MAX_DIMENSION || height > EMOJI_MAX_DIMENSION) {
    throw new Error(`Emoji dimensions must be ${EMOJI_MAX_DIMENSION}×${EMOJI_MAX_DIMENSION}px or smaller.`);
  }

  return {
    file,
    mimeType: detected.mimeType,
    extension: detected.extension,
    width,
    height,
    isAnimated: detected.isAnimated
  };
}

function mapEmojiRow(row: any): CustomEmojiItem {
  return {
    id: row.id,
    packId: row.pack_id,
    ownerId: row.owner_id,
    shortcode: row.shortcode,
    name: row.name,
    storagePath: row.storage_path,
    assetUrl: row.asset_url,
    mimeType: row.mime_type,
    width: Number(row.width || 128),
    height: Number(row.height || 128),
    fileSizeBytes: Number(row.file_size_bytes || 0),
    isAnimated: Boolean(row.is_animated),
    sortOrder: Number(row.sort_order || 0),
    createdAt: row.created_at
  };
}

function mapPackRow(row: any, installedSet: Set<string>, favoriteSet: Set<string>): EmojiPackRecord {
  const emojis = Array.isArray(row.custom_emojis)
    ? row.custom_emojis
        .filter((e: any) => e && e.status !== 'removed')
        .map(mapEmojiRow)
        .sort((a: CustomEmojiItem, b: CustomEmojiItem) => a.sortOrder - b.sortOrder)
    : [];
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerName: row.owner_name || undefined,
    profileId: row.profile_id ?? null,
    name: row.name,
    description: row.description || '',
    thumbnailUrl: row.thumbnail_url || emojis[0]?.assetUrl || null,
    visibility: row.visibility === 'public' ? 'public' : 'private',
    status: row.status === 'published' ? 'published' : row.status === 'removed' ? 'removed' : 'draft',
    installsCount: Number(row.installs_count || 0),
    favoritesCount: Number(row.favorites_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    emojis,
    isInstalled: installedSet.has(row.id),
    isFavorited: favoriteSet.has(row.id)
  };
}

export interface RecentEmojiEntry {
  kind: 'unicode' | 'custom';
  value: string; // unicode char or shortcode
  id?: string;
  name?: string;
  url?: string;
  isAnimated?: boolean;
}

class CustomEmojiService {
  getRecentEmojis(): RecentEmojiEntry[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(EMOJI_RECENT_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 24) : [];
    } catch {
      return [];
    }
  }

  recordRecentEmoji(entry: RecentEmojiEntry): void {
    if (typeof window === 'undefined') return;
    try {
      const key = entry.kind === 'custom' ? `c:${entry.id || entry.value}` : `u:${entry.value}`;
      const existing = this.getRecentEmojis().filter(
        (e) => (e.kind === 'custom' ? `c:${e.id || e.value}` : `u:${e.value}`) !== key
      );
      localStorage.setItem(EMOJI_RECENT_KEY, JSON.stringify([entry, ...existing].slice(0, 24)));
    } catch {
      // ignore storage errors
    }
  }

  getFavoriteUnicodeEmojis(): string[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(EMOJI_FAV_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
    } catch {
      return [];
    }
  }

  toggleFavoriteUnicodeEmoji(emoji: string): string[] {
    const current = this.getFavoriteUnicodeEmojis();
    const next = current.includes(emoji) ? current.filter((x) => x !== emoji) : [emoji, ...current].slice(0, 40);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(EMOJI_FAV_KEY, JSON.stringify(next));
      } catch {}
    }
    return next;
  }

  private async getUserRelations(userId?: string): Promise<{ installed: Set<string>; favorites: Set<string> }> {
    const installed = new Set<string>();
    const favorites = new Set<string>();
    if (!isSupabaseConfigured || !userId) return { installed, favorites };

    const [instRes, favRes] = await Promise.all([
      supabase.from('emoji_pack_installs').select('pack_id').eq('user_id', userId),
      supabase.from('emoji_pack_favorites').select('pack_id').eq('user_id', userId)
    ]);

    if (Array.isArray(instRes.data)) instRes.data.forEach((r: any) => installed.add(r.pack_id));
    if (Array.isArray(favRes.data)) favRes.data.forEach((r: any) => favorites.add(r.pack_id));
    return { installed, favorites };
  }

  async listLibrary(): Promise<{
    available: boolean;
    myPacks: EmojiPackRecord[];
    installedPacks: EmojiPackRecord[];
    error?: string;
  }> {
    if (!isSupabaseConfigured) {
      return { available: false, myPacks: [], installedPacks: [], error: 'Supabase is not configured.' };
    }
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const userId = userRes?.user?.id;
      if (!userId) {
        return { available: true, myPacks: [], installedPacks: [] };
      }

      const { installed, favorites } = await this.getUserRelations(userId);
      const myRes = await supabase
        .from('emoji_packs')
        .select('*, custom_emojis(*)')
        .eq('owner_id', userId)
        .neq('status', 'removed')
        .order('updated_at', { ascending: false });

      if (myRes.error) {
        return { available: false, myPacks: [], installedPacks: [], error: myRes.error.message };
      }

      const myPacks = (myRes.data || []).map((row) => mapPackRow(row, installed, favorites));
      let installedPacks: EmojiPackRecord[] = [];
      const installedIds = Array.from(installed).filter((id) => !myPacks.some((p) => p.id === id));
      if (installedIds.length > 0) {
        const instRes = await supabase
          .from('emoji_packs')
          .select('*, custom_emojis(*)')
          .in('id', installedIds)
          .eq('visibility', 'public')
          .eq('status', 'published');
        if (!instRes.error && instRes.data) {
          installedPacks = instRes.data.map((row) => mapPackRow(row, installed, favorites));
        }
      }

      return { available: true, myPacks, installedPacks };
    } catch (err: any) {
      return { available: false, myPacks: [], installedPacks: [], error: err?.message || 'Unable to load emoji library.' };
    }
  }

  async listPublicPacks(options?: {
    search?: string;
    sort?: EmojiSortOption;
  }): Promise<{ available: boolean; packs: EmojiPackRecord[]; error?: string }> {
    if (!isSupabaseConfigured) {
      return { available: false, packs: [], error: 'Supabase is not configured.' };
    }
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const { installed, favorites } = await this.getUserRelations(userRes?.user?.id);

      let query = supabase
        .from('emoji_packs')
        .select('*, custom_emojis(*)')
        .eq('visibility', 'public')
        .eq('status', 'published')
        .limit(40);

      const q = (options?.search || '').trim();
      if (q) {
        const safe = q.replace(/[,()%_]/g, '');
        if (safe) query = query.or(`name.ilike.%${safe}%,description.ilike.%${safe}%`);
      }

      switch (options?.sort) {
        case 'recent':
          query = query.order('created_at', { ascending: false });
          break;
        case 'favorites':
          query = query.order('favorites_count', { ascending: false });
          break;
        case 'trending':
          query = query.order('favorites_count', { ascending: false }).order('created_at', { ascending: false });
          break;
        case 'recommended':
          query = query.order('installs_count', { ascending: false }).order('favorites_count', { ascending: false });
          break;
        default:
          query = query.order('installs_count', { ascending: false });
          break;
      }

      const res = await query;
      if (res.error) {
        return { available: false, packs: [], error: res.error.message };
      }

      return {
        available: true,
        packs: (res.data || []).map((row) => mapPackRow(row, installed, favorites))
      };
    } catch (err: any) {
      return { available: false, packs: [], error: err?.message || 'Unable to load community packs.' };
    }
  }

  async createPack(input: {
    name: string;
    description?: string;
    visibility: 'private' | 'public';
    status: 'draft' | 'published';
    ownerName?: string;
    profileId?: string;
  }): Promise<EmojiPackRecord> {
    const { data: userRes } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (!user) throw new Error('Sign in to create custom emoji packs.');

    const cleanName = input.name.trim().slice(0, 60);
    if (cleanName.length < 2) throw new Error('Pack name must be at least 2 characters.');

    const res = await supabase
      .from('emoji_packs')
      .insert({
        owner_id: user.id,
        profile_id: input.profileId || null,
        owner_name: (input.ownerName || user.email?.split('@')[0] || 'Creator').slice(0, 48),
        name: cleanName,
        description: (input.description || '').trim().slice(0, 300),
        visibility: input.visibility,
        status: input.status
      })
      .select('*, custom_emojis(*)')
      .single();

    if (res.error || !res.data) {
      throw new Error(res.error?.message || 'Could not create emoji pack.');
    }
    return mapPackRow(res.data, new Set(), new Set());
  }

  async updatePack(
    packId: string,
    updates: { name?: string; description?: string; visibility?: 'private' | 'public'; status?: 'draft' | 'published' }
  ): Promise<void> {
    const payload: Record<string, any> = { updated_at: new Date().toISOString() };
    if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 60);
    if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 300);
    if (updates.visibility) payload.visibility = updates.visibility;
    if (updates.status) payload.status = updates.status;

    const res = await supabase.from('emoji_packs').update(payload).eq('id', packId);
    if (res.error) throw new Error(res.error.message);
  }

  async deletePack(packId: string): Promise<void> {
    const res = await supabase.from('emoji_packs').delete().eq('id', packId);
    if (res.error) throw new Error(res.error.message);
  }

  async uploadEmoji(input: {
    packId: string;
    file: File;
    name: string;
    shortcode: string;
    sortOrder?: number;
  }): Promise<CustomEmojiItem> {
    const { data: userRes } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (!user) throw new Error('Sign in to upload custom emojis.');

    const cleanCode = normalizeShortcode(input.shortcode || input.name);
    if (cleanCode.length < 2) {
      throw new Error('Shortcode must contain at least 2 letters or numbers.');
    }
    const cleanName = input.name.trim().slice(0, 48) || cleanCode;
    const validated = await validateEmojiFile(input.file);

    const path = `${user.id}/${input.packId}/${cleanCode}_${Date.now()}.${validated.extension}`;
    const uploadRes = await supabase.storage.from('custom-emojis').upload(path, validated.file, {
      contentType: validated.mimeType,
      upsert: false
    });
    if (uploadRes.error) {
      throw new Error(uploadRes.error.message || 'Storage upload failed.');
    }

    const { data: pubData } = supabase.storage.from('custom-emojis').getPublicUrl(path);
    const assetUrl = pubData.publicUrl;

    const dbRes = await supabase
      .from('custom_emojis')
      .insert({
        pack_id: input.packId,
        owner_id: user.id,
        shortcode: cleanCode,
        name: cleanName,
        storage_path: path,
        asset_url: assetUrl,
        mime_type: validated.mimeType,
        width: validated.width,
        height: validated.height,
        file_size_bytes: validated.file.size,
        is_animated: validated.isAnimated,
        sort_order: input.sortOrder ?? 0
      })
      .select()
      .single();

    if (dbRes.error || !dbRes.data) {
      // Clean up orphaned file if DB insert failed
      await supabase.storage.from('custom-emojis').remove([path]).catch(() => {});
      throw new Error(dbRes.error?.message || 'Could not save emoji metadata.');
    }

    return mapEmojiRow(dbRes.data);
  }

  async deleteEmoji(emoji: CustomEmojiItem): Promise<void> {
    const dbRes = await supabase.from('custom_emojis').delete().eq('id', emoji.id);
    if (dbRes.error) throw new Error(dbRes.error.message);
    if (emoji.storagePath) {
      await supabase.storage.from('custom-emojis').remove([emoji.storagePath]).catch(() => {});
    }
  }

  async toggleInstallPack(packId: string, currentlyInstalled: boolean): Promise<boolean> {
    const { data: userRes } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (!user) throw new Error('Sign in to install emoji packs.');

    if (currentlyInstalled) {
      const res = await supabase
        .from('emoji_pack_installs')
        .delete()
        .eq('user_id', user.id)
        .eq('pack_id', packId);
      if (res.error) throw new Error(res.error.message);
      return false;
    } else {
      const res = await supabase
        .from('emoji_pack_installs')
        .insert({ user_id: user.id, pack_id: packId });
      if (res.error) throw new Error(res.error.message);
      return true;
    }
  }

  async toggleFavoritePack(packId: string, currentlyFavorited: boolean): Promise<boolean> {
    const { data: userRes } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (!user) throw new Error('Sign in to favourite emoji packs.');

    if (currentlyFavorited) {
      const res = await supabase
        .from('emoji_pack_favorites')
        .delete()
        .eq('user_id', user.id)
        .eq('pack_id', packId);
      if (res.error) throw new Error(res.error.message);
      return false;
    } else {
      const res = await supabase
        .from('emoji_pack_favorites')
        .insert({ user_id: user.id, pack_id: packId });
      if (res.error) throw new Error(res.error.message);
      return true;
    }
  }

  async reportPack(input: { packId: string; emojiId?: string; reason: string; details?: string }): Promise<void> {
    const { data: userRes } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (!user) throw new Error('Sign in to submit a report.');

    const res = await supabase.from('emoji_reports').insert({
      reporter_id: user.id,
      pack_id: input.packId,
      emoji_id: input.emojiId || null,
      reason: input.reason.trim().slice(0, 160),
      details: input.details?.trim().slice(0, 500) || null
    });
    if (res.error) throw new Error(res.error.message);
  }
}

export const customEmojiService = new CustomEmojiService();
