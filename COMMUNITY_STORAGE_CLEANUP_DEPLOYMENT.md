# ULTRA+ Community — `social-storage-cleanup` Deployment Configuration

**Status:** **READY FOR MANUAL DEPLOYMENT** *(not deployed, not scheduled, and **not operational** yet)*  
**Target Migration:** `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql` *(must be applied first)*  
**Existing ULTRA+ Supabase Project Ref:** `xeixvjbecmtsfbhulmpt` *(confirm live before linking)*  
**SQL Executed / Secrets Configured / Deployed:** **NONE**  
**`launch_approved` / Story Deletion / Evidence Retention Modified:** **NO**

---

## 1. Static Verification Summary

| Check | Status | Verified Detail |
| --- | --- | --- |
| Edge Function entrypoint | **Ready** | `supabase/functions/social-storage-cleanup/index.ts` (`11,018` bytes) |
| Shared V4 fenced engine | **Ready** | `supabase/functions/_shared/socialStorageCleanup.ts` (`50,488` bytes) |
| Node.js CLI / fallback runner | **Ready** | `scripts/social_storage_cleanup_worker.ts` (`7,125` bytes) |
| `supabase/config.toml` registration | **Ready** | `[functions.social-storage-cleanup]` with `verify_jwt = false` (enforces internal constant-time auth via `constantTimeEqual`) |
| Exact V4 fenced RPCs called | **Verified** | `social_cleanup_expired_artifacts_v2`, `social_claim_storage_cleanup_batch_v4`, `social_reverify_storage_cleanup_claim`, `social_complete_storage_cleanup_claim`, `social_fail_storage_cleanup_claim`, `social_is_storage_path_referenced` |
| Legacy unfenced RPCs called | **Verified: NONE (0)** | Zero calls to `social_claim_storage_cleanup_batch`, `social_mark_storage_cleanup_done`, or `social_record_storage_cleanup_error` in code |
| Hardcoded credentials / secrets | **Verified: NONE (0)** | Zero hardcoded service-role keys, JWTs, secrets, or project refs inside function/shared/CLI files; rejects `sb_publishable_*`, `mock`, and `<20`-char keys |
| `.env.example` placeholders | **Ready** | Declares `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY=""`, `SOCIAL_CLEANUP_JOB_SECRET=""` (no secret values) |
| Offline unit tests | **Passed (prior turn)** | `scripts/test_social_storage_cleanup.ts` (`16/16` passed) |

---

## 2. Exact Required Secrets (Server / Edge Function Only)

Configure these **exclusively** in Supabase Edge Function Secrets (never prefix with `VITE_`, never commit values, never expose to browsers):

| Secret | Required | Purpose & Notes |
| --- | --- | --- |
| `SUPABASE_URL` | Yes | Base URL of the existing ULTRA+ Supabase project (normally auto-injected by Supabase Edge Runtime; verify via `health`). |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | `service_role` key for executing V4 fenced `service_role`-only RPCs, Storage `remove()`/`list()`, and reconciliation reads/updates (normally auto-injected by Supabase Edge Runtime; rejected if publishable/mock/`<20` chars). |
| `SOCIAL_CLEANUP_JOB_SECRET` | Yes (recommended) | High-entropy random bearer/header secret (e.g. `openssl rand -hex 32`) used by the scheduler/operator via `x-cleanup-secret` (or `Authorization: Bearer`) so the `SUPABASE_SERVICE_ROLE_KEY` is never placed in cron jobs or operator scripts. |

---

## 3. Manual Deployment Instructions *(Do Not Run Without Live Access & Approval)*

Prerequisites (outside this container — `supabase` CLI is not installed here):
- Confirmed backup/PITR and live read-only check completed (`COMMUNITY_STAGE_2_FINAL_SUPABASE_INSPECTION.md`).
- `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql` applied and verified.
- `launch_approved` remains `false`.

```bash
# 1. Authenticate and link to the confirmed existing ULTRA+ Supabase project
supabase login
supabase link --project-ref <CONFIRMED_PROJECT_REF>

# 2. Generate and set the dedicated job secret (never paste real values into chat/git)
#    (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are auto-provided by Supabase Edge Runtime;
#     verify both show true in the health check below.)
supabase secrets set SOCIAL_CLEANUP_JOB_SECRET="<STRONG_RANDOM_SECRET>"

# 3. Confirm secret names (does not print secret values)
supabase secrets list

# 4. Deploy ONLY the social-storage-cleanup Edge Function
#    (--no-verify-jwt matches [functions.social-storage-cleanup] verify_jwt = false in config.toml;
#     auth is enforced inside the handler in constant time.)
supabase functions deploy social-storage-cleanup --no-verify-jwt
```

---

## 4. Scheduling Instructions *(Choose One — NOT Applied)*

### Option A: Supabase `pg_cron` + `pg_net` with Vault Secrets *(Recommended)*
Store the function URL and `SOCIAL_CLEANUP_JOB_SECRET` in **Supabase Vault** first (never hardcode secrets in cron SQL):

1. In Supabase Dashboard → **Database → Vault**, add:
   - `social_cleanup_function_url` = `https://<CONFIRMED_PROJECT_REF>.supabase.co/functions/v1/social-storage-cleanup`
   - `social_cleanup_job_secret` = `<SAME_VALUE_AS_EDGE_FUNCTION_SECRET>`
2. Schedule hourly (or every 15 minutes during staging load checks) via SQL Editor once approved:

```sql
-- MANUAL ONLY — DO NOT EXECUTE WITHOUT APPROVAL
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.schedule(
  'social-storage-cleanup-hourly',
  '0 * * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'social_cleanup_function_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cleanup-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'social_cleanup_job_secret')
    ),
    body := jsonb_build_object(
      'action', 'run',
      'limit', 25,
      'leaseSeconds', 600,
      'concurrency', 3,
      'maxRemoveRetries', 2
    )
  );
  $$
);
```

### Option B: External Cron / Node.js Worker
Using any server-side scheduler with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in its secret store:
```bash
npx tsx scripts/social_storage_cleanup_worker.ts run --limit=25 --lease-seconds=600 --concurrency=3 --max-retries=2
```

---

## 5. Health, Inspection & Staging Verification Commands

Set shell variables locally in your operator terminal (never commit them):
```bash
export CLEANUP_URL="https://<CONFIRMED_PROJECT_REF>.supabase.co/functions/v1/social-storage-cleanup"
export CLEANUP_SECRET="<SOCIAL_CLEANUP_JOB_SECRET>"
```

### 5.1 Health Check *(returns presence booleans only — never secret values)*
```bash
curl -sS -X POST "$CLEANUP_URL" \
  -H "Content-Type: application/json" \
  -H "x-cleanup-secret: $CLEANUP_SECRET" \
  -d '{"action":"health"}' | jq .
```
Expected: `ok: true`, `configured.supabaseUrl: true`, `configured.serviceRoleKey: true`, `configured.cleanupJobSecret: true`.

### 5.2 Negative Auth Check *(must return HTTP `401`)*
```bash
curl -sS -o /dev/null -w "%{http_code}\n" -X POST "$CLEANUP_URL" \
  -H "Content-Type: application/json" \
  -d '{"action":"health"}'
```

### 5.3 Read-Only Inspection of `deleting` / `dead_letter` Queue Rows
```bash
curl -sS -X POST "$CLEANUP_URL" \
  -H "Content-Type: application/json" \
  -H "x-cleanup-secret: $CLEANUP_SECRET" \
  -d '{"action":"inspect","state":"all","limit":50,"probeStorage":true}' | jq .
```

### 5.4 Controlled Staging Run *(small batch, after V4 migration apply)*
```bash
curl -sS -X POST "$CLEANUP_URL" \
  -H "Content-Type: application/json" \
  -H "x-cleanup-secret: $CLEANUP_SECRET" \
  -d '{"action":"run","limit":5,"leaseSeconds":600,"concurrency":1,"maxRemoveRetries":1}' | jq .
```
Verify:
- `ok: true` and `summary.counts.interrupted_fence_unresolved === 0`.
- Active Story-reported media is skipped / cancelled (never deleted).
- Completed rows transition `pending → claimed → deleting → completed` with `claim_token = NULL`.
- Deleted objects are gone from private Storage buckets.

### 5.5 Dry-Run Verified Manual Reconciliation *(single job, zero mutations)*
```bash
curl -sS -X POST "$CLEANUP_URL" \
  -H "Content-Type: application/json" \
  -H "x-cleanup-secret: $CLEANUP_SECRET" \
  -d '{
    "action": "reconcile",
    "id": "<JOB_UUID>",
    "expectedState": "dead_letter",
    "expectedUpdatedAt": "<UPDATED_AT_FROM_INSPECT>",
    "reconcileAction": "mark_completed",
    "verifiedStorageState": "absent",
    "operatorId": "<YOUR_OPERATOR_ID>",
    "reason": "Verified object absent in Storage",
    "dryRun": true
  }' | jq .
```
*(For `deleting` rows, reconciliation also requires an expired lease and `"confirmInFlightRequestEnded": true`. To apply after checking `dryRun`, set `"dryRun": false`.)*

### 5.6 Equivalent Local CLI Commands *(server-side env required)*
```bash
npx tsx scripts/social_storage_cleanup_worker.ts inspect --state=all --limit=50
npx tsx scripts/social_storage_cleanup_worker.ts run --limit=5 --concurrency=1 --max-retries=1
npx tsx scripts/social_storage_cleanup_worker.ts reconcile \
  --id="<JOB_UUID>" \
  --expected-state=dead_letter \
  --expected-updated-at="<UPDATED_AT_FROM_INSPECT>" \
  --action=mark_completed \
  --verified-storage-state=absent \
  --operator="<YOUR_OPERATOR_ID>" \
  --reason="Verified object absent in Storage" \
  --dry-run
```

---

## 6. Ready vs. Requires Manual Supabase Access

### Ready in Repository
- Edge Function (`supabase/functions/social-storage-cleanup/index.ts`), shared V4 engine (`supabase/functions/_shared/socialStorageCleanup.ts`), and CLI runner (`scripts/social_storage_cleanup_worker.ts`).
- `supabase/config.toml` entry (`[functions.social-storage-cleanup]`, `verify_jwt = false`).
- `.env.example` placeholders (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SOCIAL_CLEANUP_JOB_SECRET`).
- Offline tests (`scripts/test_social_storage_cleanup.ts`, `16/16` passed previously).
- Exact deployment, Vault/cron scheduling, health, auth, inspection, staging run, and dry-run reconciliation commands above.

### Still Requires Manual Supabase Access
- Verifying live project ref (`xeixvjbecmtsfbhulmpt`), backups/PITR, migration history, and `launch_approved = false`.
- Applying `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql` (and resolving the out-of-scope `server/services/socialService.ts` Story-deletion ordering conflict before live moderation removal).
- Setting `SOCIAL_CLEANUP_JOB_SECRET` (and confirming `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` in the Edge Runtime).
- Deploying `social-storage-cleanup` via Supabase CLI and enabling the Vault + `pg_cron` (or external) schedule.
- Running live `health`, `401` negative auth, `inspect`, and small-batch staging `run` verification before claiming the worker is operational.
