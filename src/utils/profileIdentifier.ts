// Safe profile identifier utilities to keep PostgreSQL UUID columns (`id`, `user_id`)
// strictly separated from custom ULTRA+ text identifiers (`profile_id` = `prof_...`).

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value?: string | null): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isCustomProfileId(value?: string | null): value is string {
  return typeof value === 'string' && value.trim().startsWith('prof_');
}

export function generateProfileUuid(): string {
  const cryptoObj = typeof globalThis !== 'undefined' ? (globalThis as any).crypto : undefined;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }

  // RFC 4122 v4 fallback using getRandomValues when available
  const bytes = new Uint8Array(16);
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function generateCustomProfileId(): string {
  const cryptoObj = typeof globalThis !== 'undefined' ? (globalThis as any).crypto : undefined;
  let randomSuffix = '';
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    cryptoObj.getRandomValues(bytes);
    randomSuffix = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    randomSuffix = `${Math.random().toString(36).slice(2, 8)}${Math.random().toString(36).slice(2, 6)}`;
  }
  return `prof_${Date.now()}_${randomSuffix}`;
}

export interface SupabaseProfileFilter {
  column: 'id' | 'profile_id';
  value: string;
}

/**
 * Resolves the safe Supabase filter column & value for `public.profiles`:
 * - Uses `id` ONLY when the value is a valid PostgreSQL UUID (e.g. `dbUuid` or legacy UUID `id`).
 * - Uses `profile_id` when the identifier is a custom `prof_...` string.
 * Never returns `{ column: 'id', value: 'prof_...' }`.
 */
export function resolveSupabaseProfileFilter(params: {
  profileId?: string | null;
  dbUuid?: string | null;
}): SupabaseProfileFilter | null {
  const cleanDbUuid = typeof params.dbUuid === 'string' ? params.dbUuid.trim() : '';
  if (isValidUuid(cleanDbUuid)) {
    return { column: 'id', value: cleanDbUuid };
  }

  const cleanProfileId = typeof params.profileId === 'string' ? params.profileId.trim() : '';
  if (!cleanProfileId) {
    return null;
  }

  if (isValidUuid(cleanProfileId)) {
    return { column: 'id', value: cleanProfileId };
  }

  return { column: 'profile_id', value: cleanProfileId };
}

/**
 * Extracts the missing column name from PostgREST / PostgreSQL error messages
 * so writes can strip unmigrated optional columns without failing or misrouting IDs.
 */
export function extractMissingColumnName(err: any): string | null {
  const msg = String(err?.message || '');
  const pgrstMatch = msg.match(/could not find the ['"]([a-zA-Z0-9_]+)['"] column/i);
  if (pgrstMatch?.[1]) return pgrstMatch[1];

  const pgMatch = msg.match(/column ["']?([a-zA-Z0-9_]+)["']?(?: of relation ["']?profiles["']?)? does not exist/i);
  if (pgMatch?.[1]) return pgMatch[1];

  const pgQualifiedMatch = msg.match(/column profiles\.([a-zA-Z0-9_]+) does not exist/i);
  if (pgQualifiedMatch?.[1]) return pgQualifiedMatch[1];

  return null;
}
