/**
 * ULTRA+ Community — V4 Fenced Social Storage Cleanup & Reconciliation Engine
 *
 * Shared, runtime-portable module used by:
 *   - Supabase Edge Function: `supabase/functions/social-storage-cleanup/index.ts`
 *   - Node.js CLI / scheduled worker: `scripts/social_storage_cleanup_worker.ts`
 *   - Offline verification suite: `scripts/test_social_storage_cleanup.ts`
 *
 * Matches the exact RPC names, parameter names, and state machine defined in:
 *   `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql`
 *
 *   1. `social_cleanup_expired_artifacts_v2()`
 *   2. `social_claim_storage_cleanup_batch_v4(p_limit, p_lease_seconds)`
 *   3. `social_reverify_storage_cleanup_claim(p_id, p_claim_token)`
 *   4. `social_complete_storage_cleanup_claim(p_id, p_claim_token)`
 *   5. `social_fail_storage_cleanup_claim(p_id, p_claim_token, p_error)`
 *   6. `social_is_storage_path_referenced(p_bucket_id, p_storage_path)`
 *
 * Safety invariants:
 *   - NEVER invokes deprecated unfenced RPCs (`social_claim_storage_cleanup_batch`,
 *     `social_mark_storage_cleanup_done`, `social_record_storage_cleanup_error`).
 *   - NEVER automatically reclaims an expired `'deleting'` row.
 *   - NEVER blindly retries ambiguous Storage deletion failures (timeouts, network
 *     resets, HTTP 500/502/504, unknown errors).
 *   - Treats HTTP 404 / Object not found as deletion success per V4 protocol.
 *   - Requires live Storage verification, reference checks, active-report checks,
 *     optimistic locking (`updated_at`), and explicit operator attestation before
 *     any manual reconciliation (`mark_completed`, `cancel_referenced`, `requeue_pending`).
 */

export const SOCIAL_CLEANUP_BUCKETS = [
  'social-avatars',
  'social-post-media',
  'social-story-media',
] as const;

export type SocialCleanupBucket = (typeof SOCIAL_CLEANUP_BUCKETS)[number];

export type CleanupJobState =
  | 'pending'
  | 'claimed'
  | 'deleting'
  | 'completed'
  | 'cancelled'
  | 'dead_letter';

export type ReconciliationTargetState = 'deleting' | 'dead_letter';

export type ReconciliationAction =
  | 'mark_completed'
  | 'cancel_referenced'
  | 'requeue_pending';

export type StorageObjectStatus = 'exists' | 'absent' | 'unknown';

export type RecommendedReconciliationAction =
  | 'cancel_still_referenced'
  | 'mark_completed_object_absent'
  | 'requeue_pending_after_verification'
  | 'hold_manual_investigation';

export const DEFAULT_BATCH_LIMIT = 25;
export const MAX_BATCH_LIMIT = 500;
export const DEFAULT_LEASE_SECONDS = 600;
export const MIN_LEASE_SECONDS = 60;
export const MAX_LEASE_SECONDS = 3600;
export const DEFAULT_CONCURRENCY = 3;
export const MAX_CONCURRENCY = 10;
export const DEFAULT_MAX_REMOVE_RETRIES = 2;
export const MAX_REMOVE_RETRIES = 3;
export const DEFAULT_RETRY_BASE_MS = 250;
export const MAX_RETRY_DELAY_MS = 5000;
export const DEFAULT_REMOVE_TIMEOUT_MS = 15_000;
export const DEFAULT_MIN_LEASE_HEADROOM_MS = 15_000;
export const DEFAULT_REVERIFY_MIN_HEADROOM_MS = 5_000;
export const DEFAULT_RECONCILE_INSPECT_LIMIT = 50;
export const MAX_RECONCILE_INSPECT_LIMIT = 200;
export const DEFAULT_REQUEUE_COOLDOWN_SECONDS = 900; // 15 minutes
export const MAX_QUEUE_ATTEMPTS = 10;

const BUCKET_SET = new Set<string>(SOCIAL_CLEANUP_BUCKETS);
const ACTIVE_REPORT_STATUSES = ['open', 'reviewing', 'escalated'] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CleanupLogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  event: string;
  runId: string;
  jobId?: string;
  bucketId?: string;
  storagePath?: string;
  state?: string;
  attempts?: number;
  outcome?: string;
  durationMs?: number;
  error?: string;
  details?: Record<string, unknown>;
}

export type CleanupLogger = (entry: CleanupLogEntry) => void;

export function defaultJsonLogger(entry: CleanupLogEntry): void {
  const line = JSON.stringify(entry);
  if (entry.level === 'error') {
    console.error(line);
  } else if (entry.level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export interface ClaimedCleanupRow {
  id: string;
  bucket_id: string;
  storage_path: string;
  reason: string;
  attempts: number;
  claim_token: string;
  claim_expires_at: string;
}

export interface CleanupQueueRecord {
  id: string;
  bucket_id: string;
  storage_path: string;
  reason: string;
  source_id: string | null;
  state: CleanupJobState;
  eligible_at: string;
  claim_token: string | null;
  claim_expires_at: string | null;
  attempts: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
  last_attempt_at: string | null;
  processed_at: string | null;
}

export interface ExpiredArtifactsResult {
  deleted_stories: number;
  deleted_signals: number;
  queued_storage_objects: number;
}

export interface StorageRemoveResult {
  ok: boolean;
  notFound?: boolean;
  statusCode?: number;
  errorMessage?: string;
  retryable?: boolean;
}

export interface StorageProbeResult {
  status: StorageObjectStatus;
  errorMessage?: string;
}

export interface SocialCleanupClient {
  cleanupExpiredArtifactsV2(): Promise<ExpiredArtifactsResult>;
  claimBatchV4(pLimit: number, pLeaseSeconds: number): Promise<ClaimedCleanupRow[]>;
  reverifyClaim(pId: string, pClaimToken: string): Promise<boolean>;
  completeClaim(pId: string, pClaimToken: string): Promise<boolean>;
  failClaim(pId: string, pClaimToken: string, pError: string): Promise<boolean>;
  isStoragePathReferenced(pBucketId: string, pStoragePath: string): Promise<boolean>;
  hasActiveStoryReport(storyId: string): Promise<boolean>;
  removeStorageObject(bucketId: string, storagePath: string, timeoutMs: number): Promise<StorageRemoveResult>;
  probeStorageObject(bucketId: string, storagePath: string): Promise<StorageProbeResult>;
  listReconciliationCandidates(options: {
    state?: ReconciliationTargetState | 'all';
    bucketId?: SocialCleanupBucket;
    limit: number;
  }): Promise<CleanupQueueRecord[]>;
  getQueueRecordById(id: string): Promise<CleanupQueueRecord | null>;
  applyReconciliationUpdate(params: {
    id: string;
    expectedState: ReconciliationTargetState;
    expectedUpdatedAt: string;
    patch: {
      state: 'completed' | 'cancelled' | 'pending';
      processed_at: string | null;
      eligible_at?: string;
      attempts?: number;
      claim_token: null;
      claim_expires_at: null;
      last_error: string;
    };
  }): Promise<{ updated: boolean; record: CleanupQueueRecord | null }>;
}

/**
 * Minimal structural interface satisfied by `@supabase/supabase-js` v2 `SupabaseClient`
 * (works identically with `jsr:@supabase/supabase-js@2` in Deno and npm in Node.js).
 */
export interface SupabaseClientLike {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>;
  from(table: string): any;
  storage: {
    from(bucket: string): {
      remove(paths: string[]): Promise<{ data: unknown; error: { message?: string; statusCode?: string | number; name?: string } | null }>;
      list(
        path?: string,
        options?: { limit?: number; offset?: number; search?: string },
      ): Promise<{ data: Array<{ name: string }> | null; error: { message?: string; statusCode?: string | number } | null }>;
    };
  };
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

export function isAllowedCleanupBucket(value: unknown): value is SocialCleanupBucket {
  return typeof value === 'string' && BUCKET_SET.has(value);
}

export function isSafeStoragePath(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed !== value) return false;
  if (trimmed.length > 512) return false;
  if (trimmed.startsWith('/') || trimmed.endsWith('/')) return false;
  if (trimmed.includes('\\') || trimmed.includes('\0') || trimmed.includes('..')) return false;
  if (/[\r\n\t]/.test(trimmed)) return false;
  const segments = trimmed.split('/');
  if (segments.some((s) => s.length === 0 || s === '.')) return false;
  return true;
}

export function sanitizeErrorMessage(err: unknown, maxLen = 400): string {
  const raw = err instanceof Error
    ? err.message
    : typeof err === 'string'
      ? err
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message: unknown }).message)
        : 'Unknown error';
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, 'Bearer [REDACTED]')
    .replace(/sb_secret_[A-Za-z0-9._\-]+/gi, '[REDACTED]')
    .replace(/sb_publishable_[A-Za-z0-9._\-]+/gi, '[REDACTED]')
    .replace(/eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}/g, '[REDACTED_JWT]')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen) || 'Unknown error';
}

function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(raw)));
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Operation aborted.'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Operation aborted.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function extractStatusCode(error: { statusCode?: string | number; message?: string } | null | undefined): number | undefined {
  if (!error) return undefined;
  if (typeof error.statusCode === 'number' && Number.isFinite(error.statusCode)) {
    return error.statusCode;
  }
  if (typeof error.statusCode === 'string' && /^\d{3}$/.test(error.statusCode.trim())) {
    return Number(error.statusCode.trim());
  }
  const msg = String(error.message ?? '');
  const match = msg.match(/\b(404|429|500|502|503|504)\b/);
  return match ? Number(match[1]) : undefined;
}

export function isNotFoundStorageError(error: { statusCode?: string | number; message?: string; name?: string } | null | undefined): boolean {
  if (!error) return false;
  const status = extractStatusCode(error);
  if (status === 404) return true;
  const msg = `${error.name ?? ''} ${error.message ?? ''}`.toLowerCase();
  return (
    msg.includes('not found') ||
    msg.includes('not_found') ||
    msg.includes('no such key') ||
    msg.includes('does not exist')
  );
}

/**
 * Only HTTP 429 (rate limited) and 503 (service unavailable before execution)
 * are treated as unambiguously retryable during an active in-flight claim.
 * Network timeouts, aborts, connection resets, 500, 502, and 504 are ambiguous
 * because the Storage backend may already be executing or have completed the delete.
 */
export function isUnambiguousRetryableStorageStatus(statusCode: number | undefined): boolean {
  return statusCode === 429 || statusCode === 503;
}

function splitStorageDirAndName(storagePath: string): { dir: string; fileName: string } {
  const idx = storagePath.lastIndexOf('/');
  if (idx === -1) return { dir: '', fileName: storagePath };
  return {
    dir: storagePath.slice(0, idx),
    fileName: storagePath.slice(idx + 1),
  };
}

function normalizeError(err: unknown): string {
  return sanitizeErrorMessage(err);
}

function unwrapSingleRow<T>(data: unknown): T | null {
  if (Array.isArray(data)) return (data[0] ?? null) as T | null;
  if (data && typeof data === 'object') return data as T;
  return null;
}

/**
 * Creates a `SocialCleanupClient` backed by a `service_role` Supabase client.
 * Uses ONLY V4 fenced RPCs — zero calls to legacy unfenced RPCs.
 */
export function createSupabaseCleanupClient(supabase: SupabaseClientLike): SocialCleanupClient {
  return {
    async cleanupExpiredArtifactsV2(): Promise<ExpiredArtifactsResult> {
      const { data, error } = await supabase.rpc('social_cleanup_expired_artifacts_v2');
      if (error) {
        throw new Error(`social_cleanup_expired_artifacts_v2 failed: ${sanitizeErrorMessage(error)}`);
      }
      const row = unwrapSingleRow<Record<string, unknown>>(data);
      return {
        deleted_stories: Number(row?.deleted_stories ?? 0),
        deleted_signals: Number(row?.deleted_signals ?? 0),
        queued_storage_objects: Number(row?.queued_storage_objects ?? 0),
      };
    },

    async claimBatchV4(pLimit: number, pLeaseSeconds: number): Promise<ClaimedCleanupRow[]> {
      const { data, error } = await supabase.rpc('social_claim_storage_cleanup_batch_v4', {
        p_limit: pLimit,
        p_lease_seconds: pLeaseSeconds,
      });
      if (error) {
        throw new Error(`social_claim_storage_cleanup_batch_v4 failed: ${sanitizeErrorMessage(error)}`);
      }
      if (!Array.isArray(data)) return [];
      return data as ClaimedCleanupRow[];
    },

    async reverifyClaim(pId: string, pClaimToken: string): Promise<boolean> {
      const { data, error } = await supabase.rpc('social_reverify_storage_cleanup_claim', {
        p_id: pId,
        p_claim_token: pClaimToken,
      });
      if (error) {
        throw new Error(`social_reverify_storage_cleanup_claim failed: ${sanitizeErrorMessage(error)}`);
      }
      return data === true;
    },

    async completeClaim(pId: string, pClaimToken: string): Promise<boolean> {
      const { data, error } = await supabase.rpc('social_complete_storage_cleanup_claim', {
        p_id: pId,
        p_claim_token: pClaimToken,
      });
      if (error) {
        throw new Error(`social_complete_storage_cleanup_claim failed: ${sanitizeErrorMessage(error)}`);
      }
      return data === true;
    },

    async failClaim(pId: string, pClaimToken: string, pError: string): Promise<boolean> {
      const { data, error } = await supabase.rpc('social_fail_storage_cleanup_claim', {
        p_id: pId,
        p_claim_token: pClaimToken,
        p_error: sanitizeErrorMessage(pError, 500),
      });
      if (error) {
        throw new Error(`social_fail_storage_cleanup_claim failed: ${sanitizeErrorMessage(error)}`);
      }
      return data === true;
    },

    async isStoragePathReferenced(pBucketId: string, pStoragePath: string): Promise<boolean> {
      const { data, error } = await supabase.rpc('social_is_storage_path_referenced', {
        p_bucket_id: pBucketId,
        p_storage_path: pStoragePath,
      });
      if (error) {
        throw new Error(`social_is_storage_path_referenced failed: ${sanitizeErrorMessage(error)}`);
      }
      return data === true;
    },

    async hasActiveStoryReport(storyId: string): Promise<boolean> {
      if (!isValidUuid(storyId)) return false;
      const { count, error } = await supabase
        .from('social_reports')
        .select('id', { count: 'exact', head: true })
        .eq('target_type', 'story')
        .eq('target_id', storyId)
        .in('status', [...ACTIVE_REPORT_STATUSES]);
      if (error) {
        throw new Error(`active story report check failed: ${sanitizeErrorMessage(error)}`);
      }
      return (count ?? 0) > 0;
    },

    async removeStorageObject(bucketId: string, storagePath: string, timeoutMs: number): Promise<StorageRemoveResult> {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const removePromise = supabase.storage.from(bucketId).remove([storagePath]);
        const timeoutPromise = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`storage_remove_timeout_after_${timeoutMs}ms`));
          }, timeoutMs);
        });
        const { error } = await Promise.race([removePromise, timeoutPromise]);
        if (!error) {
          return { ok: true };
        }
        if (isNotFoundStorageError(error)) {
          return { ok: true, notFound: true, statusCode: 404 };
        }
        const statusCode = extractStatusCode(error);
        return {
          ok: false,
          statusCode,
          errorMessage: sanitizeErrorMessage(error),
          retryable: isUnambiguousRetryableStorageStatus(statusCode),
        };
      } catch (err) {
        // Timeouts / network aborts / thrown errors are always treated as ambiguous (never blind-retried).
        return {
          ok: false,
          errorMessage: sanitizeErrorMessage(err),
          retryable: false,
        };
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    },

    async probeStorageObject(bucketId: string, storagePath: string): Promise<StorageProbeResult> {
      if (!isAllowedCleanupBucket(bucketId) || !isSafeStoragePath(storagePath)) {
        return { status: 'unknown', errorMessage: 'Invalid bucket or storage path.' };
      }
      try {
        const { dir, fileName } = splitStorageDirAndName(storagePath);
        const { data, error } = await supabase.storage.from(bucketId).list(dir, {
          limit: 100,
          search: fileName,
        });
        if (error) {
          return { status: 'unknown', errorMessage: sanitizeErrorMessage(error) };
        }
        const found = Array.isArray(data) && data.some((item) => item?.name === fileName);
        return { status: found ? 'exists' : 'absent' };
      } catch (err) {
        return { status: 'unknown', errorMessage: sanitizeErrorMessage(err) };
      }
    },

    async listReconciliationCandidates(options): Promise<CleanupQueueRecord[]> {
      const states: ReconciliationTargetState[] =
        !options.state || options.state === 'all' ? ['deleting', 'dead_letter'] : [options.state];
      let query = supabase
        .from('social_storage_cleanup_queue')
        .select(
          'id, bucket_id, storage_path, reason, source_id, state, eligible_at, claim_token, claim_expires_at, attempts, last_error, created_at, updated_at, last_attempt_at, processed_at',
        )
        .in('state', states)
        .order('updated_at', { ascending: true })
        .limit(clampInt(options.limit, DEFAULT_RECONCILE_INSPECT_LIMIT, 1, MAX_RECONCILE_INSPECT_LIMIT));
      if (options.bucketId) {
        query = query.eq('bucket_id', options.bucketId);
      }
      const { data, error } = await query;
      if (error) {
        throw new Error(`Failed querying social_storage_cleanup_queue: ${sanitizeErrorMessage(error)}`);
      }
      return Array.isArray(data) ? (data as CleanupQueueRecord[]) : [];
    },

    async getQueueRecordById(id: string): Promise<CleanupQueueRecord | null> {
      const { data, error } = await supabase
        .from('social_storage_cleanup_queue')
        .select(
          'id, bucket_id, storage_path, reason, source_id, state, eligible_at, claim_token, claim_expires_at, attempts, last_error, created_at, updated_at, last_attempt_at, processed_at',
        )
        .eq('id', id)
        .maybeSingle();
      if (error) {
        throw new Error(`Failed fetching cleanup job ${id}: ${sanitizeErrorMessage(error)}`);
      }
      return (data as CleanupQueueRecord | null) ?? null;
    },

    async applyReconciliationUpdate(params): Promise<{ updated: boolean; record: CleanupQueueRecord | null }> {
      const { data, error } = await supabase
        .from('social_storage_cleanup_queue')
        .update(params.patch)
        .eq('id', params.id)
        .eq('state', params.expectedState)
        .eq('updated_at', params.expectedUpdatedAt)
        .select(
          'id, bucket_id, storage_path, reason, source_id, state, eligible_at, claim_token, claim_expires_at, attempts, last_error, created_at, updated_at, last_attempt_at, processed_at',
        );
      if (error) {
        throw new Error(`Failed reconciling cleanup job ${params.id}: ${sanitizeErrorMessage(error)}`);
      }
      const rows = Array.isArray(data) ? (data as CleanupQueueRecord[]) : [];
      if (rows.length !== 1) {
        return { updated: false, record: null };
      }
      return { updated: true, record: rows[0] };
    },
  };
}

export interface CleanupCycleOptions {
  batchLimit?: number;
  leaseSeconds?: number;
  concurrency?: number;
  maxRemoveRetries?: number;
  retryBaseMs?: number;
  removeTimeoutMs?: number;
  minLeaseHeadroomMs?: number;
  reverifyMinHeadroomMs?: number;
  finalizeRpcRetries?: number;
  skipExpiredArtifactCleanup?: boolean;
  signal?: AbortSignal;
  now?: () => number;
  runId?: string;
}

export type CleanupJobOutcome =
  | 'completed'
  | 'completed_not_found'
  | 'failed_dead_letter'
  | 'reverify_declined'
  | 'claim_expired_before_reverify'
  | 'invalid_claim_row'
  | 'stale_token_on_finalize'
  | 'interrupted_fence_unresolved'
  | 'aborted_before_reverify';

export interface CleanupJobResult {
  jobId: string;
  bucketId: string;
  storagePath: string;
  attempts: number;
  outcome: CleanupJobOutcome;
  removeAttempts: number;
  durationMs: number;
  error?: string;
}

export interface CleanupCycleSummary {
  runId: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  aborted: boolean;
  expiredArtifacts: ExpiredArtifactsResult | null;
  claimedCount: number;
  counts: Record<CleanupJobOutcome, number>;
  jobs: CleanupJobResult[];
}

function emptyOutcomeCounts(): Record<CleanupJobOutcome, number> {
  return {
    completed: 0,
    completed_not_found: 0,
    failed_dead_letter: 0,
    reverify_declined: 0,
    claim_expired_before_reverify: 0,
    invalid_claim_row: 0,
    stale_token_on_finalize: 0,
    interrupted_fence_unresolved: 0,
    aborted_before_reverify: 0,
  };
}

async function callWithBoundedRetry<T>(
  fn: () => Promise<T>,
  retries: number,
  baseDelayMs: number,
  signal?: AbortSignal,
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= retries || signal?.aborted) {
        throw err;
      }
      const delay = Math.min(MAX_RETRY_DELAY_MS, baseDelayMs * Math.pow(2, attempt));
      attempt++;
      await sleep(delay, signal);
    }
  }
}

/**
 * Executes one complete V4 fenced cleanup cycle:
 *   1. `social_cleanup_expired_artifacts_v2()` (unless skipped)
 *   2. `social_claim_storage_cleanup_batch_v4(p_limit, p_lease_seconds)`
 *   3. Per-job (bounded concurrency):
 *      - Validate lease headroom & abort signal
 *      - `social_reverify_storage_cleanup_claim(p_id, p_claim_token)` (`claimed` -> `deleting`)
 *      - Validate bucket allowlist & path safety
 *      - `storage.remove([path])` (404 treated as success; only unambiguous 429/503 retried)
 *      - `social_complete_storage_cleanup_claim` or `social_fail_storage_cleanup_claim`
 */
export async function runSocialStorageCleanupCycle(
  client: SocialCleanupClient,
  options: CleanupCycleOptions = {},
  logger: CleanupLogger = defaultJsonLogger,
): Promise<CleanupCycleSummary> {
  const nowFn = options.now ?? (() => Date.now());
  const startedMs = nowFn();
  const runId = options.runId ?? `ssc_${startedMs}_${crypto.randomUUID().slice(0, 8)}`;
  const batchLimit = clampInt(options.batchLimit, DEFAULT_BATCH_LIMIT, 1, MAX_BATCH_LIMIT);
  const leaseSeconds = clampInt(options.leaseSeconds, DEFAULT_LEASE_SECONDS, MIN_LEASE_SECONDS, MAX_LEASE_SECONDS);
  const concurrency = clampInt(options.concurrency, DEFAULT_CONCURRENCY, 1, MAX_CONCURRENCY);
  const maxRemoveRetries = clampInt(options.maxRemoveRetries, DEFAULT_MAX_REMOVE_RETRIES, 0, MAX_REMOVE_RETRIES);
  const retryBaseMs = clampInt(options.retryBaseMs, DEFAULT_RETRY_BASE_MS, 0, 2000);
  const removeTimeoutMs = clampInt(options.removeTimeoutMs, DEFAULT_REMOVE_TIMEOUT_MS, 50, 60_000);
  const minLeaseHeadroomMs = clampInt(options.minLeaseHeadroomMs, DEFAULT_MIN_LEASE_HEADROOM_MS, 0, 300_000);
  const reverifyMinHeadroomMs = clampInt(options.reverifyMinHeadroomMs, DEFAULT_REVERIFY_MIN_HEADROOM_MS, 0, 120_000);
  const finalizeRpcRetries = clampInt(options.finalizeRpcRetries, 2, 0, 3);
  const signal = options.signal;

  const counts = emptyOutcomeCounts();
  const jobs: CleanupJobResult[] = [];
  let expiredArtifacts: ExpiredArtifactsResult | null = null;
  let aborted = Boolean(signal?.aborted);

  const emit = (entry: Omit<CleanupLogEntry, 'timestamp' | 'runId'>) => {
    logger({
      timestamp: new Date(nowFn()).toISOString(),
      runId,
      ...entry,
    });
  };

  emit({
    level: 'info',
    event: 'cleanup_cycle_start',
    details: { batchLimit, leaseSeconds, concurrency, maxRemoveRetries },
  });

  if (!options.skipExpiredArtifactCleanup && !signal?.aborted) {
    expiredArtifacts = await callWithBoundedRetry(
      () => client.cleanupExpiredArtifactsV2(),
      1,
      retryBaseMs,
      signal,
    );
    emit({
      level: 'info',
      event: 'expired_artifacts_cleaned',
      details: { ...expiredArtifacts },
    });
  }

  let claimed: ClaimedCleanupRow[] = [];
  if (!signal?.aborted) {
    claimed = await callWithBoundedRetry(
      () => client.claimBatchV4(batchLimit, leaseSeconds),
      1,
      retryBaseMs,
      signal,
    );
  } else {
    aborted = true;
  }

  emit({
    level: 'info',
    event: 'batch_claimed',
    details: { claimedCount: claimed.length },
  });

  async function processJob(row: ClaimedCleanupRow): Promise<CleanupJobResult> {
    const jobStart = nowFn();
    const baseMeta = {
      jobId: row?.id,
      bucketId: row?.bucket_id,
      storagePath: row?.storage_path,
      attempts: Number(row?.attempts ?? 0),
    };

    const finalize = (outcome: CleanupJobOutcome, removeAttempts: number, error?: string): CleanupJobResult => {
      const durationMs = Math.max(0, nowFn() - jobStart);
      counts[outcome]++;
      return {
        jobId: String(row?.id ?? ''),
        bucketId: String(row?.bucket_id ?? ''),
        storagePath: String(row?.storage_path ?? ''),
        attempts: Number(row?.attempts ?? 0),
        outcome,
        removeAttempts,
        durationMs,
        ...(error ? { error } : {}),
      };
    };

    // 1. Validate claim payload before touching DB/Storage
    const expiresMs = typeof row?.claim_expires_at === 'string' ? Date.parse(row.claim_expires_at) : NaN;
    if (!isValidUuid(row?.id) || !isValidUuid(row?.claim_token) || !Number.isFinite(expiresMs)) {
      emit({
        level: 'error',
        event: 'invalid_claim_row',
        ...baseMeta,
        outcome: 'invalid_claim_row',
      });
      return finalize('invalid_claim_row', 0, 'Claim row missing valid id, claim_token, or claim_expires_at.');
    }

    if (signal?.aborted) {
      aborted = true;
      emit({
        level: 'warn',
        event: 'aborted_before_reverify',
        ...baseMeta,
        outcome: 'aborted_before_reverify',
      });
      return finalize('aborted_before_reverify', 0);
    }

    // 2. Ensure lease has not expired before calling reverify
    if (expiresMs - nowFn() < reverifyMinHeadroomMs) {
      emit({
        level: 'warn',
        event: 'claim_expired_before_reverify',
        ...baseMeta,
        outcome: 'claim_expired_before_reverify',
      });
      return finalize('claim_expired_before_reverify', 0, 'Claim lease expired or insufficient headroom before reverify.');
    }

    // 3. Atomic pre-delete reverify & fence (`claimed` -> `deleting`)
    let reverified = false;
    try {
      reverified = await client.reverifyClaim(row.id, row.claim_token);
    } catch (err) {
      const msg = normalizeError(err);
      emit({
        level: 'error',
        event: 'reverify_rpc_error',
        ...baseMeta,
        outcome: 'reverify_declined',
        error: msg,
      });
      return finalize('reverify_declined', 0, msg);
    }

    if (!reverified) {
      emit({
        level: 'info',
        event: 'reverify_declined',
        ...baseMeta,
        outcome: 'reverify_declined',
      });
      return finalize('reverify_declined', 0);
    }

    // Past this point the row is fenced in `'deleting'` with `row.claim_token`.
    // Every exit path MUST call either completeClaim or failClaim with the exact token.
    const markFailedFenced = async (reason: string, removeAttempts: number): Promise<CleanupJobResult> => {
      try {
        const applied = await callWithBoundedRetry(
          () => client.failClaim(row.id, row.claim_token, reason),
          finalizeRpcRetries,
          retryBaseMs,
        );
        if (!applied) {
          emit({
            level: 'warn',
            event: 'stale_token_on_finalize',
            ...baseMeta,
            state: 'deleting',
            outcome: 'stale_token_on_finalize',
            error: reason,
          });
          return finalize('stale_token_on_finalize', removeAttempts, reason);
        }
        emit({
          level: 'error',
          event: 'job_failed_dead_letter',
          ...baseMeta,
          state: 'dead_letter',
          outcome: 'failed_dead_letter',
          error: reason,
          details: { removeAttempts },
        });
        return finalize('failed_dead_letter', removeAttempts, reason);
      } catch (err) {
        const finalizeErr = normalizeError(err);
        emit({
          level: 'error',
          event: 'interrupted_fence_unresolved',
          ...baseMeta,
          state: 'deleting',
          outcome: 'interrupted_fence_unresolved',
          error: `${reason} | fail_rpc_error: ${finalizeErr}`,
        });
        return finalize('interrupted_fence_unresolved', removeAttempts, `${reason} | fail_rpc_error: ${finalizeErr}`);
      }
    };

    // 4. Strict bucket allowlist & path safety before Storage API removal
    if (!isAllowedCleanupBucket(row.bucket_id) || !isSafeStoragePath(row.storage_path)) {
      return markFailedFenced('invalid_bucket_or_storage_path', 0);
    }

    // 5. Storage API delete (404 treated as success; only unambiguous 429/503 retried)
    let removeAttempts = 0;
    let lastResult: StorageRemoveResult | null = null;
    while (true) {
      removeAttempts++;
      lastResult = await client.removeStorageObject(row.bucket_id, row.storage_path, removeTimeoutMs);
      if (lastResult.ok) break;

      const remainingMs = expiresMs - nowFn();
      const canRetry =
        lastResult.retryable === true &&
        removeAttempts <= maxRemoveRetries &&
        remainingMs > minLeaseHeadroomMs &&
        !signal?.aborted;

      if (!canRetry) break;

      const delay = Math.min(MAX_RETRY_DELAY_MS, retryBaseMs * Math.pow(2, removeAttempts - 1));
      emit({
        level: 'warn',
        event: 'storage_remove_retry',
        ...baseMeta,
        state: 'deleting',
        details: {
          removeAttempt: removeAttempts,
          statusCode: lastResult.statusCode,
          delayMs: delay,
          remainingLeaseMs: remainingMs,
        },
        error: lastResult.errorMessage,
      });
      try {
        await sleep(delay, signal);
      } catch {
        aborted = true;
        break;
      }
    }

    if (!lastResult || !lastResult.ok) {
      const failReason = lastResult?.errorMessage
        ? `storage_remove_failed${lastResult.statusCode ? `_http_${lastResult.statusCode}` : ''}: ${lastResult.errorMessage}`
        : 'storage_remove_failed: unknown_error';
      return markFailedFenced(failReason, removeAttempts);
    }

    // 6. Fenced completion (`deleting` -> `completed`)
    const outcome: CleanupJobOutcome = lastResult.notFound ? 'completed_not_found' : 'completed';
    try {
      const completed = await callWithBoundedRetry(
        () => client.completeClaim(row.id, row.claim_token),
        finalizeRpcRetries,
        retryBaseMs,
      );
      if (!completed) {
        emit({
          level: 'warn',
          event: 'stale_token_on_finalize',
          ...baseMeta,
          state: 'deleting',
          outcome: 'stale_token_on_finalize',
        });
        return finalize('stale_token_on_finalize', removeAttempts, 'complete_rpc_returned_false');
      }
      emit({
        level: 'info',
        event: outcome === 'completed_not_found' ? 'job_completed_not_found' : 'job_completed',
        ...baseMeta,
        state: 'completed',
        outcome,
        durationMs: Math.max(0, nowFn() - jobStart),
        details: { removeAttempts },
      });
      return finalize(outcome, removeAttempts);
    } catch (err) {
      const msg = normalizeError(err);
      emit({
        level: 'error',
        event: 'interrupted_fence_unresolved',
        ...baseMeta,
        state: 'deleting',
        outcome: 'interrupted_fence_unresolved',
        error: `storage_deleted_but_complete_rpc_failed: ${msg}`,
      });
      return finalize('interrupted_fence_unresolved', removeAttempts, `storage_deleted_but_complete_rpc_failed: ${msg}`);
    }
  }

  // Bounded worker-pool execution
  let cursor = 0;
  const workerCount = Math.min(concurrency, claimed.length);
  const results = new Array<CleanupJobResult>(claimed.length);

  async function workerLoop(): Promise<void> {
    while (true) {
      const index = cursor++;
      if (index >= claimed.length) return;
      results[index] = await processJob(claimed[index]);
    }
  }

  if (workerCount > 0) {
    await Promise.all(Array.from({ length: workerCount }, () => workerLoop()));
    jobs.push(...results);
  }

  const finishedMs = nowFn();
  const summary: CleanupCycleSummary = {
    runId,
    startedAt: new Date(startedMs).toISOString(),
    finishedAt: new Date(finishedMs).toISOString(),
    durationMs: Math.max(0, finishedMs - startedMs),
    aborted,
    expiredArtifacts,
    claimedCount: claimed.length,
    counts,
    jobs,
  };

  emit({
    level: counts.interrupted_fence_unresolved > 0 ? 'error' : 'info',
    event: 'cleanup_cycle_complete',
    durationMs: summary.durationMs,
    details: {
      aborted: summary.aborted,
      claimedCount: summary.claimedCount,
      counts: summary.counts,
    },
  });

  return summary;
}

export interface InspectReconciliationOptions {
  state?: ReconciliationTargetState | 'all';
  bucketId?: SocialCleanupBucket;
  limit?: number;
  probeStorage?: boolean;
  now?: () => number;
}

export interface ReconciliationItemReport {
  id: string;
  state: CleanupJobState;
  bucketId: string;
  storagePath: string;
  reason: string;
  sourceId: string | null;
  attempts: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  lastAttemptAt: string | null;
  claimExpiresAt: string | null;
  ageSeconds: number;
  leaseExpired: boolean | null;
  storageObjectStatus: StorageObjectStatus;
  storageProbeError: string | null;
  isReferenced: boolean | null;
  hasActiveStoryReport: boolean | null;
  recommendedAction: RecommendedReconciliationAction;
  guidance: string;
}

export interface ReconciliationInspectionReport {
  inspectedAt: string;
  total: number;
  byState: { deleting: number; dead_letter: number };
  byRecommendedAction: Record<RecommendedReconciliationAction, number>;
  items: ReconciliationItemReport[];
}

function classifyReconciliationItem(params: {
  state: CleanupJobState;
  leaseExpired: boolean | null;
  storageObjectStatus: StorageObjectStatus;
  isReferenced: boolean | null;
  hasActiveStoryReport: boolean | null;
}): { recommendedAction: RecommendedReconciliationAction; guidance: string } {
  if (params.isReferenced === true || params.hasActiveStoryReport === true) {
    return {
      recommendedAction: 'cancel_still_referenced',
      guidance: 'Object is referenced or attached to an active Story report. Do NOT delete; reconcile via cancel_referenced.',
    };
  }
  if (params.state === 'deleting' && params.leaseExpired === false) {
    return {
      recommendedAction: 'hold_manual_investigation',
      guidance: 'Claim lease has not expired yet; an external Storage delete may still be in flight. Wait until lease expiry.',
    };
  }
  if (params.storageObjectStatus === 'unknown' || params.isReferenced === null) {
    return {
      recommendedAction: 'hold_manual_investigation',
      guidance: 'Live Storage existence or reference check was inconclusive. Verify manually before reconciling.',
    };
  }
  if (params.storageObjectStatus === 'absent') {
    return {
      recommendedAction: 'mark_completed_object_absent',
      guidance: 'Object is absent from Storage and unreferenced. Safe to reconcile via mark_completed.',
    };
  }
  return {
    recommendedAction: 'requeue_pending_after_verification',
    guidance:
      params.state === 'deleting'
        ? 'Object still exists and is unreferenced, and lease is expired. Confirm the prior HTTP delete has ended before manual requeue_pending.'
        : 'Object still exists and is unreferenced. Safe to manually requeue_pending (pass resetAttempts: true if attempts >= 10).',
  };
}

export async function inspectCleanupReconciliationQueue(
  client: SocialCleanupClient,
  options: InspectReconciliationOptions = {},
): Promise<ReconciliationInspectionReport> {
  const nowMs = (options.now ?? (() => Date.now()))();
  const limit = clampInt(options.limit, DEFAULT_RECONCILE_INSPECT_LIMIT, 1, MAX_RECONCILE_INSPECT_LIMIT);
  const probeStorage = options.probeStorage !== false;

  const rows = await client.listReconciliationCandidates({
    state: options.state ?? 'all',
    bucketId: options.bucketId,
    limit,
  });

  const byState = { deleting: 0, dead_letter: 0 };
  const byRecommendedAction: Record<RecommendedReconciliationAction, number> = {
    cancel_still_referenced: 0,
    mark_completed_object_absent: 0,
    requeue_pending_after_verification: 0,
    hold_manual_investigation: 0,
  };

  const items: ReconciliationItemReport[] = [];

  for (const row of rows) {
    if (row.state === 'deleting') byState.deleting++;
    if (row.state === 'dead_letter') byState.dead_letter++;

    const refTimeMs = Date.parse(row.last_attempt_at || row.updated_at || row.created_at);
    const ageSeconds = Number.isFinite(refTimeMs) ? Math.max(0, Math.floor((nowMs - refTimeMs) / 1000)) : 0;
    const leaseExpMs = row.claim_expires_at ? Date.parse(row.claim_expires_at) : NaN;
    const leaseExpired = row.state === 'deleting'
      ? (Number.isFinite(leaseExpMs) ? leaseExpMs <= nowMs : null)
      : null;

    let storageObjectStatus: StorageObjectStatus = 'unknown';
    let storageProbeError: string | null = null;
    if (probeStorage) {
      const probe = await client.probeStorageObject(row.bucket_id, row.storage_path);
      storageObjectStatus = probe.status;
      storageProbeError = probe.errorMessage ?? null;
    }

    let isReferenced: boolean | null = null;
    try {
      isReferenced = await client.isStoragePathReferenced(row.bucket_id, row.storage_path);
    } catch (err) {
      storageProbeError = storageProbeError
        ? `${storageProbeError}; ref_check: ${sanitizeErrorMessage(err)}`
        : `ref_check: ${sanitizeErrorMessage(err)}`;
    }

    let hasActiveStoryReport: boolean | null = null;
    if (row.bucket_id === 'social-story-media' && row.source_id && isValidUuid(row.source_id)) {
      try {
        hasActiveStoryReport = await client.hasActiveStoryReport(row.source_id);
      } catch (err) {
        storageProbeError = storageProbeError
          ? `${storageProbeError}; report_check: ${sanitizeErrorMessage(err)}`
          : `report_check: ${sanitizeErrorMessage(err)}`;
      }
    } else if (row.bucket_id === 'social-story-media') {
      hasActiveStoryReport = false;
    }

    const { recommendedAction, guidance } = classifyReconciliationItem({
      state: row.state,
      leaseExpired,
      storageObjectStatus,
      isReferenced,
      hasActiveStoryReport,
    });
    byRecommendedAction[recommendedAction]++;

    items.push({
      id: row.id,
      state: row.state,
      bucketId: row.bucket_id,
      storagePath: row.storage_path,
      reason: row.reason,
      sourceId: row.source_id,
      attempts: row.attempts,
      lastError: row.last_error,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastAttemptAt: row.last_attempt_at,
      claimExpiresAt: row.claim_expires_at,
      ageSeconds,
      leaseExpired,
      storageObjectStatus,
      storageProbeError,
      isReferenced,
      hasActiveStoryReport,
      recommendedAction,
      guidance,
    });
  }

  return {
    inspectedAt: new Date(nowMs).toISOString(),
    total: items.length,
    byState,
    byRecommendedAction,
    items,
  };
}

export interface ReconcileCleanupJobInput {
  id: string;
  expectedState: ReconciliationTargetState;
  expectedUpdatedAt: string;
  action: ReconciliationAction;
  verifiedStorageState: 'exists' | 'absent';
  operatorId: string;
  reason: string;
  confirmInFlightRequestEnded?: boolean;
  resetAttempts?: boolean;
  requeueCooldownSeconds?: number;
  dryRun?: boolean;
}

export interface ReconcileCleanupJobResult {
  ok: boolean;
  dryRun: boolean;
  jobId: string;
  previousState: CleanupJobState;
  nextState: 'completed' | 'cancelled' | 'pending';
  action: ReconciliationAction;
  verifiedStorageState: 'exists' | 'absent';
  isReferenced: boolean;
  hasActiveStoryReport: boolean;
  auditNote: string;
  record: CleanupQueueRecord | null;
}

export class ReconciliationRefusedError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 409) {
    super(message);
    this.name = 'ReconciliationRefusedError';
    this.code = code;
    this.status = status;
  }
}

/**
 * Performs strict, single-job, verified manual reconciliation on a `'deleting'` or `'dead_letter'` record.
 * Never performs blind retries or bulk updates.
 */
export async function reconcileCleanupJob(
  client: SocialCleanupClient,
  input: ReconcileCleanupJobInput,
  logger: CleanupLogger = defaultJsonLogger,
  now: () => number = () => Date.now(),
): Promise<ReconcileCleanupJobResult> {
  const nowMs = now();
  const nowIso = new Date(nowMs).toISOString();
  const runId = `rec_${nowMs}_${crypto.randomUUID().slice(0, 8)}`;

  if (!isValidUuid(input.id)) {
    throw new ReconciliationRefusedError('INVALID_JOB_ID', 'A valid cleanup job UUID is required.', 400);
  }
  if (input.expectedState !== 'deleting' && input.expectedState !== 'dead_letter') {
    throw new ReconciliationRefusedError(
      'INVALID_EXPECTED_STATE',
      'Only deleting or dead_letter jobs can be manually reconciled.',
      400,
    );
  }
  if (!['mark_completed', 'cancel_referenced', 'requeue_pending'].includes(input.action)) {
    throw new ReconciliationRefusedError('INVALID_ACTION', 'Unsupported reconciliation action.', 400);
  }
  if (input.verifiedStorageState !== 'exists' && input.verifiedStorageState !== 'absent') {
    throw new ReconciliationRefusedError(
      'VERIFICATION_REQUIRED',
      'Explicit verifiedStorageState ("exists" or "absent") is required before reconciliation.',
      400,
    );
  }
  if (typeof input.expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(input.expectedUpdatedAt))) {
    throw new ReconciliationRefusedError(
      'INVALID_UPDATED_AT',
      'A valid expectedUpdatedAt ISO timestamp is required for optimistic locking.',
      400,
    );
  }
  const operatorId = typeof input.operatorId === 'string' ? input.operatorId.trim().slice(0, 80) : '';
  const reason = typeof input.reason === 'string' ? input.reason.trim().slice(0, 240) : '';
  if (!operatorId) {
    throw new ReconciliationRefusedError('OPERATOR_REQUIRED', 'operatorId is required for reconciliation audit trails.', 400);
  }
  if (reason.length < 8) {
    throw new ReconciliationRefusedError('REASON_TOO_SHORT', 'A clear reconciliation reason (min 8 chars) is required.', 400);
  }

  const record = await client.getQueueRecordById(input.id);
  if (!record) {
    throw new ReconciliationRefusedError('JOB_NOT_FOUND', `Cleanup job ${input.id} does not exist.`, 404);
  }
  if (record.state !== input.expectedState) {
    throw new ReconciliationRefusedError(
      'STATE_MISMATCH',
      `Expected state "${input.expectedState}", found "${record.state}". Re-inspect the queue first.`,
    );
  }
  if (Date.parse(record.updated_at) !== Date.parse(input.expectedUpdatedAt)) {
    throw new ReconciliationRefusedError(
      'STALE_INSPECTION',
      'Job was modified since inspection (updated_at mismatch). Re-inspect before reconciling.',
    );
  }

  // Extra guard for `'deleting'` rows: prevent racing a live external Storage HTTP request.
  if (record.state === 'deleting') {
    const leaseExpMs = record.claim_expires_at ? Date.parse(record.claim_expires_at) : NaN;
    if (!Number.isFinite(leaseExpMs) || leaseExpMs > nowMs) {
      throw new ReconciliationRefusedError(
        'LEASE_NOT_EXPIRED',
        'Cannot reconcile a deleting job while its claim lease is still active.',
      );
    }
    if (input.confirmInFlightRequestEnded !== true) {
      throw new ReconciliationRefusedError(
        'IN_FLIGHT_CONFIRMATION_REQUIRED',
        'confirmInFlightRequestEnded=true is required to reconcile a deleting job.',
      );
    }
  }

  // Independently verify live Storage object existence, DB references, and active Story reports.
  const probe = await client.probeStorageObject(record.bucket_id, record.storage_path);
  if (probe.status === 'unknown') {
    throw new ReconciliationRefusedError(
      'STORAGE_VERIFICATION_INCONCLUSIVE',
      `Cannot reconcile because live Storage verification failed: ${probe.errorMessage ?? 'unknown error'}`,
    );
  }
  if (probe.status !== input.verifiedStorageState) {
    throw new ReconciliationRefusedError(
      'STORAGE_VERIFICATION_MISMATCH',
      `Operator attested "${input.verifiedStorageState}", but live Storage check reported "${probe.status}".`,
    );
  }

  const isReferenced = await client.isStoragePathReferenced(record.bucket_id, record.storage_path);
  const hasActiveStoryReport =
    record.bucket_id === 'social-story-media' && record.source_id && isValidUuid(record.source_id)
      ? await client.hasActiveStoryReport(record.source_id)
      : false;

  const auditNote = sanitizeErrorMessage(
    `reconciled_${input.action} by ${operatorId} at ${nowIso}: ${reason}`,
    500,
  );

  let patch: {
    state: 'completed' | 'cancelled' | 'pending';
    processed_at: string | null;
    eligible_at?: string;
    attempts?: number;
    claim_token: null;
    claim_expires_at: null;
    last_error: string;
  };

  if (input.action === 'mark_completed') {
    if (probe.status !== 'absent') {
      throw new ReconciliationRefusedError(
        'OBJECT_STILL_EXISTS',
        'Refusing mark_completed because the Storage object still exists.',
      );
    }
    patch = {
      state: 'completed',
      processed_at: nowIso,
      claim_token: null,
      claim_expires_at: null,
      last_error: auditNote,
    };
  } else if (input.action === 'cancel_referenced') {
    if (!isReferenced && !hasActiveStoryReport) {
      throw new ReconciliationRefusedError(
        'NOT_REFERENCED',
        'Refusing cancel_referenced because no active DB reference or Story report was found.',
      );
    }
    patch = {
      state: 'cancelled',
      processed_at: nowIso,
      claim_token: null,
      claim_expires_at: null,
      last_error: auditNote,
    };
  } else {
    // requeue_pending: strictest safety rules — NEVER blind-retry.
    if (probe.status !== 'exists') {
      throw new ReconciliationRefusedError(
        'OBJECT_ABSENT',
        'Refusing requeue_pending because the Storage object is absent; use mark_completed instead.',
      );
    }
    if (isReferenced || hasActiveStoryReport) {
      throw new ReconciliationRefusedError(
        'OBJECT_PROTECTED',
        'Refusing requeue_pending because the object is referenced or protected by an active Story report; use cancel_referenced instead.',
      );
    }
    if (record.attempts >= MAX_QUEUE_ATTEMPTS && input.resetAttempts !== true) {
      throw new ReconciliationRefusedError(
        'ATTEMPTS_EXHAUSTED',
        `Job has attempts=${record.attempts} (>= ${MAX_QUEUE_ATTEMPTS}). Pass resetAttempts=true only after confirming root cause is fixed.`,
      );
    }
    const cooldownSeconds = clampInt(
      input.requeueCooldownSeconds,
      DEFAULT_REQUEUE_COOLDOWN_SECONDS,
      60,
      86_400,
    );
    patch = {
      state: 'pending',
      processed_at: null,
      eligible_at: new Date(nowMs + cooldownSeconds * 1000).toISOString(),
      ...(input.resetAttempts ? { attempts: 0 } : {}),
      claim_token: null,
      claim_expires_at: null,
      last_error: auditNote,
    };
  }

  if (input.dryRun) {
    logger({
      timestamp: nowIso,
      level: 'info',
      event: 'reconciliation_dry_run',
      runId,
      jobId: record.id,
      bucketId: record.bucket_id,
      storagePath: record.storage_path,
      state: record.state,
      outcome: `dry_run:${patch.state}`,
      details: { operatorId, action: input.action, verifiedStorageState: probe.status, isReferenced, hasActiveStoryReport },
    });
    return {
      ok: true,
      dryRun: true,
      jobId: record.id,
      previousState: record.state,
      nextState: patch.state,
      action: input.action,
      verifiedStorageState: probe.status,
      isReferenced,
      hasActiveStoryReport,
      auditNote,
      record,
    };
  }

  const updateRes = await client.applyReconciliationUpdate({
    id: record.id,
    expectedState: input.expectedState,
    expectedUpdatedAt: record.updated_at,
    patch,
  });
  if (!updateRes.updated) {
    throw new ReconciliationRefusedError(
      'CONCURRENT_MODIFICATION',
      'Job changed concurrently while applying reconciliation. Re-inspect and retry.',
    );
  }

  logger({
    timestamp: nowIso,
    level: 'info',
    event: 'reconciliation_applied',
    runId,
    jobId: record.id,
    bucketId: record.bucket_id,
    storagePath: record.storage_path,
    state: patch.state,
    outcome: `reconciled:${patch.state}`,
    details: {
      operatorId,
      previousState: record.state,
      action: input.action,
      verifiedStorageState: probe.status,
      isReferenced,
      hasActiveStoryReport,
      resetAttempts: Boolean(input.resetAttempts),
    },
  });

  return {
    ok: true,
    dryRun: false,
    jobId: record.id,
    previousState: record.state,
    nextState: patch.state,
    action: input.action,
    verifiedStorageState: probe.status,
    isReferenced,
    hasActiveStoryReport,
    auditNote,
    record: updateRes.record,
  };
}
