/**
 * ULTRA+ Community — Social Storage Cleanup & Reconciliation Edge Function
 *
 * Uses the existing ULTRA+ Supabase project (`service_role` strictly server-side).
 * Implements the exact V4 fenced cleanup protocol from:
 *   `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql`
 *
 * Actions (POST JSON body):
 *   - `health`:    Reports env presence flags only (never secret values).
 *   - `run`:       Executes one V4 fenced cleanup cycle:
 *                    1. social_cleanup_expired_artifacts_v2()
 *                    2. social_claim_storage_cleanup_batch_v4(p_limit, p_lease_seconds)
 *                    3. social_reverify_storage_cleanup_claim(p_id, p_claim_token)
 *                    4. supabase.storage.from(bucket).remove([path]) (404 = success)
 *                    5. social_complete_storage_cleanup_claim / social_fail_storage_cleanup_claim
 *   - `inspect`:   Read-only inspection of `deleting` and `dead_letter` queue rows
 *                  with age, attempts, bucket, error, live Storage check, references,
 *                  active Story report status, and recommended action.
 *   - `reconcile`: Single-job, optimistic-locked, verified manual reconciliation
 *                  (`mark_completed`, `cancel_referenced`, or `requeue_pending`).
 *
 * Authentication:
 *   Enforced inside this handler via constant-time comparison against
 *   `SOCIAL_CLEANUP_JOB_SECRET` or `SUPABASE_SERVICE_ROLE_KEY`.
 *
 * Status note:
 *   This function is NOT operational until deployed to Supabase, secrets are
 *   configured, the V4 corrected migration is applied, and a live schedule
 *   (e.g. pg_cron / external scheduler) is verified.
 */

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import {
  DEFAULT_BATCH_LIMIT,
  DEFAULT_CONCURRENCY,
  DEFAULT_LEASE_SECONDS,
  DEFAULT_MAX_REMOVE_RETRIES,
  DEFAULT_RECONCILE_INSPECT_LIMIT,
  ReconciliationRefusedError,
  createSupabaseCleanupClient,
  inspectCleanupReconciliationQueue,
  isAllowedCleanupBucket,
  reconcileCleanupJob,
  runSocialStorageCleanupCycle,
  sanitizeErrorMessage,
  type ReconciliationAction,
  type ReconciliationTargetState,
  type SocialCleanupBucket,
  type SupabaseClientLike,
} from '../_shared/socialStorageCleanup.ts';

type CleanupAction = 'health' | 'run' | 'inspect' | 'reconcile';

interface CleanupRequestBody {
  action?: CleanupAction;
  // run options
  limit?: number;
  leaseSeconds?: number;
  concurrency?: number;
  maxRemoveRetries?: number;
  removeTimeoutMs?: number;
  skipExpiredArtifactCleanup?: boolean;
  // inspect options
  state?: ReconciliationTargetState | 'all';
  bucketId?: SocialCleanupBucket;
  probeStorage?: boolean;
  // reconcile options
  id?: string;
  expectedState?: ReconciliationTargetState;
  expectedUpdatedAt?: string;
  reconcileAction?: ReconciliationAction;
  verifiedStorageState?: 'exists' | 'absent';
  operatorId?: string;
  reason?: string;
  confirmInFlightRequestEnded?: boolean;
  resetAttempts?: boolean;
  requeueCooldownSeconds?: number;
  dryRun?: boolean;
}

const VALID_ACTIONS = new Set<CleanupAction>(['health', 'run', 'inspect', 'reconcile']);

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

function isUsableServiceRoleKey(raw: string): boolean {
  const key = raw.trim();
  if (!key || key.length < 20) return false;
  if (key.startsWith('sb_publishable_') || key.toLowerCase().includes('mock')) return false;
  return true;
}

function verifyAuthorization(
  req: Request,
  getEnv: (key: string) => string | undefined,
): { ok: boolean; reason?: string } {
  const jobSecret = getEnv('SOCIAL_CLEANUP_JOB_SECRET')?.trim() ?? '';
  const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  const usableServiceKey = isUsableServiceRoleKey(serviceRoleKey) ? serviceRoleKey : '';

  if (!jobSecret && !usableServiceKey) {
    return { ok: false, reason: 'Server authorization secrets are not configured.' };
  }

  const headerSecret = req.headers.get('x-cleanup-secret')?.trim() ?? '';
  const authHeader = req.headers.get('authorization')?.trim() ?? '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const provided = headerSecret || bearerToken;

  if (!provided) {
    return { ok: false, reason: 'Missing authorization credentials.' };
  }

  const matchesJobSecret = jobSecret.length > 0 && constantTimeEqual(provided, jobSecret);
  const matchesServiceRole = usableServiceKey.length > 0 && constantTimeEqual(provided, usableServiceKey);

  if (matchesJobSecret || matchesServiceRole) {
    return { ok: true };
  }
  return { ok: false, reason: 'Invalid authorization credentials.' };
}

function createServiceRoleClient(getEnv: (key: string) => string | undefined): SupabaseClient {
  const url = getEnv('SUPABASE_URL')?.trim() ?? '';
  const key = getEnv('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? '';
  if (!url || !isUsableServiceRoleKey(key)) {
    throw new Error('Missing SUPABASE_URL or valid server-side SUPABASE_SERVICE_ROLE_KEY.');
  }
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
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

  let body: CleanupRequestBody = {};
  try {
    const raw = await req.text();
    if (raw.trim()) {
      body = JSON.parse(raw) as CleanupRequestBody;
    }
  } catch {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON request body.' });
  }

  const action = body.action;
  if (!action || !VALID_ACTIONS.has(action)) {
    return jsonResponse(400, {
      ok: false,
      error: `Invalid action. Allowed actions: ${Array.from(VALID_ACTIONS).join(', ')}`,
    });
  }

  if (action === 'health') {
    const hasUrl = Boolean(getEnv('SUPABASE_URL')?.trim());
    const hasServiceRole = isUsableServiceRoleKey(getEnv('SUPABASE_SERVICE_ROLE_KEY') ?? '');
    const hasJobSecret = Boolean(getEnv('SOCIAL_CLEANUP_JOB_SECRET')?.trim());
    return jsonResponse(200, {
      ok: hasUrl && hasServiceRole,
      action: 'health',
      configured: {
        supabaseUrl: hasUrl,
        serviceRoleKey: hasServiceRole,
        cleanupJobSecret: hasJobSecret,
      },
      defaults: {
        batchLimit: DEFAULT_BATCH_LIMIT,
        leaseSeconds: DEFAULT_LEASE_SECONDS,
        concurrency: DEFAULT_CONCURRENCY,
        maxRemoveRetries: DEFAULT_MAX_REMOVE_RETRIES,
        inspectLimit: DEFAULT_RECONCILE_INSPECT_LIMIT,
      },
      notice: 'Edge Function health checks configuration presence only; live operation requires migration apply, deployment, secrets, and schedule verification.',
    });
  }

  let supabase: SupabaseClient;
  try {
    supabase = createServiceRoleClient(getEnv);
  } catch (err) {
    return jsonResponse(503, {
      ok: false,
      action,
      error: sanitizeErrorMessage(err),
    });
  }

  const client = createSupabaseCleanupClient(supabase as unknown as SupabaseClientLike);

  if (action === 'run') {
    try {
      const summary = await runSocialStorageCleanupCycle(client, {
        batchLimit: body.limit,
        leaseSeconds: body.leaseSeconds,
        concurrency: body.concurrency,
        maxRemoveRetries: body.maxRemoveRetries,
        removeTimeoutMs: body.removeTimeoutMs,
        skipExpiredArtifactCleanup: body.skipExpiredArtifactCleanup === true,
      });
      return jsonResponse(200, {
        ok: summary.counts.interrupted_fence_unresolved === 0,
        action: 'run',
        summary,
      });
    } catch (err) {
      return jsonResponse(500, {
        ok: false,
        action: 'run',
        error: sanitizeErrorMessage(err),
      });
    }
  }

  if (action === 'inspect') {
    if (body.state && body.state !== 'all' && body.state !== 'deleting' && body.state !== 'dead_letter') {
      return jsonResponse(400, {
        ok: false,
        action: 'inspect',
        error: 'Invalid state filter. Allowed: deleting, dead_letter, all.',
      });
    }
    if (body.bucketId && !isAllowedCleanupBucket(body.bucketId)) {
      return jsonResponse(400, {
        ok: false,
        action: 'inspect',
        error: 'Invalid bucketId filter.',
      });
    }
    try {
      const report = await inspectCleanupReconciliationQueue(client, {
        state: body.state ?? 'all',
        bucketId: body.bucketId,
        limit: body.limit,
        probeStorage: body.probeStorage !== false,
      });
      return jsonResponse(200, {
        ok: true,
        action: 'inspect',
        report,
      });
    } catch (err) {
      return jsonResponse(500, {
        ok: false,
        action: 'inspect',
        error: sanitizeErrorMessage(err),
      });
    }
  }

  // action === 'reconcile'
  if (!body.reconcileAction) {
    return jsonResponse(400, {
      ok: false,
      action: 'reconcile',
      error: 'reconcileAction is required (mark_completed, cancel_referenced, requeue_pending).',
    });
  }
  try {
    const result = await reconcileCleanupJob(client, {
      id: String(body.id ?? ''),
      expectedState: body.expectedState as ReconciliationTargetState,
      expectedUpdatedAt: String(body.expectedUpdatedAt ?? ''),
      action: body.reconcileAction,
      verifiedStorageState: body.verifiedStorageState as 'exists' | 'absent',
      operatorId: String(body.operatorId ?? ''),
      reason: String(body.reason ?? ''),
      confirmInFlightRequestEnded: body.confirmInFlightRequestEnded === true,
      resetAttempts: body.resetAttempts === true,
      requeueCooldownSeconds: body.requeueCooldownSeconds,
      dryRun: body.dryRun === true,
    });
    return jsonResponse(200, {
      ok: true,
      action: 'reconcile',
      result,
    });
  } catch (err) {
    if (err instanceof ReconciliationRefusedError) {
      return jsonResponse(err.status, {
        ok: false,
        action: 'reconcile',
        code: err.code,
        error: err.message,
      });
    }
    return jsonResponse(500, {
      ok: false,
      action: 'reconcile',
      error: sanitizeErrorMessage(err),
    });
  }
}

Deno.serve(handleRequest);
