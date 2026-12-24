/**
 * ULTRA+ Recombee Catalogue Sync Edge Function — Phase 1: Catalogue Foundation
 *
 * Scope:
 *   - Metadata-only TMDB -> Recombee catalogue synchronization.
 *   - Supports: ping, init_schema, dry_run, test_import (hard-capped at 50), seed (approval-gated),
 *               status, retry_failed.
 *   - Uses stable IDs: tmdb:movie:{id}, tmdb:tv:{id}. Rejects negative Jikan IDs.
 *   - Reads secrets exclusively from Supabase Edge Function env vars (Deno.env.get).
 *   - Never reads, accepts, or transmits personal user data (profiles, history, ratings, favorites).
 *   - Never enables Recombee recommendations for users or modifies personalizationEngine.ts.
 *
 * Legal note: Proceeding despite unresolved TMDB licensing questions.
 * This function does not represent legal approval.
 */

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import {
  RecombeeClient,
  isQuotaExceededError,
  loadRecombeeConfigFromEnv,
} from '../_shared/recombeeClient.ts';
import {
  DEFAULT_PHASE1_TARGETS,
  RECOMBEE_CATALOG_SCHEMA,
  TmdbCatalogClient,
  formatUtcRfc3339Seconds,
  loadTmdbConfigFromEnv,
  mapTmdbToRecombeeItem,
  selectDeduplicatedBuckets,
  selectStratifiedSample,
  validateCatalogValuesAgainstSchema,
  type BucketedCatalogueSelection,
  type MappedCatalogItem,
  type MediaType,
  type Phase1Targets,
} from '../_shared/tmdbCatalogMapper.ts';

type SyncAction =
  | 'ping'
  | 'init_schema'
  | 'dry_run'
  | 'test_import'
  | 'seed'
  | 'status'
  | 'retry_failed';

interface SyncRequestBody {
  action?: SyncAction;
  mode?: SyncAction;
  confirmFullSeed?: boolean;
  enrichDetails?: boolean;
  maxPagesPerBucket?: number;
  chunkSize?: number;
  maxRetriesPerItem?: number;
  retryLimit?: number;
  sampleSize?: number;
  dryValidateOnly?: boolean;
}

interface SyncStateRow {
  job_name: string;
  cursor_date: string | null;
  cursor_page: number;
  last_completed_at: string | null;
  locked_until: string | null;
  lock_owner: string | null;
  max_items_limit: number | null;
  seeded_counts: {
    movies: number;
    tv: number;
    animeMovies: number;
    animeSeries: number;
    westernAnimationMovies?: number;
    westernAnimationTv?: number;
    total: number;
  };
  config: {
    targets?: Partial<Phase1Targets>;
    testImportSize?: number;
    batchSize?: number;
    fullSeedApproved?: boolean;
  };
  updated_at: string;
}

const JOB_NAME = 'catalog_phase1';
const TEST_IMPORT_HARD_CAP = 50;
const LEASE_DURATION_MS = 4 * 60 * 1000;
const VALID_ACTIONS = new Set<SyncAction>([
  'ping',
  'init_schema',
  'dry_run',
  'test_import',
  'seed',
  'status',
  'retry_failed',
]);

function jsonResponse(status: number, payload: Record<string, unknown>): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

function verifyAuthorization(req: Request, getEnv: (k: string) => string | undefined): { ok: boolean; reason?: string } {
  const syncSecret = getEnv('SYNC_JOB_SECRET')?.trim() ?? '';
  const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';

  if (!syncSecret && !serviceRoleKey) {
    return { ok: false, reason: 'Server authorization secrets are not configured.' };
  }

  const headerSecret = req.headers.get('x-sync-secret')?.trim() ?? '';
  const authHeader = req.headers.get('authorization')?.trim() ?? '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';

  const provided = headerSecret || bearerToken;
  if (!provided) {
    return { ok: false, reason: 'Missing authorization header.' };
  }

  const matchesSyncSecret = syncSecret.length > 0 && constantTimeEqual(provided, syncSecret);
  const matchesServiceRole = serviceRoleKey.length > 0 && constantTimeEqual(provided, serviceRoleKey);

  if (matchesSyncSecret || matchesServiceRole) {
    return { ok: true };
  }
  return { ok: false, reason: 'Invalid authorization credentials.' };
}

function createServiceRoleClient(getEnv: (k: string) => string | undefined): SupabaseClient {
  const url = getEnv('SUPABASE_URL')?.trim() ?? '';
  const key = getEnv('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  if (!url || !key) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  }
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

const PHASE1_TARGET_HARD_CAPS = {
  movies: 3000,
  tv: 2000,
  animeMovies: 750,
  animeSeries: 750,
  total: 6500,
} as const;

class ConfigurationError extends Error {
  readonly status: number;

  constructor(message: string, status = 409) {
    super(message);
    this.name = 'ConfigurationError';
    this.status = status;
  }
}

function getEffectiveMaxItems(state: SyncStateRow | null, getEnv: (k: string) => string | undefined): number | null {
  const envRaw = getEnv('RECOMBEE_MAX_ITEMS');
  if (envRaw !== undefined) {
    const trimmed = envRaw.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new ConfigurationError(
        'Invalid RECOMBEE_MAX_ITEMS environment variable: must be a positive integer. Refusing to fall back to recombee_sync_state.max_items_limit.',
        409,
      );
    }
    const parsed = Number(trimmed);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      throw new ConfigurationError(
        'Invalid RECOMBEE_MAX_ITEMS environment variable: must be a positive safe integer. Refusing to fall back to recombee_sync_state.max_items_limit.',
        409,
      );
    }
    return parsed;
  }
  if (state && state.max_items_limit !== null && state.max_items_limit !== undefined) {
    if (
      typeof state.max_items_limit !== 'number' ||
      !Number.isSafeInteger(state.max_items_limit) ||
      state.max_items_limit <= 0
    ) {
      throw new ConfigurationError(
        'Invalid recombee_sync_state.max_items_limit: must be a positive integer or null.',
        409,
      );
    }
    return state.max_items_limit;
  }
  return null;
}

function validateTargetBucket(name: string, raw: unknown, fallback: number, maxCap: number): number {
  if (raw === undefined) {
    return fallback;
  }
  if (typeof raw !== 'number' || !Number.isFinite(raw) || !Number.isInteger(raw)) {
    throw new ConfigurationError(
      `Invalid Phase 1 target "${name}": expected an integer between 0 and ${maxCap}.`,
      409,
    );
  }
  if (raw < 0) {
    throw new ConfigurationError(
      `Invalid Phase 1 target "${name}" (${raw}): negative values are not allowed.`,
      409,
    );
  }
  if (raw > maxCap) {
    throw new ConfigurationError(
      `Invalid Phase 1 target "${name}" (${raw}): exceeds strict hard cap of ${maxCap}.`,
      409,
    );
  }
  return raw;
}

function resolveTargets(state: SyncStateRow | null): Phase1Targets {
  const rawTargets: unknown = state?.config?.targets;
  if (rawTargets !== undefined && (rawTargets === null || typeof rawTargets !== 'object' || Array.isArray(rawTargets))) {
    throw new ConfigurationError(
      'Invalid Phase 1 targets configuration: recombee_sync_state.config.targets must be a JSON object.',
      409,
    );
  }
  const t = rawTargets as Record<string, unknown> | undefined;

  const movies = validateTargetBucket('movies', t?.movies, DEFAULT_PHASE1_TARGETS.movies, PHASE1_TARGET_HARD_CAPS.movies);
  const tv = validateTargetBucket('tv', t?.tv, DEFAULT_PHASE1_TARGETS.tv, PHASE1_TARGET_HARD_CAPS.tv);
  const animeMovies = validateTargetBucket(
    'animeMovies',
    t?.animeMovies,
    DEFAULT_PHASE1_TARGETS.animeMovies,
    PHASE1_TARGET_HARD_CAPS.animeMovies,
  );
  const animeSeries = validateTargetBucket(
    'animeSeries',
    t?.animeSeries,
    DEFAULT_PHASE1_TARGETS.animeSeries,
    PHASE1_TARGET_HARD_CAPS.animeSeries,
  );
  const sum = movies + tv + animeMovies + animeSeries;

  if (sum > PHASE1_TARGET_HARD_CAPS.total) {
    throw new ConfigurationError(
      `Invalid Phase 1 targets configuration: combined total (${sum}) exceeds strict hard cap of ${PHASE1_TARGET_HARD_CAPS.total}.`,
      409,
    );
  }

  if (t && t.total !== undefined) {
    if (typeof t.total !== 'number' || !Number.isFinite(t.total) || !Number.isInteger(t.total)) {
      throw new ConfigurationError(
        `Invalid Phase 1 target "total": expected an integer between 0 and ${PHASE1_TARGET_HARD_CAPS.total}.`,
        409,
      );
    }
    if (t.total < 0 || t.total > PHASE1_TARGET_HARD_CAPS.total) {
      throw new ConfigurationError(
        `Invalid Phase 1 target "total" (${t.total}): must be between 0 and ${PHASE1_TARGET_HARD_CAPS.total}.`,
        409,
      );
    }
    if (t.total !== sum) {
      throw new ConfigurationError(
        `Invalid Phase 1 targets configuration: declared total (${t.total}) does not match bucket sum (${sum}).`,
        409,
      );
    }
  }

  return {
    movies,
    tv,
    animeMovies,
    animeSeries,
    total: sum,
  };
}

function newRunId(action: SyncAction): string {
  const rand = crypto.randomUUID().slice(0, 8);
  return `rb_${action}_${Date.now()}_${rand}`;
}

async function fetchSyncState(supabase: SupabaseClient): Promise<SyncStateRow | null> {
  const { data, error } = await supabase
    .from('recombee_sync_state')
    .select('*')
    .eq('job_name', JOB_NAME)
    .maybeSingle();
  if (error) {
    throw new Error(`Failed reading recombee_sync_state: ${error.message}`);
  }
  return (data as SyncStateRow | null) ?? null;
}

async function acquireLease(
  supabase: SupabaseClient,
  owner: string,
): Promise<{ acquired: boolean; lockedUntil?: string }> {
  const leaseSeconds = Math.max(30, Math.min(1800, Math.round(LEASE_DURATION_MS / 1000)));
  const { data, error } = await supabase.rpc('acquire_recombee_sync_lease', {
    p_job_name: JOB_NAME,
    p_owner: owner,
    p_lease_seconds: leaseSeconds,
  });

  if (error) {
    throw new Error(
      `Failed acquiring atomic sync lease (ensure migration 2026_recombee_sync_atomic_lease.sql is applied): ${error.message}`,
    );
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    | {
        job_exists?: boolean;
        acquired?: boolean;
        locked_until?: string | null;
        lock_owner?: string | null;
      }
    | null
    | undefined;

  if (!row || row.job_exists !== true) {
    throw new Error(`Missing recombee_sync_state row for job_name="${JOB_NAME}". Run the SQL migration first.`);
  }

  // Strictly verify both acquired flag and echoed owner match this invocation.
  if (row.acquired === true && row.lock_owner === owner) {
    return {
      acquired: true,
      lockedUntil: typeof row.locked_until === 'string' ? row.locked_until : undefined,
    };
  }

  return {
    acquired: false,
    lockedUntil: typeof row.locked_until === 'string' ? row.locked_until : undefined,
  };
}

async function releaseLease(supabase: SupabaseClient, owner: string): Promise<void> {
  const { error } = await supabase.rpc('release_recombee_sync_lease', {
    p_job_name: JOB_NAME,
    p_owner: owner,
  });
  if (error) {
    throw new Error(`Failed releasing atomic sync lease: ${error.message}`);
  }
}

async function recordRunStart(
  supabase: SupabaseClient,
  id: string,
  mode: SyncAction,
  dryRun: boolean,
  targetCounts: Phase1Targets,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  const { error } = await supabase.from('recombee_sync_runs').insert({
    id,
    mode,
    status: 'running',
    dry_run: dryRun,
    target_counts: targetCounts,
    metadata,
  });
  if (error) {
    throw new Error(`Failed creating recombee_sync_runs record: ${error.message}`);
  }
}

async function recordRunFinish(
  supabase: SupabaseClient,
  id: string,
  patch: {
    status: 'completed' | 'partial' | 'failed' | 'stopped_quota' | 'rejected';
    items_scanned?: number;
    items_upserted?: number;
    items_skipped?: number;
    items_deleted?: number;
    items_failed?: number;
    error_summary?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await supabase
    .from('recombee_sync_runs')
    .update({
      ...patch,
      finished_at: new Date().toISOString(),
    })
    .eq('id', id);
}

async function discoverCandidates(
  tmdb: TmdbCatalogClient,
  targets: Phase1Targets,
  options: {
    maxPagesPerBucket: number;
    startPage?: number;
    enrichDetails?: boolean;
  },
): Promise<{ selection: BucketedCatalogueSelection; pagesScanned: Record<string, number>; rawScanned: number }> {
  const maxPages = Math.max(1, Math.min(200, options.maxPagesPerBucket));
  const startPage = Math.max(1, Math.min(500, options.startPage ?? 1));
  const nowIso = new Date().toISOString();
  const candidates: MappedCatalogItem[] = [];
  const pagesScanned: Record<string, number> = {
    animeMovies: 0,
    animeSeries: 0,
    movies: 0,
    tv: 0,
  };
  let rawScanned = 0;

  // Discover anime buckets FIRST so anime items discovered later in general movie/tv pages
  // are already tagged in animeMovies/animeSeries and never double-counted.
  const bucketOrder: Array<{
    key: 'animeMovies' | 'animeSeries' | 'movies' | 'tv';
    mediaType: MediaType;
    targetCount: number;
  }> = [
    { key: 'animeMovies', mediaType: 'movie', targetCount: targets.animeMovies },
    { key: 'animeSeries', mediaType: 'tv', targetCount: targets.animeSeries },
    { key: 'movies', mediaType: 'movie', targetCount: targets.movies },
    { key: 'tv', mediaType: 'tv', targetCount: targets.tv },
  ];

  const countsSoFar = new Set<string>();
  const bucketFilled = new Map<string, number>([
    ['animeMovies', 0],
    ['animeSeries', 0],
    ['movies', 0],
    ['tv', 0],
  ]);

  for (const bucket of bucketOrder) {
    if (bucket.targetCount <= 0) continue;
    for (let page = startPage; page < startPage + maxPages; page++) {
      if ((bucketFilled.get(bucket.key) ?? 0) >= bucket.targetCount) break;
      const res = await tmdb.discoverPage(bucket.key, page);
      pagesScanned[bucket.key] += 1;
      rawScanned += res.results.length;

      for (const raw of res.results) {
        if (!raw || !Number.isInteger(raw.id) || raw.id <= 0) continue;
        const mapped = await mapTmdbToRecombeeItem(raw, bucket.mediaType, nowIso);
        candidates.push(mapped);

        if (!countsSoFar.has(mapped.itemId)) {
          const actualBucket = mapped.isAnime
            ? (mapped.mediaType === 'movie' ? 'animeMovies' : 'animeSeries')
            : (mapped.mediaType === 'movie' ? 'movies' : 'tv');
          if ((bucketFilled.get(actualBucket) ?? 0) < targets[actualBucket]) {
            countsSoFar.add(mapped.itemId);
            bucketFilled.set(actualBucket, (bucketFilled.get(actualBucket) ?? 0) + 1);
          }
        }
      }

      if (page >= res.totalPages || res.results.length === 0) break;
    }
  }

  let selection = selectDeduplicatedBuckets(candidates, targets);

  if (options.enrichDetails) {
    const enriched: MappedCatalogItem[] = [];
    for (const item of selection.all) {
      try {
        const detail = await tmdb.fetchItemDetail(item.mediaType, item.tmdbId);
        enriched.push(await mapTmdbToRecombeeItem(detail, item.mediaType, nowIso));
      } catch {
        // Keep discover-mapped item if detail enrichment transiently fails
        enriched.push(item);
      }
    }
    selection = selectDeduplicatedBuckets(enriched, targets);
  }

  return { selection, pagesScanned, rawScanned };
}

async function fetchExistingHashes(supabase: SupabaseClient, itemIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const chunkSize = 200;
  for (let i = 0; i < itemIds.length; i += chunkSize) {
    const chunk = itemIds.slice(i, i + chunkSize);
    const { data, error } = await supabase
      .from('recombee_catalog_index')
      .select('item_id, source_hash, sync_status')
      .in('item_id', chunk);
    if (error) {
      throw new Error(`Failed loading existing hashes: ${error.message}`);
    }
    for (const row of data ?? []) {
      if (row.sync_status === 'synced' && typeof row.source_hash === 'string') {
        out.set(String(row.item_id), row.source_hash);
      }
    }
  }
  return out;
}

async function upsertIndexRows(
  supabase: SupabaseClient,
  rows: Array<{
    item: MappedCatalogItem;
    sync_status: 'synced' | 'failed';
    last_error?: string | null;
    incrementRetry?: boolean;
  }>,
): Promise<void> {
  if (rows.length === 0) return;
  const nowIso = new Date().toISOString();

  // Read existing retry_count for any failed rows so retry counters accumulate accurately
  const failedIds = rows.filter((r) => r.sync_status === 'failed' && r.incrementRetry).map((r) => r.item.itemId);
  const existingRetries = new Map<string, number>();
  if (failedIds.length > 0) {
    const { data } = await supabase
      .from('recombee_catalog_index')
      .select('item_id, retry_count')
      .in('item_id', failedIds);
    for (const d of data ?? []) {
      existingRetries.set(String(d.item_id), Number(d.retry_count ?? 0));
    }
  }

  const payload = rows.map((r) => ({
    item_id: r.item.itemId,
    media_type: r.item.mediaType,
    tmdb_id: r.item.tmdbId,
    is_anime: r.item.isAnime,
    format_bucket: r.item.formatBucket,
    us_age_band: r.item.usAgeBand,
    source_hash: r.item.sourceHash,
    last_tmdb_update: r.item.lastTmdbUpdate,
    last_synced_at: r.sync_status === 'synced' ? nowIso : null,
    sync_status: r.sync_status,
    retry_count:
      r.sync_status === 'synced'
        ? 0
        : (existingRetries.get(r.item.itemId) ?? 0) + (r.incrementRetry ? 1 : 0),
    last_error: r.sync_status === 'failed' ? (r.last_error ?? 'Unknown error').slice(0, 500) : null,
  }));

  const chunkSize = 200;
  for (let i = 0; i < payload.length; i += chunkSize) {
    const chunk = payload.slice(i, i + chunkSize);
    const { error } = await supabase
      .from('recombee_catalog_index')
      .upsert(chunk, { onConflict: 'item_id' });
    if (error) {
      throw new Error(`Failed upserting recombee_catalog_index: ${error.message}`);
    }
  }
}

interface IndexCountsResult {
  byStatus: Record<string, number>;
  byBucket: Record<string, number>;
  syncedByBucket: Record<string, number>;
  syncedWesternAnimationByMedia: { movie: number; tv: number };
  total: number;
  syncedTotal: number;
  expectedTotal: number | null;
  pagesFetched: number;
  complete: boolean;
}

async function computeIndexCounts(
  supabase: SupabaseClient,
  options?: { pageSize?: number; maxRows?: number },
): Promise<IndexCountsResult> {
  const pageSize = Math.max(1, Math.min(1000, Math.trunc(options?.pageSize ?? 1000)));
  const maxRows = Math.max(pageSize, Math.trunc(options?.maxRows ?? 100_000));

  const byStatus: Record<string, number> = {};
  const byBucket: Record<string, number> = {};
  const syncedByBucket: Record<string, number> = {};
  const syncedWesternAnimationByMedia = { movie: 0, tv: 0 };

  let offset = 0;
  let total = 0;
  let syncedTotal = 0;
  let expectedTotal: number | null = null;
  let pagesFetched = 0;

  while (true) {
    if (offset >= maxRows) {
      throw new Error(
        `Incomplete recombee_catalog_index count: exceeded safety limit (${maxRows} rows) with expectedTotal=${expectedTotal ?? 'unknown'}.`,
      );
    }

    const query = supabase
      .from('recombee_catalog_index')
      .select('item_id, media_type, sync_status, format_bucket', offset === 0 ? { count: 'exact' } : undefined)
      .order('item_id', { ascending: true })
      .range(offset, offset + pageSize - 1);

    const { data, error, count } = await query;
    if (error) {
      throw new Error(`Failed computing index counts at offset ${offset}: ${error.message}`);
    }

    pagesFetched++;
    if (offset === 0 && typeof count === 'number' && Number.isFinite(count) && count >= 0) {
      expectedTotal = count;
    }

    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) {
      break;
    }

    for (const row of rows) {
      total++;
      const st = String(row.sync_status ?? 'unknown');
      const bk = String(row.format_bucket ?? 'unknown');
      const mt = String(row.media_type ?? '');
      byStatus[st] = (byStatus[st] ?? 0) + 1;
      byBucket[bk] = (byBucket[bk] ?? 0) + 1;

      if (st === 'synced') {
        syncedTotal++;
        syncedByBucket[bk] = (syncedByBucket[bk] ?? 0) + 1;
        if (bk === 'western_animation') {
          if (mt === 'movie') syncedWesternAnimationByMedia.movie++;
          else if (mt === 'tv') syncedWesternAnimationByMedia.tv++;
        }
      }
    }

    offset += rows.length;
    if (expectedTotal !== null && total >= expectedTotal) {
      break;
    }
  }

  if (expectedTotal !== null && total !== expectedTotal) {
    throw new Error(
      `Incomplete recombee_catalog_index count: fetched ${total} of ${expectedTotal} rows across ${pagesFetched} page(s).`,
    );
  }

  return {
    byStatus,
    byBucket,
    syncedByBucket,
    syncedWesternAnimationByMedia,
    total,
    syncedTotal,
    expectedTotal,
    pagesFetched,
    complete: true,
  };
}

function summarizeSeededCounts(counts: Pick<IndexCountsResult, 'syncedByBucket' | 'syncedWesternAnimationByMedia'>) {
  const animeMovies = counts.syncedByBucket.anime_movie ?? 0;
  const animeSeries = counts.syncedByBucket.anime_series ?? 0;
  const westernAnimationMovies = counts.syncedWesternAnimationByMedia.movie;
  const westernAnimationTv = counts.syncedWesternAnimationByMedia.tv;
  const movies = (counts.syncedByBucket.live_action_movie ?? 0) + westernAnimationMovies;
  const tv = (counts.syncedByBucket.live_action_tv ?? 0) + westernAnimationTv;
  return {
    movies,
    tv,
    animeMovies,
    animeSeries,
    westernAnimationMovies,
    westernAnimationTv,
    total: movies + tv + animeMovies + animeSeries,
  };
}

async function handleRequest(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return jsonResponse(405, { ok: false, error: 'Method not allowed. Use POST.' });
  }

  const getEnv = (key: string) => Deno.env.get(key);
  const auth = verifyAuthorization(req, getEnv);
  if (!auth.ok) {
    return jsonResponse(401, { ok: false, error: auth.reason ?? 'Unauthorized.' });
  }

  let body: SyncRequestBody = {};
  try {
    const text = await req.text();
    if (text.trim()) {
      body = JSON.parse(text) as SyncRequestBody;
    }
  } catch {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON request body.' });
  }

  const action = (body.action ?? body.mode) as SyncAction | undefined;
  if (!action || !VALID_ACTIONS.has(action)) {
    return jsonResponse(400, {
      ok: false,
      error: `Invalid action. Allowed actions: ${Array.from(VALID_ACTIONS).join(', ')}`,
    });
  }

  let supabase: SupabaseClient;
  try {
    supabase = createServiceRoleClient(getEnv);
  } catch (err) {
    return jsonResponse(500, { ok: false, error: err instanceof Error ? err.message : 'Supabase init failed.' });
  }

  // Status requires only Supabase (never calls Recombee writes or TMDB)
  if (action === 'status') {
    try {
      const state = await fetchSyncState(supabase);
      const maxItemsLimit = getEffectiveMaxItems(state, getEnv);
      const targets = state ? resolveTargets(state) : null;
      const { data: runs, error: runsError } = await supabase
        .from('recombee_sync_runs')
        .select('id, mode, status, dry_run, items_scanned, items_upserted, items_skipped, items_failed, error_summary, started_at, finished_at')
        .order('started_at', { ascending: false })
        .limit(10);
      if (runsError) throw new Error(runsError.message);
      const indexCounts = await computeIndexCounts(supabase);
      return jsonResponse(200, {
        ok: true,
        action: 'status',
        legalNotice: 'TMDB licensing questions remain unresolved; this status does not imply legal approval.',
        state: state
          ? {
              jobName: state.job_name,
              cursorDate: state.cursor_date,
              cursorPage: state.cursor_page,
              lastCompletedAt: state.last_completed_at,
              lockedUntil: state.locked_until,
              maxItemsLimit,
              fullSeedApproved: Boolean(state.config?.fullSeedApproved),
              targets,
              seededCounts: state.seeded_counts,
              updatedAt: state.updated_at,
            }
          : null,
        indexCounts,
        recentRuns: runs ?? [],
        personalUserDataTransferred: false,
      });
    } catch (err) {
      if (err instanceof ConfigurationError) {
        return jsonResponse(err.status, { ok: false, action: 'status', error: err.message });
      }
      return jsonResponse(500, { ok: false, error: err instanceof Error ? err.message : 'Failed loading status.' });
    }
  }

  // Initialize Recombee client for all remaining actions
  let recombee: RecombeeClient;
  try {
    recombee = new RecombeeClient(loadRecombeeConfigFromEnv(getEnv));
  } catch (err) {
    return jsonResponse(500, { ok: false, error: err instanceof Error ? err.message : 'Recombee config failed.' });
  }

  if (action === 'ping') {
    try {
      const state = await fetchSyncState(supabase);
      const targets = resolveTargets(state);
      const maxItemsLimit = getEffectiveMaxItems(state, getEnv);
      const ping = await recombee.ping({ countHardCap: 10_000 });
      const itemCountComplete = !ping.itemCountTruncated;
      const quotaCleared =
        itemCountComplete &&
        maxItemsLimit !== null &&
        ping.itemCount + targets.total <= maxItemsLimit;
      const quotaNote = ping.itemCountTruncated
        ? `STOP: Recombee item count is incomplete (stopped at pagination hard cap of ${ping.itemCount} items). Quota clearance cannot be confirmed.`
        : maxItemsLimit !== null
          ? ping.itemCount + targets.total <= maxItemsLimit
            ? 'Within configured maxItemsLimit.'
            : `STOP: target (${targets.total}) + existing (${ping.itemCount}) exceeds configured maxItemsLimit (${maxItemsLimit}).`
          : 'Recombee REST API does not expose plan max-item limits automatically. Verify your dashboard item quota and configure RECOMBEE_MAX_ITEMS or recombee_sync_state.max_items_limit before approving full seed.';

      return jsonResponse(200, {
        ok: true,
        action: 'ping',
        regionHost: ping.regionHost,
        reachable: ping.reachable,
        propertyCount: ping.propertyCount,
        properties: ping.properties,
        itemCount: ping.itemCount,
        itemCountTruncated: ping.itemCountTruncated,
        itemCountComplete,
        maxItemsLimit,
        targetTotal: targets.total,
        quotaCleared,
        quotaNote,
        personalUserDataTransferred: false,
      });
    } catch (err) {
      if (err instanceof ConfigurationError) {
        return jsonResponse(err.status, {
          ok: false,
          action: 'ping',
          quotaCleared: false,
          quotaExceeded: false,
          error: err.message,
        });
      }
      return jsonResponse(502, {
        ok: false,
        action: 'ping',
        error: err instanceof Error ? err.message : 'Recombee ping failed.',
        quotaExceeded: isQuotaExceededError(err),
      });
    }
  }

  if (action === 'init_schema') {
    const runId = newRunId('init_schema');
    let runStarted = false;
    try {
      const state = await fetchSyncState(supabase);
      const targets = resolveTargets(state);
      await recordRunStart(supabase, runId, 'init_schema', false, targets);
      runStarted = true;
      const schemaResult = await recombee.ensureSchema(RECOMBEE_CATALOG_SCHEMA);
      await recordRunFinish(supabase, runId, {
        status: schemaResult.mismatched.length > 0 ? 'partial' : 'completed',
        metadata: schemaResult,
      });
      return jsonResponse(200, {
        ok: schemaResult.mismatched.length === 0,
        action: 'init_schema',
        runId,
        schema: schemaResult,
        personalUserDataTransferred: false,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Schema initialization failed.';
      if (err instanceof ConfigurationError && !runStarted) {
        return jsonResponse(err.status, { ok: false, action: 'init_schema', writesPerformed: 0, error: msg });
      }
      if (runStarted) {
        await recordRunFinish(supabase, runId, { status: 'failed', error_summary: msg }).catch(() => {});
      }
      return jsonResponse(502, { ok: false, action: 'init_schema', runId, error: msg });
    }
  }

  // Remaining actions require TMDB credentials
  let tmdb: TmdbCatalogClient;
  try {
    tmdb = new TmdbCatalogClient(loadTmdbConfigFromEnv(getEnv));
  } catch (err) {
    return jsonResponse(500, { ok: false, error: err instanceof Error ? err.message : 'TMDB config failed.' });
  }

  let state: SyncStateRow | null;
  let targets: Phase1Targets;
  let maxItemsLimit: number | null;
  try {
    state = await fetchSyncState(supabase);
    targets = resolveTargets(state);
    maxItemsLimit = getEffectiveMaxItems(state, getEnv);
  } catch (err) {
    const status = err instanceof ConfigurationError ? err.status : 500;
    const msg = err instanceof Error ? err.message : 'Failed validating sync configuration.';
    return jsonResponse(status, {
      ok: false,
      action,
      writesPerformed: 0,
      ...(action === 'dry_run' ? { readOnly: true, auditRowWritten: false } : {}),
      error: msg,
    });
  }

  if (action === 'dry_run') {
    const runId = newRunId('dry_run');
    try {
      const maxPagesPerBucket = Math.max(1, Math.min(200, body.maxPagesPerBucket ?? 3));
      const { selection, pagesScanned, rawScanned } = await discoverCandidates(tmdb, targets, {
        maxPagesPerBucket,
        enrichDetails: false,
      });

      const existingInventory = await recombee.listAllItemIds({ hardCap: 10_000 });
      const itemCountComplete = !existingInventory.truncated;
      const currentRecombeeCount = {
        count: existingInventory.count,
        truncated: existingInventory.truncated,
      };

      let overlappingExistingCount: number | null = null;
      let netNewItemsCount: number | null = null;
      let projectedFinalCount: number | null = null;

      if (itemCountComplete) {
        let overlap = 0;
        for (const item of selection.all) {
          if (existingInventory.ids.has(item.itemId)) {
            overlap++;
          }
        }
        overlappingExistingCount = overlap;
        netNewItemsCount = selection.counts.total - overlap;
        projectedFinalCount = existingInventory.count + netNewItemsCount;
      }

      const exceedsConfiguredQuota =
        itemCountComplete &&
        maxItemsLimit !== null &&
        projectedFinalCount !== null &&
        projectedFinalCount > maxItemsLimit;
      const quotaCleared =
        itemCountComplete &&
        maxItemsLimit !== null &&
        projectedFinalCount !== null &&
        !exceedsConfiguredQuota;
      const quotaWarning = existingInventory.truncated
        ? `Recombee item count is incomplete (stopped at pagination hard cap of ${existingInventory.count} items). Quota clearance cannot be confirmed.`
        : maxItemsLimit === null
          ? 'No RECOMBEE_MAX_ITEMS or recombee_sync_state.max_items_limit configured. Quota clearance cannot be confirmed.'
          : exceedsConfiguredQuota
            ? `Projected final count (${projectedFinalCount}) = existing (${existingInventory.count}) + net new (${netNewItemsCount}) [selected ${selection.counts.total}, overlapping existing ${overlappingExistingCount}] exceeds configured maxItemsLimit (${maxItemsLimit}).`
            : null;

      return jsonResponse(200, {
        ok: quotaCleared === true,
        action: 'dry_run',
        runId,
        dryRun: true,
        readOnly: true,
        writesPerformed: 0,
        auditRowWritten: false,
        targets,
        pagesScanned,
        rawScanned,
        selectedCounts: selection.counts,
        duplicatesSkipped: selection.duplicatesSkipped,
        invalidIdsSkipped: selection.invalidIdsSkipped,
        currentRecombeeCount,
        itemCountComplete,
        overlappingExistingCount,
        netNewItemsCount,
        projectedFinalCount,
        maxItemsLimit,
        quotaCleared,
        quotaWarning,
        exceedsConfiguredQuota: itemCountComplete ? exceedsConfiguredQuota : null,
        sampleItems: selection.all.slice(0, 5).map((item) => ({
          itemId: item.itemId,
          formatBucket: item.formatBucket,
          isAnime: item.isAnime,
          usAgeBand: item.usAgeBand,
          sourceHash: item.sourceHash,
          propertyKeys: Object.keys(item.values),
        })),
        personalUserDataTransferred: false,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Dry-run failed.';
      return jsonResponse(502, {
        ok: false,
        action: 'dry_run',
        runId,
        writesPerformed: 0,
        auditRowWritten: false,
        error: msg,
      });
    }
  }

  if (action === 'test_import') {
    const runId = newRunId('test_import');
    const leaseOwner = runId;
    const lease = await acquireLease(supabase, leaseOwner);
    if (!lease.acquired) {
      return jsonResponse(409, {
        ok: false,
        action: 'test_import',
        error: `Another sync job holds the lease until ${lease.lockedUntil}.`,
      });
    }

    try {
      const requestedSampleSize = Math.max(
        1,
        Math.min(TEST_IMPORT_HARD_CAP, Math.trunc(body.sampleSize ?? TEST_IMPORT_HARD_CAP)),
      );
      const dryValidateOnly = Boolean(body.dryValidateOnly);

      await recordRunStart(supabase, runId, 'test_import', dryValidateOnly, {
        ...targets,
        total: requestedSampleSize,
      });

      // Discover enough candidates to pick a balanced sample across all 4 buckets
      const sampleTargets: Phase1Targets = {
        movies: 25,
        tv: 20,
        animeMovies: 10,
        animeSeries: 10,
        total: 65,
      };
      const { selection, rawScanned } = await discoverCandidates(tmdb, sampleTargets, {
        maxPagesPerBucket: 3,
        enrichDetails: false,
      });

      const baseSample = selectStratifiedSample(selection, requestedSampleSize);

      // Enrich the exact sample with US certifications & keywords
      const nowIso = formatUtcRfc3339Seconds(new Date()) ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
      const finalSample: MappedCatalogItem[] = [];
      for (const item of baseSample) {
        try {
          const detail = await tmdb.fetchItemDetail(item.mediaType, item.tmdbId);
          finalSample.push(await mapTmdbToRecombeeItem(detail, item.mediaType, nowIso));
        } catch {
          finalSample.push(item);
        }
      }

      if (finalSample.length > TEST_IMPORT_HARD_CAP) {
        throw new Error(`Safety guard triggered: test_import exceeded hard cap of ${TEST_IMPORT_HARD_CAP}.`);
      }

      if (dryValidateOnly) {
        const registeredSchema = await recombee.listItemProperties();
        const schemaToValidate = registeredSchema.length > 0 ? registeredSchema : RECOMBEE_CATALOG_SCHEMA;
        const schemaMismatches = RECOMBEE_CATALOG_SCHEMA.flatMap((expected) => {
          const found = registeredSchema.find((p) => p.name === expected.name);
          if (!found) return [{ name: expected.name, expected: expected.type, actual: '<missing>' }];
          return found.type !== expected.type
            ? [{ name: expected.name, expected: expected.type, actual: found.type }]
            : [];
        });

        const validations = finalSample.map((item) => ({
          itemId: item.itemId,
          ...validateCatalogValuesAgainstSchema(item.values as unknown as Record<string, unknown>, schemaToValidate),
        }));
        const invalidItems = validations.filter((v) => !v.valid);
        const allValid = schemaMismatches.length === 0 && invalidItems.length === 0;

        await recordRunFinish(supabase, runId, {
          status: allValid ? 'completed' : 'failed',
          items_scanned: rawScanned,
          items_failed: invalidItems.length,
          error_summary: allValid
            ? null
            : `Dry payload validation failed: ${schemaMismatches.length} schema mismatch(es), ${invalidItems.length} invalid item payload(s).`,
          metadata: {
            dryValidateOnly: true,
            writesPerformed: 0,
            sampleSize: finalSample.length,
            schemaMismatches,
            invalidItemCount: invalidItems.length,
            invalidItems: invalidItems.slice(0, 20),
          },
        });

        return jsonResponse(allValid ? 200 : 400, {
          ok: allValid,
          action: 'test_import',
          runId,
          dryValidateOnly: true,
          writesPerformed: 0,
          hardCap: TEST_IMPORT_HARD_CAP,
          requestedSampleSize,
          validatedCount: finalSample.length,
          registeredPropertyCount: registeredSchema.length,
          schemaMismatches,
          invalidItemCount: invalidItems.length,
          invalidItems: invalidItems.slice(0, 20),
          sampleFieldTypes: validations[0]?.propertySummary ?? null,
          batchRequestPreview: finalSample.slice(0, 2).map((item) => ({
            method: 'POST',
            path: `/items/${item.itemId}`,
            paramKeys: [...Object.keys(item.values), '!cascadeCreate'],
            cascadeCreate: true,
          })),
          fullSeedTriggered: false,
          personalUserDataTransferred: false,
        });
      }

      const currentCount = await recombee.countItems({ hardCap: 10_000 });
      if (currentCount.truncated) {
        const msg = `Count guard stopped test_import before writing any items: Recombee item count is incomplete (stopped at pagination hard cap of ${currentCount.count} items). Quota clearance cannot be confirmed.`;
        await recordRunFinish(supabase, runId, {
          status: 'stopped_quota',
          items_scanned: rawScanned,
          error_summary: msg,
          metadata: { currentCount, itemCountComplete: false, writesPerformed: 0 },
        });
        return jsonResponse(409, {
          ok: false,
          action: 'test_import',
          runId,
          itemCountComplete: false,
          quotaExceeded: false,
          writesPerformed: 0,
          error: msg,
        });
      }
      if (maxItemsLimit !== null && currentCount.count + finalSample.length > maxItemsLimit) {
        const msg = `Quota guard stopped test_import: existing (${currentCount.count}) + sample (${finalSample.length}) > maxItemsLimit (${maxItemsLimit}).`;
        await recordRunFinish(supabase, runId, {
          status: 'stopped_quota',
          items_scanned: rawScanned,
          error_summary: msg,
        });
        return jsonResponse(409, { ok: false, action: 'test_import', runId, quotaExceeded: true, writesPerformed: 0, error: msg });
      }

      const schemaResult = await recombee.ensureSchema(RECOMBEE_CATALOG_SCHEMA);
      if (schemaResult.mismatched.length > 0) {
        const msg = `Schema type mismatch detected: ${JSON.stringify(schemaResult.mismatched)}`;
        await recordRunFinish(supabase, runId, { status: 'failed', error_summary: msg });
        return jsonResponse(409, { ok: false, action: 'test_import', runId, error: msg });
      }

      // Dry-validate every item payload against registered Recombee schema before any write.
      const registeredSchema = await recombee.listItemProperties();
      const validationTargetSchema = registeredSchema.length > 0 ? registeredSchema : RECOMBEE_CATALOG_SCHEMA;
      const payloadValidationFailures = finalSample
        .map((item) => ({
          itemId: item.itemId,
          ...validateCatalogValuesAgainstSchema(item.values as unknown as Record<string, unknown>, validationTargetSchema),
        }))
        .filter((v) => !v.valid);
      if (payloadValidationFailures.length > 0) {
        const msg = `Payload validation stopped test_import before writing any items: ${payloadValidationFailures.length} invalid payload(s).`;
        await recordRunFinish(supabase, runId, {
          status: 'failed',
          items_scanned: rawScanned,
          items_failed: payloadValidationFailures.length,
          error_summary: msg,
          metadata: {
            writesPerformed: 0,
            payloadValidationFailures: payloadValidationFailures.slice(0, 20),
          },
        });
        return jsonResponse(400, {
          ok: false,
          action: 'test_import',
          runId,
          writesPerformed: 0,
          payloadValidationFailures: payloadValidationFailures.slice(0, 20),
          error: msg,
        });
      }

      const batchResult = await recombee.setItemValuesBatch(
        finalSample.map((item) => ({ itemId: item.itemId, values: item.values as unknown as Record<string, unknown> })),
        { batchSize: requestedSampleSize, cascadeCreate: true },
      );

      // Verify every batch-accepted item by reading it back and comparing exact sourceHash.
      const expectedById = new Map(finalSample.map((item) => [item.itemId, item]));
      const verifiedIds: string[] = [];
      const verificationFailures: Array<{ itemId: string; reason: string }> = [];
      const verificationFailureMap = new Map<string, string>();

      for (const itemId of batchResult.succeeded) {
        const expected = expectedById.get(itemId);
        if (!expected) {
          const reason = 'Read-back verification failed: item missing from expected sample map.';
          verificationFailures.push({ itemId, reason });
          verificationFailureMap.set(itemId, reason);
          continue;
        }
        try {
          const remote = await recombee.getItemValues(itemId);
          if (!remote) {
            const reason = 'Read-back returned 404 (item not found in Recombee).';
            verificationFailures.push({ itemId, reason });
            verificationFailureMap.set(itemId, reason);
          } else if (typeof remote.sourceHash !== 'string') {
            const reason = 'Missing sourceHash on read-back.';
            verificationFailures.push({ itemId, reason });
            verificationFailureMap.set(itemId, reason);
          } else if (remote.sourceHash !== expected.sourceHash) {
            const reason = `sourceHash mismatch on read-back (expected ${expected.sourceHash.slice(0, 12)}..., got ${remote.sourceHash.slice(0, 12)}...).`;
            verificationFailures.push({ itemId, reason });
            verificationFailureMap.set(itemId, reason);
          } else {
            verifiedIds.push(itemId);
          }
        } catch (err) {
          const reason = err instanceof Error ? err.message : 'Read-back failed.';
          verificationFailures.push({ itemId, reason });
          verificationFailureMap.set(itemId, reason);
        }
      }

      const failedMap = new Map(
        batchResult.failed.map((f) => [f.itemId, `HTTP ${f.code} (${f.method} ${f.path}): ${f.error}`]),
      );
      await upsertIndexRows(
        supabase,
        finalSample.map((item) => {
          const batchErr = failedMap.get(item.itemId);
          const verifyErr = verificationFailureMap.get(item.itemId);
          const failureReason = batchErr ?? verifyErr;
          return failureReason
            ? { item, sync_status: 'failed' as const, last_error: failureReason, incrementRetry: true }
            : { item, sync_status: 'synced' as const };
        }),
      );

      const indexCounts = await computeIndexCounts(supabase);
      await supabase
        .from('recombee_sync_state')
        .update({
          seeded_counts: summarizeSeededCounts(indexCounts),
          // Explicitly keep fullSeedApproved FALSE after test_import
        })
        .eq('job_name', JOB_NAME);

      const totalFailures = batchResult.failed.length + verificationFailures.length;
      const status = batchResult.quotaExceeded
        ? 'stopped_quota'
        : totalFailures > 0
          ? 'partial'
          : 'completed';

      await recordRunFinish(supabase, runId, {
        status,
        items_scanned: rawScanned,
        items_upserted: verifiedIds.length,
        items_failed: totalFailures,
        error_summary:
          batchResult.quotaErrorMessage ??
          (batchResult.failed.length > 0
            ? `First batch failure (${batchResult.failed[0].itemId}, HTTP ${batchResult.failed[0].code}): ${batchResult.failed[0].error}`
            : verificationFailures.length > 0
              ? `${verificationFailures.length} item(s) failed read-back verification.`
              : null),
        metadata: {
          sampleSize: finalSample.length,
          requestedSampleSize,
          batchAcceptedCount: batchResult.succeeded.length,
          batchFailedCount: batchResult.failed.length,
          batchFailures: batchResult.failed.slice(0, 20),
          verifiedCount: verifiedIds.length,
          verificationFailureCount: verificationFailures.length,
          verificationFailures: verificationFailures.slice(0, 20),
          fullSeedApproved: false,
        },
      });

      return jsonResponse(batchResult.quotaExceeded ? 409 : 200, {
        ok: status === 'completed',
        action: 'test_import',
        runId,
        hardCap: TEST_IMPORT_HARD_CAP,
        requestedSampleSize,
        attemptedCount: finalSample.length,
        batchAcceptedCount: batchResult.succeeded.length,
        importedCount: verifiedIds.length,
        failedCount: totalFailures,
        batchFailures: batchResult.failed.slice(0, 20),
        verifiedReadBackCount: verifiedIds.length,
        verificationFailures: verificationFailures.slice(0, 20),
        quotaExceeded: batchResult.quotaExceeded,
        quotaErrorMessage: batchResult.quotaErrorMessage ?? null,
        fullSeedTriggered: false,
        nextStep: 'Inspect the imported items in Recombee and approve fullSeedApproved=true before running action="seed".',
        schema: schemaResult,
        personalUserDataTransferred: false,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Test import failed.';
      const quota = isQuotaExceededError(err);
      await recordRunFinish(supabase, runId, {
        status: quota ? 'stopped_quota' : 'failed',
        error_summary: msg,
      }).catch(() => {});
      return jsonResponse(quota ? 409 : 502, { ok: false, action: 'test_import', runId, quotaExceeded: quota, error: msg });
    } finally {
      await releaseLease(supabase, leaseOwner).catch(() => {});
    }
  }

  if (action === 'seed') {
    const approvedInDb = Boolean(state?.config?.fullSeedApproved);
    if (!body.confirmFullSeed || !approvedInDb) {
      const runId = newRunId('seed');
      await recordRunStart(supabase, runId, 'seed', false, targets).catch(() => {});
      await recordRunFinish(supabase, runId, {
        status: 'rejected',
        error_summary: 'Full seed blocked until explicit approval (confirmFullSeed=true AND recombee_sync_state.config.fullSeedApproved=true).',
      }).catch(() => {});
      return jsonResponse(403, {
        ok: false,
        action: 'seed',
        runId,
        error: 'Full 6,500 seed is locked pending explicit approval. Verify the 50-item test import first, set fullSeedApproved=true in recombee_sync_state.config, and pass confirmFullSeed=true.',
      });
    }

    if (maxItemsLimit === null) {
      const runId = newRunId('seed');
      const msg =
        'Full seed rejected: the account catalogue item limit must be configured first. Set a valid positive integer for RECOMBEE_MAX_ITEMS or recombee_sync_state.max_items_limit before running action="seed".';
      await recordRunStart(supabase, runId, 'seed', false, targets).catch(() => {});
      await recordRunFinish(supabase, runId, {
        status: 'rejected',
        error_summary: msg,
      }).catch(() => {});
      return jsonResponse(409, {
        ok: false,
        action: 'seed',
        runId,
        writesPerformed: 0,
        error: msg,
      });
    }

    const runId = newRunId('seed');
    const leaseOwner = runId;
    const lease = await acquireLease(supabase, leaseOwner);
    if (!lease.acquired) {
      return jsonResponse(409, {
        ok: false,
        action: 'seed',
        error: `Another sync job holds the lease until ${lease.lockedUntil}.`,
      });
    }

    try {
      await recordRunStart(supabase, runId, 'seed', false, targets);

      // Check existing Recombee item count and quota BEFORE any schema or item writes.
      const maxPagesPerBucket = Math.max(1, Math.min(200, body.maxPagesPerBucket ?? 20));
      const chunkSize = Math.max(1, Math.min(500, body.chunkSize ?? state?.config?.batchSize ?? 250));
      const startPage = state?.cursor_page ?? 1;

      const preflightInventory = await recombee.listAllItemIds({ hardCap: 20_000 });
      if (preflightInventory.truncated) {
        const msg = `Count guard stopped seed before writing any items: Recombee item count is incomplete (stopped at pagination hard cap of ${preflightInventory.count} items). Quota clearance cannot be confirmed.`;
        await recordRunFinish(supabase, runId, {
          status: 'stopped_quota',
          error_summary: msg,
          metadata: {
            currentCount: { count: preflightInventory.count, truncated: preflightInventory.truncated },
            itemCountComplete: false,
            writesPerformed: 0,
          },
        });
        return jsonResponse(409, {
          ok: false,
          action: 'seed',
          runId,
          itemCountComplete: false,
          quotaExceeded: false,
          writesPerformed: 0,
          error: msg,
        });
      }

      const { selection, pagesScanned, rawScanned } = await discoverCandidates(tmdb, targets, {
        maxPagesPerBucket,
        startPage,
        enrichDetails: Boolean(body.enrichDetails),
      });

      const existingHashes = await fetchExistingHashes(
        supabase,
        selection.all.map((i) => i.itemId),
      );
      const missingFromRecombeeButSyncedInDb: string[] = [];
      const toUpload = selection.all.filter((item) => {
        const hashMatches = existingHashes.get(item.itemId) === item.sourceHash;
        const existsInRecombee = preflightInventory.ids.has(item.itemId);
        if (hashMatches && !existsInRecombee) {
          missingFromRecombeeButSyncedInDb.push(item.itemId);
          return true;
        }
        return !hashMatches;
      });
      const skippedUnchanged = selection.all.length - toUpload.length;

      let overlappingExistingUploadCount = 0;
      for (const item of toUpload) {
        if (preflightInventory.ids.has(item.itemId)) {
          overlappingExistingUploadCount++;
        }
      }
      const netNewToCreate = toUpload.length - overlappingExistingUploadCount;
      const projectedFinalCount = preflightInventory.count + netNewToCreate;

      if (projectedFinalCount > maxItemsLimit) {
        const msg = `Quota guard stopped seed: projected final count (${projectedFinalCount}) = existing (${preflightInventory.count}) + net new (${netNewToCreate}) [pending uploads ${toUpload.length}, overlapping existing ${overlappingExistingUploadCount}, reconciled missing ${missingFromRecombeeButSyncedInDb.length}] > maxItemsLimit (${maxItemsLimit}).`;
        await recordRunFinish(supabase, runId, {
          status: 'stopped_quota',
          items_scanned: rawScanned,
          items_skipped: skippedUnchanged,
          error_summary: msg,
          metadata: {
            existingItemCount: preflightInventory.count,
            pendingUploadCount: toUpload.length,
            overlappingExistingUploadCount,
            reconciledMissingCount: missingFromRecombeeButSyncedInDb.length,
            netNewToCreate,
            projectedFinalCount,
            maxItemsLimit,
          },
        });
        return jsonResponse(409, {
          ok: false,
          action: 'seed',
          runId,
          quotaExceeded: true,
          writesPerformed: 0,
          existingItemCount: preflightInventory.count,
          pendingUploadCount: toUpload.length,
          overlappingExistingUploadCount,
          reconciledMissingCount: missingFromRecombeeButSyncedInDb.length,
          netNewToCreate,
          projectedFinalCount,
          maxItemsLimit,
          error: msg,
        });
      }

      const schemaResult = await recombee.ensureSchema(RECOMBEE_CATALOG_SCHEMA);
      if (schemaResult.mismatched.length > 0) {
        const msg = `Schema mismatch halted seed: ${JSON.stringify(schemaResult.mismatched)}`;
        await recordRunFinish(supabase, runId, { status: 'failed', error_summary: msg });
        return jsonResponse(409, { ok: false, action: 'seed', runId, error: msg });
      }

      const batchResult = await recombee.setItemValuesBatch(
        toUpload.map((item) => ({ itemId: item.itemId, values: item.values as unknown as Record<string, unknown> })),
        { batchSize: chunkSize, cascadeCreate: true },
      );

      const failedMap = new Map(batchResult.failed.map((f) => [f.itemId, f.error]));
      await upsertIndexRows(
        supabase,
        toUpload.map((item) => {
          const failErr = failedMap.get(item.itemId);
          return failErr
            ? { item, sync_status: 'failed' as const, last_error: failErr, incrementRetry: true }
            : { item, sync_status: 'synced' as const };
        }),
      );

      const indexCounts = await computeIndexCounts(supabase);
      const seededCounts = summarizeSeededCounts(indexCounts);
      const nextCursorPage = startPage + Math.max(...Object.values(pagesScanned), 0);

      await supabase
        .from('recombee_sync_state')
        .update({
          cursor_page: batchResult.quotaExceeded ? startPage : nextCursorPage,
          seeded_counts: seededCounts,
          last_completed_at: new Date().toISOString(),
        })
        .eq('job_name', JOB_NAME);

      const status = batchResult.quotaExceeded
        ? 'stopped_quota'
        : batchResult.failed.length > 0
          ? 'partial'
          : 'completed';

      await recordRunFinish(supabase, runId, {
        status,
        items_scanned: rawScanned,
        items_upserted: batchResult.succeeded.length,
        items_skipped: skippedUnchanged + selection.duplicatesSkipped + selection.invalidIdsSkipped,
        items_failed: batchResult.failed.length,
        error_summary: batchResult.quotaErrorMessage ?? null,
        metadata: {
          pagesScanned,
          seededCounts,
          nextCursorPage,
          reconciledMissingCount: missingFromRecombeeButSyncedInDb.length,
        },
      });

      return jsonResponse(batchResult.quotaExceeded ? 409 : 200, {
        ok: status === 'completed',
        action: 'seed',
        runId,
        status,
        upserted: batchResult.succeeded.length,
        skippedUnchanged,
        reconciledMissingCount: missingFromRecombeeButSyncedInDb.length,
        failed: batchResult.failed.length,
        quotaExceeded: batchResult.quotaExceeded,
        quotaErrorMessage: batchResult.quotaErrorMessage ?? null,
        seededCounts,
        nextCursorPage,
        personalUserDataTransferred: false,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Seed failed.';
      const quota = isQuotaExceededError(err);
      await recordRunFinish(supabase, runId, {
        status: quota ? 'stopped_quota' : 'failed',
        error_summary: msg,
      }).catch(() => {});
      return jsonResponse(quota ? 409 : 502, { ok: false, action: 'seed', runId, quotaExceeded: quota, error: msg });
    } finally {
      await releaseLease(supabase, leaseOwner).catch(() => {});
    }
  }

  // retry_failed
  const runId = newRunId('retry_failed');
  const leaseOwner = runId;
  const lease = await acquireLease(supabase, leaseOwner);
  if (!lease.acquired) {
    return jsonResponse(409, {
      ok: false,
      action: 'retry_failed',
      error: `Another sync job holds the lease until ${lease.lockedUntil}.`,
    });
  }

  try {
    await recordRunStart(supabase, runId, 'retry_failed', false, targets);
    const maxRetriesPerItem = Math.max(1, Math.min(10, body.maxRetriesPerItem ?? 5));
    const retryLimit = Math.max(1, Math.min(100, body.retryLimit ?? 50));

    const { data: failedRows, error } = await supabase
      .from('recombee_catalog_index')
      .select('item_id, media_type, tmdb_id, retry_count')
      .eq('sync_status', 'failed')
      .lt('retry_count', maxRetriesPerItem)
      .order('updated_at', { ascending: true })
      .limit(retryLimit);

    if (error) {
      throw new Error(`Failed querying failed items: ${error.message}`);
    }

    const rows = failedRows ?? [];
    if (rows.length === 0) {
      await recordRunFinish(supabase, runId, { status: 'completed', items_scanned: 0 });
      return jsonResponse(200, {
        ok: true,
        action: 'retry_failed',
        runId,
        retried: 0,
        succeeded: 0,
        failed: 0,
        personalUserDataTransferred: false,
      });
    }

    const nowIso = new Date().toISOString();
    const mapped: MappedCatalogItem[] = [];
    const tmdbFailures: Array<{ itemId: string; mediaType: MediaType; tmdbId: number; error: string }> = [];

    for (const row of rows) {
      const mediaType: MediaType = row.media_type === 'tv' ? 'tv' : 'movie';
      const tmdbId = Number(row.tmdb_id);
      try {
        const detail = await tmdb.fetchItemDetail(mediaType, tmdbId);
        mapped.push(await mapTmdbToRecombeeItem(detail, mediaType, nowIso));
      } catch (err) {
        tmdbFailures.push({
          itemId: String(row.item_id),
          mediaType,
          tmdbId,
          error: err instanceof Error ? err.message : 'TMDB fetch failed.',
        });
      }
    }

    const batchResult = await recombee.setItemValuesBatch(
      mapped.map((item) => ({ itemId: item.itemId, values: item.values as unknown as Record<string, unknown> })),
      { batchSize: Math.min(100, mapped.length || 1), cascadeCreate: true },
    );

    const failedMap = new Map(
      batchResult.failed.map((f) => [f.itemId, `HTTP ${f.code} (${f.method} ${f.path}): ${f.error}`]),
    );
    await upsertIndexRows(
      supabase,
      mapped.map((item) => {
        const failErr = failedMap.get(item.itemId);
        return failErr
          ? { item, sync_status: 'failed' as const, last_error: failErr, incrementRetry: true }
          : { item, sync_status: 'synced' as const };
      }),
    );

    for (const tf of tmdbFailures) {
      await supabase
        .from('recombee_catalog_index')
        .update({
          retry_count: (Number(rows.find((r) => r.item_id === tf.itemId)?.retry_count ?? 0)) + 1,
          last_error: tf.error.slice(0, 500),
        })
        .eq('item_id', tf.itemId);
    }

    const totalFailed = batchResult.failed.length + tmdbFailures.length;
    const status = batchResult.quotaExceeded ? 'stopped_quota' : totalFailed > 0 ? 'partial' : 'completed';

    await recordRunFinish(supabase, runId, {
      status,
      items_scanned: rows.length,
      items_upserted: batchResult.succeeded.length,
      items_failed: totalFailed,
      error_summary:
        batchResult.quotaErrorMessage ??
        (batchResult.failed.length > 0
          ? `First batch failure (${batchResult.failed[0].itemId}, HTTP ${batchResult.failed[0].code}): ${batchResult.failed[0].error}`
          : null),
      metadata: {
        batchFailures: batchResult.failed.slice(0, 20),
        tmdbFailureCount: tmdbFailures.length,
      },
    });

    return jsonResponse(batchResult.quotaExceeded ? 409 : 200, {
      ok: status === 'completed',
      action: 'retry_failed',
      runId,
      retried: rows.length,
      succeeded: batchResult.succeeded.length,
      failed: totalFailed,
      batchFailures: batchResult.failed.slice(0, 20),
      quotaExceeded: batchResult.quotaExceeded,
      personalUserDataTransferred: false,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Retry failed.';
    const quota = isQuotaExceededError(err);
    await recordRunFinish(supabase, runId, {
      status: quota ? 'stopped_quota' : 'failed',
      error_summary: msg,
    }).catch(() => {});
    return jsonResponse(quota ? 409 : 502, { ok: false, action: 'retry_failed', runId, quotaExceeded: quota, error: msg });
  } finally {
    await releaseLease(supabase, leaseOwner).catch(() => {});
  }
}

Deno.serve(handleRequest);
