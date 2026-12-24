// ULTRA+ AFK Mode — Profile/Guest Storage & Personal Image IndexedDB Vault

import {
  AfkSettings,
  DEFAULT_AFK_SETTINGS,
  PersonalScreensaverItem,
  normalizeAfkSettings
} from '../../types/afk';
import {
  validateMediaDimensions,
  validatePersonalImageFile
} from '../../utils/afkValidation';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { isValidUuid } from '../../utils/profileIdentifier';

const SETTINGS_KEY_PREFIX = 'ultra_afk_settings_v1:';
const PERSONAL_META_KEY_PREFIX = 'ultra_afk_personal_meta_v1:';
const IDB_NAME = 'ultra_afk_media_v1';
const IDB_STORE = 'images';
const IDB_VERSION = 1;

function getScopeKey(userId?: string | null, profileId?: string | null): string {
  if (profileId) return `profile:${profileId}`;
  if (userId) return `user:${userId}`;
  return 'guest';
}

export function loadLocalAfkSettings(userId?: string | null, profileId?: string | null): AfkSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_AFK_SETTINGS };
  try {
    const scope = getScopeKey(userId, profileId);
    const raw = localStorage.getItem(`${SETTINGS_KEY_PREFIX}${scope}`);
    if (!raw) return { ...DEFAULT_AFK_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AfkSettings>;
    return normalizeAfkSettings(parsed);
  } catch {
    return { ...DEFAULT_AFK_SETTINGS };
  }
}

export function saveLocalAfkSettings(
  settings: AfkSettings,
  userId?: string | null,
  profileId?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    const scope = getScopeKey(userId, profileId);
    localStorage.setItem(`${SETTINGS_KEY_PREFIX}${scope}`, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

// Gracefully sync with public.afk_preferences in Supabase when migration is active
export async function loadRemoteAfkSettings(
  userId?: string | null,
  profileId?: string | null
): Promise<AfkSettings | null> {
  if (!isSupabaseConfigured || !userId || !isValidUuid(userId)) return null;
  const pid = profileId || userId;
  try {
    const { data, error } = await supabase
      .from('afk_preferences')
      .select('settings, updated_at')
      .eq('user_id', userId)
      .eq('profile_id', pid)
      .maybeSingle();
    if (error || !data?.settings) return null;
    return normalizeAfkSettings({
      ...(data.settings as Partial<AfkSettings>),
      updatedAt: data.updated_at || (data.settings as Partial<AfkSettings>).updatedAt
    });
  } catch {
    return null;
  }
}

export async function saveRemoteAfkSettings(
  settings: AfkSettings,
  userId?: string | null,
  profileId?: string | null
): Promise<boolean> {
  if (!isSupabaseConfigured || !userId || !isValidUuid(userId)) return false;
  const pid = profileId || userId;
  try {
    const { error } = await supabase.from('afk_preferences').upsert(
      {
        id: `${userId}:${pid}`,
        user_id: userId,
        profile_id: pid,
        settings,
        updated_at: settings.updatedAt
      },
      { onConflict: 'user_id,profile_id' }
    );
    return !error;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// IndexedDB Personal Screensaver Image Vault (never writes raw blobs to DB)
// ---------------------------------------------------------------------------

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function loadPersonalScreensaverMeta(
  userId?: string | null,
  profileId?: string | null
): PersonalScreensaverItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const scope = getScopeKey(userId, profileId);
    const raw = localStorage.getItem(`${PERSONAL_META_KEY_PREFIX}${scope}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePersonalScreensaverMeta(
  items: PersonalScreensaverItem[],
  userId?: string | null,
  profileId?: string | null
) {
  if (typeof window === 'undefined') return;
  try {
    const scope = getScopeKey(userId, profileId);
    localStorage.setItem(`${PERSONAL_META_KEY_PREFIX}${scope}`, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

function measureImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      URL.revokeObjectURL(url);
      resolve({ width: w, height: h });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

export async function addPersonalScreensaverImage(
  file: File,
  title: string,
  userId?: string | null,
  profileId?: string | null
): Promise<{ item: PersonalScreensaverItem; nextList: PersonalScreensaverItem[] }> {
  const existing = loadPersonalScreensaverMeta(userId, profileId);
  const currentTotal = existing.reduce((sum, i) => sum + (i.sizeBytes || 0), 0);

  const fileCheck = validatePersonalImageFile(file, currentTotal);
  if (!fileCheck.valid) {
    throw new Error(fileCheck.error || 'Invalid image file.');
  }

  const { width, height } = await measureImageDimensions(file);
  const dimCheck = validateMediaDimensions(width, height);
  if (!dimCheck.valid) {
    throw new Error(dimCheck.error || 'Invalid image dimensions.');
  }

  const id = `pers_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const cleanTitle = (title || file.name.replace(/\.[^.]+$/, '')).trim().slice(0, 60) || 'Personal Backdrop';

  const db = await openMediaDb();
  if (!db) {
    throw new Error('Local image storage is unavailable in this browser.');
  }

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(file, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed saving image.'));
  });
  db.close();

  const item: PersonalScreensaverItem = {
    id,
    title: cleanTitle,
    mimeType: file.type,
    sizeBytes: file.size,
    width,
    height,
    createdAt: new Date().toISOString()
  };

  const nextList = [item, ...existing];
  savePersonalScreensaverMeta(nextList, userId, profileId);
  return { item, nextList };
}

export async function getPersonalScreensaverBlobUrl(id: string): Promise<string | null> {
  const db = await openMediaDb();
  if (!db) return null;
  try {
    const blob = await new Promise<Blob | undefined>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => resolve(undefined);
    });
    if (!blob) return null;
    return URL.createObjectURL(blob);
  } finally {
    db.close();
  }
}

export async function removePersonalScreensaverImage(
  id: string,
  userId?: string | null,
  profileId?: string | null
): Promise<PersonalScreensaverItem[]> {
  const db = await openMediaDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  }
  const existing = loadPersonalScreensaverMeta(userId, profileId);
  const nextList = existing.filter((i) => i.id !== id);
  savePersonalScreensaverMeta(nextList, userId, profileId);
  return nextList;
}
