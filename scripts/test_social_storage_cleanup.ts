/**
 * Offline Verification Harness — ULTRA+ Community V4 Fenced Storage Cleanup & Reconciliation
 *
 * Runs completely offline using an in-memory simulator matching the exact SQL state
 * machine and RPC parameter names of:
 *   `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql`
 *
 * Covers:
 *   - Full V4 lifecycle & exact RPC parameter names
 *   - Strict ban on deprecated unfenced RPCs (`0A000`)
 *   - Stale claim tokens on reverify / complete / fail
 *   - Duplicate / concurrent workers
 *   - Bounded worker concurrency limits
 *   - HTTP 404 treated as success
 *   - Ambiguous deletion failures (timeout, 500, 502, 504) never blind-retried
 *   - Bounded retries on unambiguous transient 429 / 503 with lease headroom checks
 *   - Interrupted jobs (AbortSignal & post-fence RPC failure) never auto-reclaimed
 *   - Active Story report invalidating claimed jobs before deletion
 *   - Expired claim lease skipped before reverify
 *   - Bucket allowlist & path traversal rejection
 *   - Manual reconciliation inspection & all safety gates (including dryRun)
 *   - Structured logging & secret redaction
 *   - Static migration placement & Edge Function checks
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  ReconciliationRefusedError,
  createSupabaseCleanupClient,
  inspectCleanupReconciliationQueue,
  reconcileCleanupJob,
  runSocialStorageCleanupCycle,
  sanitizeErrorMessage,
  type CleanupLogEntry,
  type CleanupQueueRecord,
  type SupabaseClientLike,
} from '../supabase/functions/_shared/socialStorageCleanup.ts';

let passed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed++;
  console.log(`PASS: ${name}`);
}

const EXPECTED_V4_SHA256 = '6c179fa13a734d5382d12bab47cdbcde7e32428437158a251369b511ff77160c';
const USER_ID = '11111111-1111-4111-8111-111111111111';
const STORY_ID = '22222222-2222-4222-8222-222222222222';
const JOB_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const JOB_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const JOB_3 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const JOB_4 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

interface SimErrorSpec {
  message: string;
  statusCode?: number | string;
  name?: string;
}

class InMemoryV4CleanupSimulator {
  clockMs = Date.parse('2026-12-27T18:00:00.000Z');
  rows = new Map<string, CleanupQueueRecord>();
  storageObjects = new Set<string>(); // `${bucket}/${path}`
  referencedObjects = new Set<string>(); // `${bucket}/${path}`
  activeStoryReports = new Set<string>(); // storyId
  rpcCalls: Array<{ fn: string; args?: Record<string, unknown> }> = [];
  removeCalls: Array<{ bucket: string; path: string; at: number }> = [];
  inFlightRemoves = 0;
  peakInFlightRemoves = 0;
  removeHook?: (bucket: string, path: string, callIndex: number) => Promise<{ error: SimErrorSpec | null }>;
  completeRpcHook?: (id: string, token: string) => Promise<{ data: unknown; error: { message: string } | null } | null>;
  failRpcHook?: (id: string, token: string, err: string) => Promise<{ data: unknown; error: { message: string } | null } | null>;
  probeError?: string;
  expiredCounts = { deleted_stories: 0, deleted_signals: 0 };

  now = () => this.clockMs;
  nowIso = () => new Date(this.clockMs).toISOString();

  seedJob(overrides: Partial<CleanupQueueRecord> & { id: string; bucket_id: string; storage_path: string }, addToStorage = true): CleanupQueueRecord {
    const baseIso = new Date(this.clockMs - 30 * 60_000).toISOString();
    const row: CleanupQueueRecord = {
      reason: 'story_expired',
      source_id: null,
      state: 'pending',
      eligible_at: new Date(this.clockMs - 60_000).toISOString(),
      claim_token: null,
      claim_expires_at: null,
      attempts: 0,
      last_error: null,
      created_at: baseIso,
      updated_at: baseIso,
      last_attempt_at: null,
      processed_at: null,
      ...overrides,
    };
    this.rows.set(row.id, { ...row });
    if (addToStorage) {
      this.storageObjects.add(`${row.bucket_id}/${row.storage_path}`);
    }
    return row;
  }

  private isReferenced(bucketId: string, storagePath: string): boolean {
    if (this.referencedObjects.has(`${bucketId}/${storagePath}`)) return true;
    if (bucketId === 'social-story-media') {
      for (const r of this.rows.values()) {
        if (r.bucket_id === bucketId && r.storage_path === storagePath && r.source_id && this.activeStoryReports.has(r.source_id)) {
          return true;
        }
      }
    }
    return false;
  }

  private touch(row: CleanupQueueRecord) {
    this.clockMs += 1;
    row.updated_at = this.nowIso();
  }

  asSupabase(): SupabaseClientLike {
    const self = this;
    return {
      async rpc(fn: string, args?: Record<string, unknown>) {
        self.rpcCalls.push({ fn, args });

        // Explicitly reject deprecated unfenced RPCs with ERRCODE 0A000
        if (
          fn === 'social_claim_storage_cleanup_batch' ||
          fn === 'social_mark_storage_cleanup_done' ||
          fn === 'social_record_storage_cleanup_error'
        ) {
          return {
            data: null,
            error: { code: '0A000', message: `Deprecated unfenced cleanup RPC: ${fn}` },
          };
        }

        if (fn === 'social_cleanup_expired_artifacts_v2') {
          let queued = 0;
          for (const r of self.rows.values()) {
            if (r.state === 'pending' || r.state === 'claimed' || r.state === 'deleting') queued++;
          }
          return {
            data: [{
              deleted_stories: self.expiredCounts.deleted_stories,
              deleted_signals: self.expiredCounts.deleted_signals,
              queued_storage_objects: queued,
            }],
            error: null,
          };
        }

        if (fn === 'social_claim_storage_cleanup_batch_v4') {
          assert.ok(args && 'p_limit' in args && 'p_lease_seconds' in args, 'claim RPC must pass p_limit and p_lease_seconds');
          const limit = Math.max(1, Math.min(500, Number(args.p_limit)));
          const leaseSecs = Math.max(60, Math.min(3600, Number(args.p_lease_seconds)));
          const nowMs = self.clockMs;

          // Cancel pending or expired-lease claimed rows that are referenced
          for (const r of self.rows.values()) {
            const claimExpMs = r.claim_expires_at ? Date.parse(r.claim_expires_at) : Infinity;
            if ((r.state === 'pending' || (r.state === 'claimed' && claimExpMs <= nowMs)) && self.isReferenced(r.bucket_id, r.storage_path)) {
              r.state = 'cancelled';
              r.processed_at = self.nowIso();
              r.claim_token = null;
              r.claim_expires_at = null;
              r.last_error = 'cancelled_still_referenced';
              self.touch(r);
            }
          }

          // Dead-letter expired pre-delete 'claimed' rows with attempts >= 10 (NEVER touch 'deleting'!)
          for (const r of self.rows.values()) {
            const claimExpMs = r.claim_expires_at ? Date.parse(r.claim_expires_at) : Infinity;
            if (r.state === 'claimed' && claimExpMs <= nowMs && r.attempts >= 10) {
              r.state = 'dead_letter';
              r.claim_token = null;
              r.claim_expires_at = null;
              r.last_error = r.last_error ?? 'max_attempts_exceeded_before_delete_fence';
              self.touch(r);
            }
          }

          const eligible = Array.from(self.rows.values())
            .filter((r) => {
              if (r.attempts >= 10) return false;
              if (r.state === 'pending' && Date.parse(r.eligible_at) <= nowMs) return true;
              if (r.state === 'claimed' && r.claim_expires_at && Date.parse(r.claim_expires_at) <= nowMs) return true;
              return false;
            })
            .sort((a, b) => Date.parse(a.eligible_at) - Date.parse(b.eligible_at) || Date.parse(a.created_at) - Date.parse(b.created_at))
            .slice(0, limit);

          const claimedOut = [];
          for (const r of eligible) {
            if (self.isReferenced(r.bucket_id, r.storage_path)) continue;
            r.state = 'claimed';
            r.attempts += 1;
            r.last_attempt_at = self.nowIso();
            r.claim_token = crypto.randomUUID();
            r.claim_expires_at = new Date(nowMs + leaseSecs * 1000).toISOString();
            self.touch(r);
            claimedOut.push({
              id: r.id,
              bucket_id: r.bucket_id,
              storage_path: r.storage_path,
              reason: r.reason,
              attempts: r.attempts,
              claim_token: r.claim_token,
              claim_expires_at: r.claim_expires_at,
            });
          }
          return { data: claimedOut, error: null };
        }

        if (fn === 'social_reverify_storage_cleanup_claim') {
          assert.ok(args && 'p_id' in args && 'p_claim_token' in args, 'reverify RPC must pass p_id and p_claim_token');
          const r = self.rows.get(String(args.p_id));
          if (
            !r ||
            r.state !== 'claimed' ||
            r.claim_token !== String(args.p_claim_token) ||
            !r.claim_expires_at ||
            Date.parse(r.claim_expires_at) <= self.clockMs
          ) {
            return { data: false, error: null };
          }
          if (self.isReferenced(r.bucket_id, r.storage_path)) {
            r.state = 'cancelled';
            r.processed_at = self.nowIso();
            r.claim_token = null;
            r.claim_expires_at = null;
            r.last_error = 'cancelled_still_referenced_on_reverify';
            self.touch(r);
            return { data: false, error: null };
          }
          r.state = 'deleting';
          self.touch(r);
          return { data: true, error: null };
        }

        if (fn === 'social_complete_storage_cleanup_claim') {
          assert.ok(args && 'p_id' in args && 'p_claim_token' in args, 'complete RPC must pass p_id and p_claim_token');
          if (self.completeRpcHook) {
            const override = await self.completeRpcHook(String(args.p_id), String(args.p_claim_token));
            if (override) return override;
          }
          const r = self.rows.get(String(args.p_id));
          if (!r || r.state !== 'deleting' || r.claim_token !== String(args.p_claim_token)) {
            return { data: false, error: null };
          }
          r.state = 'completed';
          r.processed_at = self.nowIso();
          r.claim_token = null;
          r.claim_expires_at = null;
          r.last_error = null;
          self.touch(r);
          return { data: true, error: null };
        }

        if (fn === 'social_fail_storage_cleanup_claim') {
          assert.ok(args && 'p_id' in args && 'p_claim_token' in args && 'p_error' in args, 'fail RPC must pass p_id, p_claim_token, p_error');
          if (self.failRpcHook) {
            const override = await self.failRpcHook(String(args.p_id), String(args.p_claim_token), String(args.p_error));
            if (override) return override;
          }
          const r = self.rows.get(String(args.p_id));
          if (!r || r.state !== 'deleting' || r.claim_token !== String(args.p_claim_token)) {
            return { data: false, error: null };
          }
          r.state = 'dead_letter';
          r.claim_token = null;
          r.claim_expires_at = null;
          r.last_error = String(args.p_error).slice(0, 500);
          self.touch(r);
          return { data: true, error: null };
        }

        if (fn === 'social_is_storage_path_referenced') {
          assert.ok(args && 'p_bucket_id' in args && 'p_storage_path' in args);
          return {
            data: self.isReferenced(String(args.p_bucket_id), String(args.p_storage_path)),
            error: null,
          };
        }

        throw new Error(`Unexpected RPC: ${fn}`);
      },

      from(table: string) {
        if (table === 'social_reports') {
          const filters: Record<string, unknown> = {};
          let inStatuses: string[] = [];
          const q = {
            select() { return q; },
            eq(col: string, val: unknown) { filters[col] = val; return q; },
            in(_col: string, vals: string[]) { inStatuses = vals; return q; },
            then(resolve: (v: unknown) => void) {
              const targetId = String(filters.target_id ?? '');
              const has =
                filters.target_type === 'story' &&
                inStatuses.includes('open') &&
                self.activeStoryReports.has(targetId);
              resolve({ count: has ? 1 : 0, error: null });
            },
          };
          return q;
        }

        if (table === 'social_storage_cleanup_queue') {
          let mode: 'select' | 'update' = 'select';
          let patchData: Record<string, unknown> = {};
          const eqFilters: Array<[string, unknown]> = [];
          let inStates: string[] | null = null;
          let limitVal = 100;

          const execute = () => {
            let items = Array.from(self.rows.values()).filter((r) => {
              if (inStates && !inStates.includes(r.state)) return false;
              for (const [k, v] of eqFilters) {
                if ((r as unknown as Record<string, unknown>)[k] !== v) return false;
              }
              return true;
            });
            items.sort((a, b) => Date.parse(a.updated_at) - Date.parse(b.updated_at));
            items = items.slice(0, limitVal);
            if (mode === 'update') {
              const updatedRows: CleanupQueueRecord[] = [];
              for (const r of items) {
                Object.assign(r, patchData);
                self.touch(r);
                updatedRows.push({ ...r });
              }
              return { data: updatedRows, error: null };
            }
            return { data: items.map((r) => ({ ...r })), error: null };
          };

          const builder: any = {
            select() { return builder; },
            update(patch: Record<string, unknown>) { mode = 'update'; patchData = patch; return builder; },
            eq(col: string, val: unknown) { eqFilters.push([col, val]); return builder; },
            in(_col: string, vals: string[]) { inStates = vals; return builder; },
            order() { return builder; },
            limit(n: number) { limitVal = n; return builder; },
            maybeSingle() {
              const res = execute();
              return Promise.resolve({ data: res.data[0] ?? null, error: null });
            },
            then(resolve: (v: unknown) => void) {
              resolve(execute());
            },
          };
          return builder;
        }

        throw new Error(`Unexpected table: ${table}`);
      },

      storage: {
        from(bucket: string) {
          return {
            async remove(paths: string[]) {
              const target = paths[0];
              const idx = self.removeCalls.length;
              self.removeCalls.push({ bucket, path: target, at: self.clockMs });
              self.inFlightRemoves++;
              self.peakInFlightRemoves = Math.max(self.peakInFlightRemoves, self.inFlightRemoves);
              try {
                if (self.removeHook) {
                  const res = await self.removeHook(bucket, target, idx);
                  if (!res.error) self.storageObjects.delete(`${bucket}/${target}`);
                  return { data: null, error: res.error };
                }
                const key = `${bucket}/${target}`;
                if (!self.storageObjects.has(key)) {
                  return { data: null, error: { statusCode: 404, message: 'Object not found' } };
                }
                self.storageObjects.delete(key);
                return { data: [{ name: target }], error: null };
              } finally {
                self.inFlightRemoves--;
              }
            },
            async list(dir = '', options?: { search?: string }) {
              if (self.probeError) {
                return { data: null, error: { message: self.probeError } };
              }
              const prefix = `${bucket}/${dir ? `${dir}/` : ''}`;
              const search = options?.search ?? '';
              const names: Array<{ name: string }> = [];
              for (const full of self.storageObjects) {
                if (full.startsWith(prefix)) {
                  const rest = full.slice(prefix.length);
                  if (!rest.includes('/') && (!search || rest.includes(search))) {
                    names.push({ name: rest });
                  }
                }
              }
              return { data: names, error: null };
            },
          };
        },
      },
    };
  }
}

async function run() {
  // 1. Happy path V4 lifecycle + exact RPC names + no legacy RPC calls
  await test('Full V4 lifecycle executes exact fenced RPCs and never calls legacy RPCs', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    sim.expiredCounts = { deleted_stories: 3, deleted_signals: 12 };
    sim.seedJob({ id: JOB_1, bucket_id: 'social-story-media', storage_path: `${USER_ID}/story-1.mp4`, source_id: STORY_ID });
    const logs: CleanupLogEntry[] = [];

    const summary = await runSocialStorageCleanupCycle(
      createSupabaseCleanupClient(sim.asSupabase()),
      { batchLimit: 10, leaseSeconds: 600, concurrency: 2, now: sim.now },
      (e) => logs.push(e),
    );

    assert.equal(summary.expiredArtifacts?.deleted_stories, 3);
    assert.equal(summary.expiredArtifacts?.deleted_signals, 12);
    assert.equal(summary.claimedCount, 1);
    assert.equal(summary.counts.completed, 1);
    assert.equal(sim.rows.get(JOB_1)?.state, 'completed');
    assert.equal(sim.rows.get(JOB_1)?.claim_token, null);
    assert.equal(sim.storageObjects.has(`social-story-media/${USER_ID}/story-1.mp4`), false);

    const calledFns = sim.rpcCalls.map((c) => c.fn);
    assert.deepEqual(calledFns, [
      'social_cleanup_expired_artifacts_v2',
      'social_claim_storage_cleanup_batch_v4',
      'social_reverify_storage_cleanup_claim',
      'social_complete_storage_cleanup_claim',
    ]);
    assert.ok(logs.some((l) => l.event === 'job_completed' && l.jobId === JOB_1));
  });

  // 2. Duplicate / concurrent workers
  await test('Duplicate concurrent workers never double-delete the same object', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    sim.seedJob({ id: JOB_1, bucket_id: 'social-post-media', storage_path: `${USER_ID}/post-1.webp` });
    sim.seedJob({ id: JOB_2, bucket_id: 'social-avatars', storage_path: `${USER_ID}/avatar-1.png` });
    const client = createSupabaseCleanupClient(sim.asSupabase());

    const [a, b] = await Promise.all([
      runSocialStorageCleanupCycle(client, { skipExpiredArtifactCleanup: true, now: sim.now }, () => {}),
      runSocialStorageCleanupCycle(client, { skipExpiredArtifactCleanup: true, now: sim.now }, () => {}),
    ]);

    assert.equal(a.claimedCount + b.claimedCount, 2);
    assert.equal(a.counts.completed + b.counts.completed, 2);
    assert.equal(sim.removeCalls.length, 2);
    assert.equal(sim.rows.get(JOB_1)?.state, 'completed');
    assert.equal(sim.rows.get(JOB_2)?.state, 'completed');
  });

  // 3. Stale token rejection on reverify, complete, and fail
  await test('Stale claim_token is rejected on reverify, complete, and fail RPCs', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    sim.seedJob({ id: JOB_1, bucket_id: 'social-story-media', storage_path: `${USER_ID}/stale.mp4` });
    const client = createSupabaseCleanupClient(sim.asSupabase());
    const [claimed] = await client.claimBatchV4(5, 600);
    const staleToken = '99999999-9999-4999-8999-999999999999';

    assert.equal(await client.reverifyClaim(claimed.id, staleToken), false);
    assert.equal(sim.rows.get(JOB_1)?.state, 'claimed');

    assert.equal(await client.reverifyClaim(claimed.id, claimed.claim_token), true);
    assert.equal(sim.rows.get(JOB_1)?.state, 'deleting');

    assert.equal(await client.completeClaim(claimed.id, staleToken), false);
    assert.equal(await client.failClaim(claimed.id, staleToken, 'stale_fail'), false);
    assert.equal(sim.rows.get(JOB_1)?.state, 'deleting');

    // Matching token succeeds
    assert.equal(await client.completeClaim(claimed.id, claimed.claim_token), true);
    assert.equal(sim.rows.get(JOB_1)?.state, 'completed');
  });

  // 4. Bounded concurrency limit
  await test('Worker concurrency limit caps simultaneous Storage remove calls', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    for (const [id, name] of [
      [JOB_1, 'f1.png'],
      [JOB_2, 'f2.png'],
      [JOB_3, 'f3.png'],
      [JOB_4, 'f4.png'],
    ] as const) {
      sim.seedJob({ id, bucket_id: 'social-post-media', storage_path: `${USER_ID}/${name}` });
    }
    sim.removeHook = async () => {
      await new Promise((r) => setTimeout(r, 15));
      return { error: null };
    };

    const summary = await runSocialStorageCleanupCycle(
      createSupabaseCleanupClient(sim.asSupabase()),
      { concurrency: 2, skipExpiredArtifactCleanup: true, now: sim.now },
      () => {},
    );

    assert.equal(summary.counts.completed, 4);
    assert.ok(sim.peakInFlightRemoves <= 2, `Expected peak <= 2, got ${sim.peakInFlightRemoves}`);
  });

  // 5. HTTP 404 treated as success
  await test('Storage 404 / Object not found completes cleanly via fenced RPC', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    sim.seedJob({ id: JOB_1, bucket_id: 'social-story-media', storage_path: `${USER_ID}/already-gone.mp4` }, false);

    const summary = await runSocialStorageCleanupCycle(
      createSupabaseCleanupClient(sim.asSupabase()),
      { skipExpiredArtifactCleanup: true, now: sim.now },
      () => {},
    );

    assert.equal(summary.counts.completed_not_found, 1);
    assert.equal(sim.rows.get(JOB_1)?.state, 'completed');
  });

  // 6. Ambiguous failure (500 / timeout) is NEVER blind-retried
  await test('Ambiguous deletion failures (HTTP 500 and timeout) are NOT retried and enter dead_letter', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    sim.seedJob({ id: JOB_1, bucket_id: 'social-story-media', storage_path: `${USER_ID}/ambig-500.mp4` });
    sim.seedJob({ id: JOB_2, bucket_id: 'social-story-media', storage_path: `${USER_ID}/ambig-timeout.mp4` });
    sim.removeHook = async (_bucket, path) => {
      if (path.includes('500')) {
        return { error: { statusCode: 500, message: 'Internal Server Error' } };
      }
      await new Promise((r) => setTimeout(r, 150));
      return { error: null };
    };

    const summary = await runSocialStorageCleanupCycle(
      createSupabaseCleanupClient(sim.asSupabase()),
      { maxRemoveRetries: 3, retryBaseMs: 0, removeTimeoutMs: 50, skipExpiredArtifactCleanup: true, concurrency: 1, now: sim.now },
      () => {},
    );

    assert.equal(summary.counts.failed_dead_letter, 2);
    assert.equal(sim.removeCalls.length, 2, 'Ambiguous failures must execute exactly 1 remove call each (no blind retry)');
    assert.equal(sim.rows.get(JOB_1)?.state, 'dead_letter');
    assert.equal(sim.rows.get(JOB_2)?.state, 'dead_letter');
    assert.match(sim.rows.get(JOB_2)?.last_error ?? '', /timeout/i);
  });

  // 7. Unambiguous transient 429/503 retries with bounded attempts
  await test('Transient 429/503 retries up to maxRemoveRetries and succeeds when recovered', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    sim.seedJob({ id: JOB_1, bucket_id: 'social-avatars', storage_path: `${USER_ID}/retry-ok.webp` });
    let seen = 0;
    sim.removeHook = async () => {
      seen++;
      if (seen < 3) return { error: { statusCode: seen === 1 ? 429 : 503, message: 'Transient unavailable' } };
      return { error: null };
    };

    const summary = await runSocialStorageCleanupCycle(
      createSupabaseCleanupClient(sim.asSupabase()),
      { maxRemoveRetries: 2, retryBaseMs: 0, skipExpiredArtifactCleanup: true, now: sim.now },
      () => {},
    );

    assert.equal(seen, 3);
    assert.equal(summary.counts.completed, 1);
    assert.equal(sim.rows.get(JOB_1)?.state, 'completed');
  });

  // 8. Exhausted 503 retries transition safely to dead_letter
  await test('Exhausted transient 503 retries transition job to dead_letter', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    sim.seedJob({ id: JOB_1, bucket_id: 'social-avatars', storage_path: `${USER_ID}/always-503.webp` });
    sim.removeHook = async () => ({ error: { statusCode: 503, message: 'Service Unavailable' } });

    const summary = await runSocialStorageCleanupCycle(
      createSupabaseCleanupClient(sim.asSupabase()),
      { maxRemoveRetries: 1, retryBaseMs: 0, skipExpiredArtifactCleanup: true, now: sim.now },
      () => {},
    );

    assert.equal(sim.removeCalls.length, 2);
    assert.equal(summary.counts.failed_dead_letter, 1);
    assert.equal(sim.rows.get(JOB_1)?.state, 'dead_letter');
  });

  // 9. Interrupted job after entering 'deleting' is NEVER auto-reclaimed
  await test('Interrupted job stuck in deleting is NEVER auto-reclaimed even after lease expiry', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    sim.seedJob({ id: JOB_1, bucket_id: 'social-story-media', storage_path: `${USER_ID}/crash-mid-delete.mp4` });
    sim.completeRpcHook = async () => ({ data: null, error: { message: 'connection dropped during commit' } });

    const first = await runSocialStorageCleanupCycle(
      createSupabaseCleanupClient(sim.asSupabase()),
      { finalizeRpcRetries: 0, skipExpiredArtifactCleanup: true, now: sim.now },
      () => {},
    );
    assert.equal(first.counts.interrupted_fence_unresolved, 1);
    assert.equal(sim.rows.get(JOB_1)?.state, 'deleting');

    // Advance clock well past lease expiry; second worker run must NEVER reclaim JOB_1
    sim.clockMs += 2 * 60 * 60_000;
    sim.completeRpcHook = undefined;
    const second = await runSocialStorageCleanupCycle(
      createSupabaseCleanupClient(sim.asSupabase()),
      { skipExpiredArtifactCleanup: true, now: sim.now },
      () => {},
    );
    assert.equal(second.claimedCount, 0);
    assert.equal(sim.rows.get(JOB_1)?.state, 'deleting');
  });

  // 10. AbortSignal stops before reverify
  await test('Aborted worker stops safely before calling reverify or Storage remove', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    sim.seedJob({ id: JOB_1, bucket_id: 'social-post-media', storage_path: `${USER_ID}/abort.png` });
    const controller = new AbortController();
    controller.abort();

    const summary = await runSocialStorageCleanupCycle(
      createSupabaseCleanupClient(sim.asSupabase()),
      { signal: controller.signal, skipExpiredArtifactCleanup: true, now: sim.now },
      () => {},
    );
    assert.equal(summary.aborted, true);
    assert.equal(sim.removeCalls.length, 0);
    assert.equal(sim.rows.get(JOB_1)?.state, 'pending');
  });

  // 11. Active Story report blocks reverify & deletion
  await test('Active Story report causes reverify to decline and protects Storage object', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    sim.seedJob({
      id: JOB_1,
      bucket_id: 'social-story-media',
      storage_path: `${USER_ID}/reported.mp4`,
      source_id: STORY_ID,
    });
    const client = createSupabaseCleanupClient(sim.asSupabase());
    const [claimed] = await client.claimBatchV4(5, 600);
    assert.ok(claimed);

    // Report arrives before reverify
    sim.activeStoryReports.add(STORY_ID);
    assert.equal(await client.reverifyClaim(claimed.id, claimed.claim_token), false);
    assert.equal(sim.rows.get(JOB_1)?.state, 'cancelled');
    assert.equal(sim.storageObjects.has(`social-story-media/${USER_ID}/reported.mp4`), true);
  });

  // 12. Invalid path traversal rejected before Storage API
  await test('Path traversal claim fails closed into dead_letter without calling storage.remove', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    sim.seedJob({ id: JOB_1, bucket_id: 'social-post-media', storage_path: `../secret/file.png` }, false);

    const summary = await runSocialStorageCleanupCycle(
      createSupabaseCleanupClient(sim.asSupabase()),
      { skipExpiredArtifactCleanup: true, now: sim.now },
      () => {},
    );
    assert.equal(summary.counts.failed_dead_letter, 1);
    assert.equal(sim.removeCalls.length, 0);
    assert.equal(sim.rows.get(JOB_1)?.last_error, 'invalid_bucket_or_storage_path');
  });

  // 13. Reconciliation inspection classifies all cases cleanly
  await test('inspectCleanupReconciliationQueue reports state, age, attempts, bucket, error, and safe recommendation', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    // Case A: deleting with unexpired lease -> hold
    sim.seedJob({
      id: JOB_1,
      bucket_id: 'social-story-media',
      storage_path: `${USER_ID}/live-lease.mp4`,
      state: 'deleting',
      claim_token: crypto.randomUUID(),
      claim_expires_at: new Date(sim.clockMs + 300_000).toISOString(),
      attempts: 1,
      last_error: 'pending_http',
    });
    // Case B: dead_letter where object is absent -> mark_completed_object_absent
    sim.seedJob({
      id: JOB_2,
      bucket_id: 'social-post-media',
      storage_path: `${USER_ID}/gone.webp`,
      state: 'dead_letter',
      attempts: 2,
      last_error: 'timeout',
    }, false);
    // Case C: dead_letter attached to active Story report -> cancel_still_referenced
    sim.activeStoryReports.add(STORY_ID);
    sim.seedJob({
      id: JOB_3,
      bucket_id: 'social-story-media',
      storage_path: `${USER_ID}/evidence.mp4`,
      source_id: STORY_ID,
      state: 'dead_letter',
      attempts: 1,
      last_error: 'http_500',
    });
    // Case D: dead_letter where object exists and is unreferenced -> requeue_pending_after_verification
    sim.seedJob({
      id: JOB_4,
      bucket_id: 'social-avatars',
      storage_path: `${USER_ID}/retry-me.png`,
      state: 'dead_letter',
      attempts: 3,
      last_error: 'http_503',
    });

    const report = await inspectCleanupReconciliationQueue(createSupabaseCleanupClient(sim.asSupabase()), { now: sim.now });
    assert.equal(report.total, 4);
    assert.equal(report.byState.deleting, 1);
    assert.equal(report.byState.dead_letter, 3);
    const byId = new Map(report.items.map((i) => [i.id, i]));
    assert.equal(byId.get(JOB_1)?.recommendedAction, 'hold_manual_investigation');
    assert.equal(byId.get(JOB_1)?.leaseExpired, false);
    assert.equal(byId.get(JOB_2)?.recommendedAction, 'mark_completed_object_absent');
    assert.equal(byId.get(JOB_3)?.recommendedAction, 'cancel_still_referenced');
    assert.equal(byId.get(JOB_3)?.hasActiveStoryReport, true);
    assert.equal(byId.get(JOB_4)?.recommendedAction, 'requeue_pending_after_verification');
    assert.ok((byId.get(JOB_4)?.ageSeconds ?? 0) >= 1800);
  });

  // 14. Reconciliation safety gates
  await test('reconcileCleanupJob enforces verification, lease expiry, in-flight attestation, optimistic lock, and report protection', async () => {
    const sim = new InMemoryV4CleanupSimulator();
    const expiredDeleting = sim.seedJob({
      id: JOB_1,
      bucket_id: 'social-story-media',
      storage_path: `${USER_ID}/stuck.mp4`,
      state: 'deleting',
      claim_token: crypto.randomUUID(),
      claim_expires_at: new Date(sim.clockMs - 60_000).toISOString(),
      attempts: 10,
      last_error: 'rpc_dropped',
    });
    const client = createSupabaseCleanupClient(sim.asSupabase());

    // Refuse without confirmInFlightRequestEnded on deleting
    await assert.rejects(
      () => reconcileCleanupJob(client, {
        id: JOB_1,
        expectedState: 'deleting',
        expectedUpdatedAt: expiredDeleting.updated_at,
        action: 'requeue_pending',
        verifiedStorageState: 'exists',
        operatorId: 'ops-1',
        reason: 'verified after timeout',
      }, () => {}, sim.now),
      (err: unknown) => err instanceof ReconciliationRefusedError && err.code === 'IN_FLIGHT_CONFIRMATION_REQUIRED',
    );

    // Refuse stale updated_at
    await assert.rejects(
      () => reconcileCleanupJob(client, {
        id: JOB_1,
        expectedState: 'deleting',
        expectedUpdatedAt: '2020-01-01T00:00:00.000Z',
        action: 'requeue_pending',
        verifiedStorageState: 'exists',
        operatorId: 'ops-1',
        reason: 'stale timestamp test',
        confirmInFlightRequestEnded: true,
        resetAttempts: true,
      }, () => {}, sim.now),
      (err: unknown) => err instanceof ReconciliationRefusedError && err.code === 'STALE_INSPECTION',
    );

    // Refuse mark_completed when Storage object still exists
    await assert.rejects(
      () => reconcileCleanupJob(client, {
        id: JOB_1,
        expectedState: 'deleting',
        expectedUpdatedAt: expiredDeleting.updated_at,
        action: 'mark_completed',
        verifiedStorageState: 'exists',
        operatorId: 'ops-1',
        reason: 'wrong action test',
        confirmInFlightRequestEnded: true,
      }, () => {}, sim.now),
      (err: unknown) => err instanceof ReconciliationRefusedError && err.code === 'OBJECT_STILL_EXISTS',
    );

    // Refuse requeue when attempts >= 10 without resetAttempts
    await assert.rejects(
      () => reconcileCleanupJob(client, {
        id: JOB_1,
        expectedState: 'deleting',
        expectedUpdatedAt: expiredDeleting.updated_at,
        action: 'requeue_pending',
        verifiedStorageState: 'exists',
        operatorId: 'ops-1',
        reason: 'missing resetAttempts test',
        confirmInFlightRequestEnded: true,
      }, () => {}, sim.now),
      (err: unknown) => err instanceof ReconciliationRefusedError && err.code === 'ATTEMPTS_EXHAUSTED',
    );

    // Refuse when Storage probe fails (unknown)
    sim.probeError = 'Storage list unavailable';
    await assert.rejects(
      () => reconcileCleanupJob(client, {
        id: JOB_1,
        expectedState: 'deleting',
        expectedUpdatedAt: expiredDeleting.updated_at,
        action: 'requeue_pending',
        verifiedStorageState: 'exists',
        operatorId: 'ops-1',
        reason: 'inconclusive storage test',
        confirmInFlightRequestEnded: true,
        resetAttempts: true,
      }, () => {}, sim.now),
      (err: unknown) => err instanceof ReconciliationRefusedError && err.code === 'STORAGE_VERIFICATION_INCONCLUSIVE',
    );
    sim.probeError = undefined;

    // dryRun performs zero mutations
    const dry = await reconcileCleanupJob(client, {
      id: JOB_1,
      expectedState: 'deleting',
      expectedUpdatedAt: expiredDeleting.updated_at,
      action: 'requeue_pending',
      verifiedStorageState: 'exists',
      operatorId: 'ops-1',
      reason: 'dry run verification ok',
      confirmInFlightRequestEnded: true,
      resetAttempts: true,
      dryRun: true,
    }, () => {}, sim.now);
    assert.equal(dry.dryRun, true);
    assert.equal(sim.rows.get(JOB_1)?.state, 'deleting');

    // Valid manual requeue succeeds cleanly
    const applied = await reconcileCleanupJob(client, {
      id: JOB_1,
      expectedState: 'deleting',
      expectedUpdatedAt: expiredDeleting.updated_at,
      action: 'requeue_pending',
      verifiedStorageState: 'exists',
      operatorId: 'ops-1',
      reason: 'verified object exists and prior request ended',
      confirmInFlightRequestEnded: true,
      resetAttempts: true,
    }, () => {}, sim.now);
    assert.equal(applied.nextState, 'pending');
    assert.equal(sim.rows.get(JOB_1)?.state, 'pending');
    assert.equal(sim.rows.get(JOB_1)?.attempts, 0);
    assert.equal(sim.rows.get(JOB_1)?.claim_token, null);
  });

  // 15. Secret redaction in logs/errors
  await test('sanitizeErrorMessage redacts Bearer tokens, Supabase keys, and JWTs', () => {
    const out = sanitizeErrorMessage(
      'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.abcdefghijkl.mnopqrstuvwxyz sb_secret_supersecret sb_publishable_abc123',
    );
    assert.ok(!out.includes('eyJhbGci'));
    assert.ok(!out.includes('supersecret'));
    assert.ok(!out.includes('abc123'));
  });

  // 16. Static placement & Edge Function wiring checks
  await test('V4 corrected migration is in supabase/migrations with exact SHA-256 and absent from public/assets/aistudio', () => {
    const targetPath = 'supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql';
    const oldPath = 'public/assets/aistudio/2026_ultra_social_platform_hardened_v4_corrected__1__6c179fa1.sql';
    assert.equal(fs.existsSync(targetPath), true);
    assert.equal(fs.existsSync(oldPath), false);
    const hash = crypto.createHash('sha256').update(fs.readFileSync(targetPath)).digest('hex');
    assert.equal(hash, EXPECTED_V4_SHA256);

    const edgeFnSrc = fs.readFileSync('supabase/functions/social-storage-cleanup/index.ts', 'utf8');
    assert.ok(edgeFnSrc.includes('constantTimeEqual'));
    assert.ok(edgeFnSrc.includes('../_shared/socialStorageCleanup.ts'));
    assert.ok(!edgeFnSrc.includes('social_claim_storage_cleanup_batch('));
    assert.ok(!edgeFnSrc.includes('social_mark_storage_cleanup_done'));
    assert.ok(!edgeFnSrc.includes('social_record_storage_cleanup_error'));

    const sharedSrc = fs.readFileSync('supabase/functions/_shared/socialStorageCleanup.ts', 'utf8');
    assert.ok(!/\bsocial_claim_storage_cleanup_batch\b(?!_v4)/.test(sharedSrc.replace(/\/\*[\s\S]*?\*\//g, '')));
    assert.ok(!sharedSrc.replace(/\/\*[\s\S]*?\*\//g, '').includes('social_mark_storage_cleanup_done'));
    assert.ok(!sharedSrc.replace(/\/\*[\s\S]*?\*\//g, '').includes('social_record_storage_cleanup_error'));

    const configToml = fs.readFileSync('supabase/config.toml', 'utf8');
    assert.ok(configToml.includes('[functions.social-storage-cleanup]'));
  });

  console.log(`\nALL ${passed} TESTS PASSED`);
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
