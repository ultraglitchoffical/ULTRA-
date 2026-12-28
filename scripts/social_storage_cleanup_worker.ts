/**
 * ULTRA+ Community — Node.js Scheduled Worker & Manual Reconciliation CLI
 *
 * Uses the exact same V4 fenced cleanup engine as the Supabase Edge Function
 * (`supabase/functions/_shared/socialStorageCleanup.ts`), keeping
 * `SUPABASE_SERVICE_ROLE_KEY` strictly server-side (`process.env` only).
 *
 * Usage (requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment):
 *
 *   Run one V4 fenced cleanup cycle:
 *     npx tsx scripts/social_storage_cleanup_worker.ts run \
 *       [--limit=25] [--lease-seconds=600] [--concurrency=3] \
 *       [--max-retries=2] [--skip-expired-cleanup]
 *
 *   Inspect stuck `deleting` / `dead_letter` records (read-only):
 *     npx tsx scripts/social_storage_cleanup_worker.ts inspect \
 *       [--state=all|deleting|dead_letter] [--bucket=social-story-media] \
 *       [--limit=50] [--no-storage-probe]
 *
 *   Manually reconcile a single verified record:
 *     npx tsx scripts/social_storage_cleanup_worker.ts reconcile \
 *       --id=<uuid> \
 *       --expected-state=deleting|dead_letter \
 *       --expected-updated-at=<iso-timestamp> \
 *       --action=mark_completed|cancel_referenced|requeue_pending \
 *       --verified-storage-state=exists|absent \
 *       --operator=<operator-id> \
 *       --reason="<min 8 chars>" \
 *       [--confirm-in-flight-ended] [--reset-attempts] \
 *       [--requeue-cooldown-seconds=900] [--dry-run]
 *
 * NOTE: Never runs automatically inside Vite/Express dev server.
 *       Do NOT claim operational until deployed, configured, and verified live.
 */

import { createClient } from '@supabase/supabase-js';
import {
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
} from '../supabase/functions/_shared/socialStorageCleanup.ts';

function parseArgs(argv: string[]): { command: string; flags: Map<string, string | true> } {
  const [command = '', ...rest] = argv;
  const flags = new Map<string, string | true>();
  for (const arg of rest) {
    if (!arg.startsWith('--')) continue;
    const eqIdx = arg.indexOf('=');
    if (eqIdx === -1) {
      flags.set(arg.slice(2), true);
    } else {
      flags.set(arg.slice(2, eqIdx), arg.slice(eqIdx + 1));
    }
  }
  return { command, flags };
}

function getStringFlag(flags: Map<string, string | true>, key: string): string | undefined {
  const v = flags.get(key);
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

function getIntFlag(flags: Map<string, string | true>, key: string): number | undefined {
  const raw = getStringFlag(flags, key);
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed)) {
    throw new Error(`Invalid integer flag --${key}=${raw}`);
  }
  return parsed;
}

function buildServiceRoleClient() {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const looksInvalid = !key || key.length < 20 || key.startsWith('sb_publishable_') || key.toLowerCase().includes('mock');
  if (!url || looksInvalid) {
    throw new Error(
      'Missing server-side SUPABASE_URL or valid SUPABASE_SERVICE_ROLE_KEY in process.env. Refusing to run.',
    );
  }
  const supabase = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return createSupabaseCleanupClient(supabase as unknown as SupabaseClientLike);
}

async function main() {
  const { command, flags } = parseArgs(process.argv.slice(2));
  if (!command || command === 'help' || command === '--help' || command === '-h') {
    console.log(
      'Usage: tsx scripts/social_storage_cleanup_worker.ts <run|inspect|reconcile> [flags]',
    );
    process.exit(command ? 0 : 1);
  }

  const controller = new AbortController();
  const onSignal = () => {
    controller.abort();
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  const client = buildServiceRoleClient();

  if (command === 'run') {
    const summary = await runSocialStorageCleanupCycle(client, {
      batchLimit: getIntFlag(flags, 'limit'),
      leaseSeconds: getIntFlag(flags, 'lease-seconds'),
      concurrency: getIntFlag(flags, 'concurrency'),
      maxRemoveRetries: getIntFlag(flags, 'max-retries'),
      removeTimeoutMs: getIntFlag(flags, 'remove-timeout-ms'),
      skipExpiredArtifactCleanup: flags.get('skip-expired-cleanup') === true,
      signal: controller.signal,
    });
    console.log(JSON.stringify({ ok: summary.counts.interrupted_fence_unresolved === 0, summary }, null, 2));
    if (summary.counts.interrupted_fence_unresolved > 0) {
      process.exit(2);
    }
    return;
  }

  if (command === 'inspect') {
    const stateRaw = getStringFlag(flags, 'state') ?? 'all';
    if (stateRaw !== 'all' && stateRaw !== 'deleting' && stateRaw !== 'dead_letter') {
      throw new Error('Invalid --state value. Expected all, deleting, or dead_letter.');
    }
    const bucketRaw = getStringFlag(flags, 'bucket');
    if (bucketRaw && !isAllowedCleanupBucket(bucketRaw)) {
      throw new Error(`Invalid --bucket value: ${bucketRaw}`);
    }
    const report = await inspectCleanupReconciliationQueue(client, {
      state: stateRaw as ReconciliationTargetState | 'all',
      bucketId: bucketRaw as SocialCleanupBucket | undefined,
      limit: getIntFlag(flags, 'limit'),
      probeStorage: flags.get('no-storage-probe') !== true,
    });
    console.log(JSON.stringify({ ok: true, report }, null, 2));
    return;
  }

  if (command === 'reconcile') {
    const result = await reconcileCleanupJob(client, {
      id: getStringFlag(flags, 'id') ?? '',
      expectedState: (getStringFlag(flags, 'expected-state') ?? '') as ReconciliationTargetState,
      expectedUpdatedAt: getStringFlag(flags, 'expected-updated-at') ?? '',
      action: (getStringFlag(flags, 'action') ?? '') as ReconciliationAction,
      verifiedStorageState: (getStringFlag(flags, 'verified-storage-state') ?? '') as 'exists' | 'absent',
      operatorId: getStringFlag(flags, 'operator') ?? '',
      reason: getStringFlag(flags, 'reason') ?? '',
      confirmInFlightRequestEnded: flags.get('confirm-in-flight-ended') === true,
      resetAttempts: flags.get('reset-attempts') === true,
      requeueCooldownSeconds: getIntFlag(flags, 'requeue-cooldown-seconds'),
      dryRun: flags.get('dry-run') === true,
    });
    console.log(JSON.stringify({ ok: true, result }, null, 2));
    return;
  }

  throw new Error(`Unknown command "${command}". Expected run, inspect, or reconcile.`);
}

main().catch((err) => {
  if (err instanceof ReconciliationRefusedError) {
    console.error(JSON.stringify({ ok: false, code: err.code, error: err.message }));
    process.exit(1);
  }
  console.error(JSON.stringify({ ok: false, error: sanitizeErrorMessage(err) }));
  process.exit(1);
});
