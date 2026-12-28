// ULTRA+ Community Soundboards Service
// Real Supabase CRUD, binary audio signature & duration validation, safe volume playback manager.
// Never autoplays on room entry. No fake soundboard items.

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { SoundboardRecord, SoundboardSoundItem } from '../types/watchParty';

export const SOUNDBOARD_MAX_AUDIO_BYTES = 2 * 1024 * 1024; // 2 MB
export const SOUNDBOARD_MAX_DURATION_MS = 15_000; // 15 seconds

const RECENT_SOUNDS_KEY = 'ultra_wp_recent_sounds_v2';

export interface ValidatedAudioAsset {
  file: File;
  mimeType: 'audio/mpeg' | 'audio/wav' | 'audio/ogg' | 'audio/webm' | 'audio/mp4';
  extension: 'mp3' | 'wav' | 'ogg' | 'webm' | 'm4a';
  durationMs: number;
}

function detectAudioSignature(bytes: Uint8Array): {
  mimeType: 'audio/mpeg' | 'audio/wav' | 'audio/ogg' | 'audio/webm' | 'audio/mp4';
  extension: 'mp3' | 'wav' | 'ogg' | 'webm' | 'm4a';
} | null {
  if (bytes.length < 12) return null;

  // MP3 ID3 tag
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    return { mimeType: 'audio/mpeg', extension: 'mp3' };
  }
  // MP3 frame sync (FF FB / FF F3 / FF F2)
  if (bytes[0] === 0xff && (bytes[1] === 0xfb || bytes[1] === 0xf3 || bytes[1] === 0xf2)) {
    return { mimeType: 'audio/mpeg', extension: 'mp3' };
  }
  // WAV: RIFF....WAVE
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45
  ) {
    return { mimeType: 'audio/wav', extension: 'wav' };
  }
  // OGG: OggS
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
    return { mimeType: 'audio/ogg', extension: 'ogg' };
  }
  // WebM: 1A 45 DF A3
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return { mimeType: 'audio/webm', extension: 'webm' };
  }
  // M4A/MP4: ....ftyp
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    return { mimeType: 'audio/mp4', extension: 'm4a' };
  }

  return null;
}

async function measureAudioDurationMs(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    const cleanup = () => {
      audio.src = '';
      URL.revokeObjectURL(objectUrl);
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Timed out reading audio metadata.'));
    }, 6000);

    audio.onloadedmetadata = () => {
      clearTimeout(timer);
      const sec = Number(audio.duration);
      cleanup();
      if (!Number.isFinite(sec) || sec <= 0) {
        reject(new Error('Could not determine audio duration.'));
        return;
      }
      resolve(Math.round(sec * 1000));
    };
    audio.onerror = () => {
      clearTimeout(timer);
      cleanup();
      reject(new Error('Unsupported or corrupted audio file.'));
    };
    audio.src = objectUrl;
  });
}

export async function validateAudioFile(file: File): Promise<ValidatedAudioAsset> {
  if (!file) throw new Error('Select an audio clip first.');
  if (file.size === 0) throw new Error('Selected file is empty.');
  if (file.size > SOUNDBOARD_MAX_AUDIO_BYTES) {
    throw new Error('Audio clip must be 2 MB or smaller.');
  }

  const head = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  const detected = detectAudioSignature(head);
  if (!detected) {
    throw new Error('Unsupported format. Upload valid MP3, WAV, OGG, WebM, or M4A audio.');
  }

  const durationMs = await measureAudioDurationMs(file);
  if (durationMs > SOUNDBOARD_MAX_DURATION_MS) {
    throw new Error('Soundboard clips must be 15 seconds or shorter.');
  }

  return {
    file,
    mimeType: detected.mimeType,
    extension: detected.extension,
    durationMs
  };
}

function mapSoundRow(row: any): SoundboardSoundItem {
  return {
    id: row.id,
    soundboardId: row.soundboard_id,
    ownerId: row.owner_id,
    name: row.name,
    category: row.category || 'Reactions',
    storagePath: row.storage_path,
    audioUrl: row.audio_url,
    mimeType: row.mime_type,
    durationMs: Number(row.duration_ms || 0),
    fileSizeBytes: Number(row.file_size_bytes || 0),
    sortOrder: Number(row.sort_order || 0),
    createdAt: row.created_at
  };
}

function mapBoardRow(row: any, favoriteSet: Set<string>): SoundboardRecord {
  const sounds = Array.isArray(row.soundboard_sounds)
    ? row.soundboard_sounds
        .filter((s: any) => s && s.status !== 'removed')
        .map(mapSoundRow)
        .sort((a: SoundboardSoundItem, b: SoundboardSoundItem) => a.sortOrder - b.sortOrder)
    : [];
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerName: row.owner_name || undefined,
    profileId: row.profile_id ?? null,
    name: row.name,
    description: row.description || '',
    artworkUrl: row.artwork_url || null,
    visibility: row.visibility === 'public' ? 'public' : 'private',
    status: row.status === 'published' ? 'published' : row.status === 'removed' ? 'removed' : 'draft',
    favoritesCount: Number(row.favorites_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    sounds,
    isFavorited: favoriteSet.has(row.id)
  };
}

export class SoundboardAudioManager {
  private activeAudio: HTMLAudioElement | null = null;
  private activeSoundId: string | null = null;
  private listeners: Set<(soundId: string | null) => void> = new Set();

  subscribe(cb: (soundId: string | null) => void): () => void {
    this.listeners.add(cb);
    cb(this.activeSoundId);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private notify() {
    this.listeners.forEach((cb) => cb(this.activeSoundId));
  }

  stop(): void {
    if (this.activeAudio) {
      this.activeAudio.pause();
      this.activeAudio.src = '';
      this.activeAudio = null;
    }
    this.activeSoundId = null;
    this.notify();
  }

  async play(soundId: string, url: string, options: { volume: number; muted: boolean }): Promise<void> {
    if (options.muted || options.volume <= 0) return;
    if (!url || !(url.startsWith('https://') || url.startsWith('http://localhost') || url.startsWith('http://127.0.0.1'))) {
      throw new Error('Invalid audio URL.');
    }

    // Duplicate-playback guard: restart cleanly if same sound or stop previous clip
    this.stop();

    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'auto';
    audio.volume = Math.min(1, Math.max(0, options.volume));
    audio.src = url;

    this.activeAudio = audio;
    this.activeSoundId = soundId;
    this.notify();

    audio.onended = () => {
      if (this.activeAudio === audio) {
        this.activeAudio = null;
        this.activeSoundId = null;
        this.notify();
      }
    };
    audio.onerror = () => {
      if (this.activeAudio === audio) {
        this.activeAudio = null;
        this.activeSoundId = null;
        this.notify();
      }
    };

    try {
      await audio.play();
    } catch (err) {
      if (this.activeAudio === audio) {
        this.activeAudio = null;
        this.activeSoundId = null;
        this.notify();
      }
      throw err;
    }
  }
}

export const soundboardAudioManager = new SoundboardAudioManager();

class SoundboardService {
  getRecentSounds(): SoundboardSoundItem[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(RECENT_SOUNDS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 16) : [];
    } catch {
      return [];
    }
  }

  recordRecentSound(sound: SoundboardSoundItem): void {
    if (typeof window === 'undefined') return;
    try {
      const filtered = this.getRecentSounds().filter((s) => s.id !== sound.id);
      localStorage.setItem(RECENT_SOUNDS_KEY, JSON.stringify([sound, ...filtered].slice(0, 16)));
    } catch {}
  }

  private async getFavoriteIds(userId?: string): Promise<Set<string>> {
    const set = new Set<string>();
    if (!isSupabaseConfigured || !userId) return set;
    const res = await supabase.from('soundboard_favorites').select('soundboard_id').eq('user_id', userId);
    if (Array.isArray(res.data)) res.data.forEach((r: any) => set.add(r.soundboard_id));
    return set;
  }

  async listBoards(options?: { search?: string }): Promise<{
    available: boolean;
    myBoards: SoundboardRecord[];
    publicBoards: SoundboardRecord[];
    error?: string;
  }> {
    if (!isSupabaseConfigured) {
      return { available: false, myBoards: [], publicBoards: [], error: 'Supabase is not configured.' };
    }
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const userId = userRes?.user?.id;
      const favs = await this.getFavoriteIds(userId);

      const myPromise = userId
        ? supabase
            .from('soundboards')
            .select('*, soundboard_sounds(*)')
            .eq('owner_id', userId)
            .neq('status', 'removed')
            .order('updated_at', { ascending: false })
        : Promise.resolve({ data: [], error: null } as any);

      let pubQuery = supabase
        .from('soundboards')
        .select('*, soundboard_sounds(*)')
        .eq('visibility', 'public')
        .eq('status', 'published')
        .order('favorites_count', { ascending: false })
        .limit(40);

      const q = (options?.search || '').trim();
      if (q) {
        const safe = q.replace(/[,()%_]/g, '');
        if (safe) pubQuery = pubQuery.or(`name.ilike.%${safe}%,description.ilike.%${safe}%`);
      }

      const [myRes, pubRes] = await Promise.all([myPromise, pubQuery]);
      if (pubRes.error) {
        return { available: false, myBoards: [], publicBoards: [], error: pubRes.error.message };
      }

      return {
        available: true,
        myBoards: (myRes.data || []).map((r: any) => mapBoardRow(r, favs)),
        publicBoards: (pubRes.data || []).map((r: any) => mapBoardRow(r, favs))
      };
    } catch (err: any) {
      return { available: false, myBoards: [], publicBoards: [], error: err?.message || 'Unable to load soundboards.' };
    }
  }

  async createSoundboard(input: {
    name: string;
    description?: string;
    visibility: 'private' | 'public';
    status: 'draft' | 'published';
    ownerName?: string;
    profileId?: string;
  }): Promise<SoundboardRecord> {
    const { data: userRes } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (!user) throw new Error('Sign in to create a soundboard.');

    const cleanName = input.name.trim().slice(0, 60);
    if (cleanName.length < 2) throw new Error('Soundboard name must be at least 2 characters.');

    const res = await supabase
      .from('soundboards')
      .insert({
        owner_id: user.id,
        profile_id: input.profileId || null,
        owner_name: (input.ownerName || user.email?.split('@')[0] || 'Creator').slice(0, 48),
        name: cleanName,
        description: (input.description || '').trim().slice(0, 300),
        visibility: input.visibility,
        status: input.status
      })
      .select('*, soundboard_sounds(*)')
      .single();

    if (res.error || !res.data) throw new Error(res.error?.message || 'Could not create soundboard.');
    return mapBoardRow(res.data, new Set());
  }

  async updateSoundboard(
    id: string,
    updates: { name?: string; description?: string; visibility?: 'private' | 'public'; status?: 'draft' | 'published' }
  ): Promise<void> {
    const payload: Record<string, any> = { updated_at: new Date().toISOString() };
    if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 60);
    if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 300);
    if (updates.visibility) payload.visibility = updates.visibility;
    if (updates.status) payload.status = updates.status;

    const res = await supabase.from('soundboards').update(payload).eq('id', id);
    if (res.error) throw new Error(res.error.message);
  }

  async deleteSoundboard(id: string): Promise<void> {
    const res = await supabase.from('soundboards').delete().eq('id', id);
    if (res.error) throw new Error(res.error.message);
  }

  async uploadSound(input: {
    soundboardId: string;
    file: File;
    name: string;
    category: string;
    sortOrder?: number;
  }): Promise<SoundboardSoundItem> {
    const { data: userRes } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (!user) throw new Error('Sign in to upload sound clips.');

    const cleanName = input.name.trim().slice(0, 48);
    if (!cleanName) throw new Error('Enter a sound name.');
    const cleanCat = (input.category || 'Reactions').trim().slice(0, 32);

    const validated = await validateAudioFile(input.file);
    const path = `${user.id}/${input.soundboardId}/${Date.now()}.${validated.extension}`;
    const upRes = await supabase.storage.from('soundboards').upload(path, validated.file, {
      contentType: validated.mimeType,
      upsert: false
    });
    if (upRes.error) throw new Error(upRes.error.message || 'Audio upload failed.');

    const { data: pubData } = supabase.storage.from('soundboards').getPublicUrl(path);
    const dbRes = await supabase
      .from('soundboard_sounds')
      .insert({
        soundboard_id: input.soundboardId,
        owner_id: user.id,
        name: cleanName,
        category: cleanCat,
        storage_path: path,
        audio_url: pubData.publicUrl,
        mime_type: validated.mimeType,
        duration_ms: validated.durationMs,
        file_size_bytes: validated.file.size,
        sort_order: input.sortOrder ?? 0
      })
      .select()
      .single();

    if (dbRes.error || !dbRes.data) {
      await supabase.storage.from('soundboards').remove([path]).catch(() => {});
      throw new Error(dbRes.error?.message || 'Could not save sound metadata.');
    }

    return mapSoundRow(dbRes.data);
  }

  async deleteSound(sound: SoundboardSoundItem): Promise<void> {
    const res = await supabase.from('soundboard_sounds').delete().eq('id', sound.id);
    if (res.error) throw new Error(res.error.message);
    if (sound.storagePath) {
      await supabase.storage.from('soundboards').remove([sound.storagePath]).catch(() => {});
    }
  }

  async toggleFavorite(soundboardId: string, currentlyFavorited: boolean): Promise<boolean> {
    const { data: userRes } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (!user) throw new Error('Sign in to favourite soundboards.');

    if (currentlyFavorited) {
      const res = await supabase
        .from('soundboard_favorites')
        .delete()
        .eq('user_id', user.id)
        .eq('soundboard_id', soundboardId);
      if (res.error) throw new Error(res.error.message);
      return false;
    } else {
      const res = await supabase
        .from('soundboard_favorites')
        .insert({ user_id: user.id, soundboard_id: soundboardId });
      if (res.error) throw new Error(res.error.message);
      return true;
    }
  }

  async reportSoundboard(input: { soundboardId: string; soundId?: string; reason: string; details?: string }): Promise<void> {
    const { data: userRes } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (!user) throw new Error('Sign in to submit a report.');

    const res = await supabase.from('soundboard_reports').insert({
      reporter_id: user.id,
      soundboard_id: input.soundboardId,
      sound_id: input.soundId || null,
      reason: input.reason.trim().slice(0, 160),
      details: input.details?.trim().slice(0, 500) || null
    });
    if (res.error) throw new Error(res.error.message);
  }
}

export const soundboardService = new SoundboardService();
