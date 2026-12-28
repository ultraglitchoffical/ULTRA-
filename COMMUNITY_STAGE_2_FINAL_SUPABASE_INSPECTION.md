# ULTRA+ Community — Stage 2 Final Supabase Inspection

**Date:** 2026-12-27  
**Target Migration:** `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql`  
**Mode:** Strictly Read-Only Audit  
**SQL Executed:** **NONE**  
**Migrations Applied / Production Data Modified / Deployed:** **NONE**  
**`launch_approved` Modified:** **NO**  
**Story Deletion / Evidence-Retention Code Modified:** **NO**  
**Verdict:** **`NO-GO`** *(live Supabase verification is unavailable from this environment, and deployment prerequisites remain open; production launch readiness is **NOT** declared)*

---

## Executive Summary

| Verification Area | Local / Static Status | Live Supabase Status |
| --- | --- | --- |
| 1. Connected Supabase project identity | **Verified (static refs only)** | **UNAVAILABLE / `NOT VERIFIED`** |
| 2. Social tables, policies, functions & grants | **Verified (against SQL file)** | **UNAVAILABLE / `NOT VERIFIED`** |
| 3. Storage bucket config & cleanup queue schema | **Verified (SQL + worker code)** | **UNAVAILABLE / `NOT VERIFIED`** |
| 4. Database migration history | **Verified (21 local SQL files)** | **UNAVAILABLE / `NOT VERIFIED`** |
| 5. Backup / PITR availability & recovery options | **Tooling unavailable (`pg_dump` missing)** | **UNAVAILABLE / `NOT VERIFIED`** |
| 6. Corrected V4 migration compatibility | **Verified (1 code conflict + ops gaps)** | **UNAVAILABLE / `NOT VERIFIED`** |
| 7. Required env vars & Edge Function deployment config | **Verified (repo ready; secrets/CLI missing)** | **UNAVAILABLE / `NOT VERIFIED`** |

---

## 1. Connected Supabase Project Identity

### Verified Facts (Local / Static)
- **`.env` keys present:** Only `VITE_WATCH_PARTY_SERVER_URL`. Zero `SUPABASE_*`, `DATABASE_URL`, `POSTGRES*`, `PG*`, `SOCIAL_CLEANUP*`, or `SOCIAL_TURN*` variables exist in `.env` or process `env`.
- **CLIs available:** `node` and `npx` are present. `supabase`, `psql`, `pg_dump`, and `deno` are **missing**.
- **`supabase/config.toml`:** Contains no `project_id`.
- **Hardcoded fallback URL across 5 repo files:** `https://xeixvjbecmtsfbhulmpt.supabase.co` (project ref **`xeixvjbecmtsfbhulmpt`**):
  - `src/lib/supabase.ts:26`
  - `server/services/commentService.ts:11`
  - `server/services/supabaseServer.ts:8`
  - `server/middleware/labAuth.ts:26`
  - `server/middleware/authTokenVerifier.ts:26`
  *(No publishable/secret keys are reproduced in this report.)*
- **Community backend DB client (`server/services/socialDb.ts:443–465`):** Does **not** fall back to the hardcoded URL. It requires `process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL` and a valid server-side `process.env.SUPABASE_SERVICE_ROLE_KEY`, failing closed with HTTP `503 SOCIAL_DB_NOT_CONFIGURED` when unset.

### Unavailable Checks
- Confirming that the live deployed Community backend connects to project **`xeixvjbecmtsfbhulmpt`** (the existing ULTRA+ Supabase project): **UNAVAILABLE / `NOT VERIFIED`**.
- Confirming the live project's organization, region, billing status, and Auth user pool: **UNAVAILABLE / `NOT VERIFIED`**.

---

## 2. Existing Social Tables, Migrations, Policies, Functions & Grants

### Verified Facts (`supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql`)
- **File Integrity:** `129,881` bytes, `3,227` newline-delimited lines (`3,228` lines counting trailing empty line), SHA-256 **`6c179fa13a734d5382d12bab47cdbcde7e32428437158a251369b511ff77160c`**.
- **Placement Clean:** Located at `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql`. Zero `.sql` files remain under `public/`.
- **Header Note:** Internal comment lines `2–3` still reference `2026_ultra_social_platform_hardened_v4.sql` (preserved verbatim byte-for-byte).
- **Static Object Counts:**
  - `CREATE TABLE IF NOT EXISTS`: **36** additive `public.social_*` tables.
  - `ENABLE ROW LEVEL SECURITY`: **36** (100% coverage, `lines 2521–2556`).
  - `DROP POLICY IF EXISTS` / `CREATE POLICY`: **69 / 69** (`0` unmatched).
  - `CREATE OR REPLACE FUNCTION`: **42**.
  - `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon, authenticated`: **42** (`0` unmatched, `lines 2378–2472`).
  - `SET search_path = pg_catalog, public`: **42** (`0` unmatched).
  - Private buckets configured: **3** (`social-avatars`, `social-post-media`, `social-story-media`).
  - Destructive/out-of-scope SQL (`DROP TABLE`, `TRUNCATE`, `DELETE FROM storage.objects`, `ALTER TABLE` on `profiles`/`content_comments`/`my_list`/`watch_history`): **0 matches**.
- **Function Privilege Tiers (`lines 2378–2472`):**
  - 18 internal/trigger helpers (including Story evidence triggers): no client/service `EXECUTE` grant.
  - 11 backend RPCs/helpers (`social_is_storage_path_referenced`, `social_get_feedback_totals`, `social_cleanup_expired_artifacts`, `social_cleanup_expired_artifacts_v2`, `social_claim_storage_cleanup_batch_v4`, `social_reverify_storage_cleanup_claim`, `social_complete_storage_cleanup_claim`, `social_fail_storage_cleanup_claim`, plus the 3 fail-closed legacy stubs): **`service_role` only**.
  - 11 authenticated RLS helpers (including `social_has_active_story_report`, `social_story_has_active_report_for_owner`, `social_is_reported_story_media_path_for_owner`): `authenticated, service_role`.
  - 2 visibility predicates (`social_can_view_post`, `social_can_view_story`): `anon, authenticated, service_role`.
- **Table & View Protections:**
  - `public.social_public_profiles` (`lines 2479–2495`): `WITH (security_invoker = true)`, public columns only.
  - `public.social_profiles` (`lines 2497–2509`): column-level `SELECT`/`UPDATE` allowlists for `anon`/`authenticated`; `service_role` retains full access.
  - `public.social_storage_cleanup_queue` (`lines 2514–2515`): `REVOKE ALL` from `PUBLIC, anon, authenticated`; `GRANT ALL` to `service_role`.
  - `public.social_admin_audit_logs` & `public.social_security_events` (`lines 2512–2513`): `INSERT, UPDATE, DELETE` revoked from `PUBLIC, anon, authenticated`.

### Unavailable Checks
- Live `public.social_*` tables, row counts, columns, constraints, indexes, foreign keys: **UNAVAILABLE / `NOT VERIFIED`**.
- Live `pg_policies`, `pg_proc` (`prosecdef`, `proconfig`, `proacl`), and table/column grants: **UNAVAILABLE / `NOT VERIFIED`**.
- Live `public.social_release_config` row (migration default is `launch_approved = false`, `scheduled_launch_at = '2027-01-16T00:00:00Z'`, `lines 63–64`): **UNAVAILABLE / `NOT VERIFIED`**.

---

## 3. Storage Bucket Configuration & Cleanup Queue Schema

### Verified Facts (Local / Static)
- **Bucket definitions (`lines 3194–3202`):** Idempotent `INSERT ... ON CONFLICT (id) DO UPDATE`:
  - `social-avatars`: `public = false`, `5 MB` (`5,242,880`), `image/jpeg`, `image/png`, `image/webp`.
  - `social-post-media`: `public = false`, `10 MB` (`10,485,760`), `image/jpeg`, `image/png`, `image/webp`, `image/gif`.
  - `social-story-media`: `public = false`, `25 MB` (`26,214,400`), `image/jpeg`, `image/png`, `image/webp`, `video/mp4`, `video/webm`.
- **Storage policies (`lines 3204–3225`):** `social_storage_insert_own` (owner UUID prefix, rejects `..`) and `social_storage_delete_own` (owner-only, protects reported Story media). No `SELECT` or `UPDATE` policies.
- **Cleanup queue schema (`lines 647–744`):**
  - States after `DO $$` constraint upgrade (`lines 716–718`): `pending`, `claimed`, `deleting`, `completed`, `cancelled`, `dead_letter`.
  - Claim check (`lines 728–733`): `claim_token` and `claim_expires_at` required `NOT NULL` iff `state IN ('claimed', 'deleting')`.
  - Note: Inline `CREATE TABLE IF NOT EXISTS` constraints (`lines 657, 668–671`) omit `'deleting'`, immediately replaced by the `DO $$` block in the same transaction (`BEGIN ... COMMIT`).
  - Existing indexes: `social_storage_cleanup_pending_idx` (`lines 738–740`) and `social_storage_cleanup_expired_lease_idx` (`WHERE state = 'claimed'`, `lines 742–744`).
  - Missing indexes (performance/monitoring): no `(bucket_id, source_id)` index on `social_storage_cleanup_queue`, no `(target_type, target_id)` index on `social_reports` (`line 584` indexes `(status, created_at DESC)` only), and no partial index for `'deleting'` or `'dead_letter'`.
- **Worker & reconciliation implementation (local repo, not yet deployed):**
  - `supabase/functions/_shared/socialStorageCleanup.ts`
  - `supabase/functions/social-storage-cleanup/index.ts`
  - `scripts/social_storage_cleanup_worker.ts`
  - `scripts/test_social_storage_cleanup.ts` *(verified offline in prior turn: 16/16 passing)*
  - Uses only V4 fenced RPCs (`social_cleanup_expired_artifacts_v2`, `social_claim_storage_cleanup_batch_v4`, `social_reverify_storage_cleanup_claim`, `social_complete_storage_cleanup_claim`, `social_fail_storage_cleanup_claim`, `social_is_storage_path_referenced`). Never calls deprecated `0A000` legacy RPCs and never auto-reclaims `'deleting'` rows.

### Unavailable Checks
- Live existence/settings/object counts of the 3 Storage buckets and any orphaned objects: **UNAVAILABLE / `NOT VERIFIED`**.
- Live `storage.objects` policies: **UNAVAILABLE / `NOT VERIFIED`**.
- Live `public.social_storage_cleanup_queue` row counts, stuck `'deleting'`/`'dead_letter'` rows, or legacy constraint values: **UNAVAILABLE / `NOT VERIFIED`**.

---

## 4. Database Migration History

### Verified Facts (Local `supabase/migrations/` — 21 Files Total)
Social migrations present (all pre-existing files untouched):
- `2026_ultra_social_platform.sql` (`48,222` bytes — original)
- `2026_ultra_social_platform_hardened.sql` (`83,948` bytes — V1)
- `2026_ultra_social_platform_hardened_v2.sql` (`95,678` bytes — V2)
- `2026_ultra_social_platform_hardened_v3.sql` (`97,713` bytes — V3)
- `2026_ultra_social_platform_hardened_v4.sql` (`121,820` bytes — earlier V4)
- `2026_ultra_social_platform_hardened_v4_corrected.sql` (`129,881` bytes — **target corrected V4**, SHA-256 `6c179fa13a734d5382d12bab47cdbcde7e32428437158a251369b511ff77160c`)

*(Plus 15 non-Social ULTRA+ migrations in the same directory.)*

### Unavailable Checks
- Live `supabase_migrations.schema_migrations` table and which (if any) Social migrations are already applied in Supabase: **UNAVAILABLE / `NOT VERIFIED`**.

---

## 5. Backup / PITR Availability & Recovery Options

### Unavailable Checks
- Supabase Point-in-Time Recovery (PITR) enabled status & retention window: **UNAVAILABLE / `NOT VERIFIED`**.
- Automated daily backup availability and last successful backup timestamp: **UNAVAILABLE / `NOT VERIFIED`**.
- Verified restore test on a non-production target: **UNAVAILABLE / `NOT VERIFIED`**.
- Pre-apply `pg_dump` snapshot: **UNAVAILABLE** (`pg_dump` is not installed and no DB credentials are configured in this environment).

---

## 6. Corrected V4 Compatibility Assessment

### Verified Compatible (Static)
- **Existing app RPC callers (2 total):**
  - `server/services/socialDb.ts:1069` → `social_cleanup_expired_artifacts` (exact 2-column signature preserved at `lines 2068–2096`; `service_role` execute grant preserved).
  - `server/services/socialDb.ts:1287` → `social_get_feedback_totals` (`line 2038`; `service_role` execute grant preserved).
- **New cleanup worker/Edge Function:** Calls exact V4 fenced RPC names & argument names (`p_limit`, `p_lease_seconds`, `p_id`, `p_claim_token`, `p_error`, `p_bucket_id`, `p_storage_path`). Zero calls to deprecated `0A000` stubs.
- **Idempotency:** All 69 policies drop-then-create; 36 tables use `CREATE TABLE IF NOT EXISTS`; `DO $$` upgrades `social_storage_cleanup_queue` CHECK constraints safely (assuming live data contains no unexpected `state`/`reason` values — `NOT VERIFIED`).
- **Evidence protection & deadlock ordering:** `social_guard_story_report_evidence()` and expiry deletion share consistent lock order (`social_stories` → `social_storage_cleanup_queue ORDER BY q.id`). `social_has_active_story_report()` gates on `service_role` or `social_is_moderator()`.

### Verified Incompatibility / Open Risks
1. **BLOCKER — `server/services/socialService.ts:1722–1743` (intentionally untouched):** Moderator `remove_content` on a reported Story calls `this.repo.deleteStory(targetId)` (`line 1726`) **before** `this.repo.updateReport(reportId, { status: 'actioned', ... })` (`line 1742`). Under `v4_corrected`, `trg_social_guard_story_evidence_delete` (`lines 1847–1865`, `1980–1983`) will reject that deletion with `ERRCODE '55000'`.
2. **HIGH — Deprecated legacy cleanup RPCs fail closed (`ERRCODE '0A000'`, `lines 2330–2372`):** Safe for in-repo code (`0` callers), but any external/out-of-repo worker calling the old signatures will fail immediately after apply.
3. **MEDIUM — Stale comment in SQL (`line 2147`):** Still describes exponential backoff up to 24h after 10 attempts, whereas `social_fail_storage_cleanup_claim` (`lines 2316–2323`) sends every failure in `'deleting'` directly to `'dead_letter'`.
4. **MEDIUM — Missing live-DB compatibility check:** Existing rows in `social_storage_cleanup_queue` (if any) must be inspected before applying the upgraded `CHECK` constraints (`lines 690–735`).
5. **LOW — Missing supporting indexes** on `social_reports (target_type, target_id)`, `social_storage_cleanup_queue (bucket_id, source_id)`, and partial index for `'deleting'`/`'dead_letter'`.

---

## 7. Required Environment Variables & Edge Function Deployment Configuration

### Environment Variables
| Variable | Scope | Declared in `.env.example` | Present in This Env |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Frontend (public) | Yes (`line 22`) | **No** |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend (public) | Yes (`line 23`) | **No** |
| `SUPABASE_URL` | Server / Edge Function | Yes (`line 24`) | **No** |
| `SUPABASE_PUBLISHABLE_KEY` | Server | Yes (`line 25`) | **No** |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server / Edge Function ONLY** | Yes (`line 26`) | **No** |
| `SOCIAL_CLEANUP_JOB_SECRET` | **Server / Edge Function ONLY** | Yes (`line 70`) | **No** |
| `SOCIAL_TURN_URL` / `SOCIAL_TURN_USERNAME` / `SOCIAL_TURN_CREDENTIAL` | Server ONLY (optional) | Yes (`lines 65–67`) | **No** |

*(Also referenced by `supabase/functions/recombee-sync/index.ts` and unrelated to Social: `SYNC_JOB_SECRET`, `RECOMBEE_*`.)*

### Edge Function Configuration (`supabase/config.toml` & `supabase/functions/`)
- **`supabase/functions/` directories:** `_shared/`, `recombee-sync/`, `social-storage-cleanup/`.
- **`supabase/config.toml`:**
  - `[functions.recombee-sync]` → `verify_jwt = false` (internal constant-time auth).
  - `[functions.social-storage-cleanup]` → `verify_jwt = false` (internal constant-time verification of `SOCIAL_CLEANUP_JOB_SECRET` or `SUPABASE_SERVICE_ROLE_KEY`).
- **Deployment Status:** **NOT DEPLOYED / NOT OPERATIONAL.** Requires:
  1. `supabase` CLI linked to the confirmed ULTRA+ project (`xeixvjbecmtsfbhulmpt` once verified).
  2. Edge Function secrets configured (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SOCIAL_CLEANUP_JOB_SECRET`).
  3. Deployment of `social-storage-cleanup` and configuration of a live scheduler (e.g. `pg_cron` or external cron calling `POST` with `{"action":"run"}` and `x-cleanup-secret`).
  4. Post-deploy verification of `{"action":"health"}`, `{"action":"inspect"}`, and a staging test run.

---

## Consolidated Blockers Before Any Staging / Production Apply

1. **Live Supabase inspection unavailable (`NOT VERIFIED`):** Project identity, migration history, existing tables/RLS/grants, Storage buckets/objects, `social_release_config.launch_approved`, and cleanup queue contents must all be verified directly against the live project.
2. **Backup / PITR unverified:** Confirm PITR/daily backups and capture a pre-change backup before any SQL apply.
3. **Moderator Story deletion conflict (`server/services/socialService.ts:1722–1743`):** Will fail with `ERRCODE '55000'` under `v4_corrected` until updated (left untouched per scope).
4. **External legacy cleanup worker check:** Confirm no deployed/external cron job still invokes the deprecated `0A000` cleanup RPCs.
5. **Cleanup Edge Function not deployed or scheduled:** Missing live `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SOCIAL_CLEANUP_JOB_SECRET`, `supabase` CLI, and live schedule.
6. **Pre-existing backend items from earlier audits** (discoverability query parity, call signal recipient/state filtering, avatar/cover storage-path UI, direct signed upload URLs, TURN credentials) remain outside this inspection's scope.

---

## Read-Only Live Inspection SQL Checklist (NOT EXECUTED)

Run these read-only queries manually in the live ULTRA+ Supabase SQL Editor to clear every **`NOT VERIFIED`** item:

```sql
-- 1. Applied Social migration history
SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE name ILIKE '%social%'
ORDER BY version;

-- 2. Existing public.social_* tables and RLS status
SELECT t.table_name, c.relrowsecurity AS rls_enabled
FROM information_schema.tables t
JOIN pg_class c ON c.relname = t.table_name
JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
WHERE t.table_schema = 'public' AND t.table_name LIKE 'social_%'
ORDER BY t.table_name;

-- 3. Release config (confirm launch_approved = false)
SELECT id, release_state, social_enabled, beta_enabled,
       maintenance_mode, launch_approved, scheduled_launch_at
FROM public.social_release_config;

-- 4. Cleanup queue rows & constraint compatibility
SELECT state, reason, COUNT(*) AS row_count,
       MIN(created_at) AS oldest, MAX(updated_at) AS newest
FROM public.social_storage_cleanup_queue
GROUP BY state, reason
ORDER BY state, reason;

-- 5. Active Story reports
SELECT status, COUNT(*) AS count
FROM public.social_reports
WHERE target_type = 'story'
GROUP BY status;

-- 6. Storage buckets & object counts
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id IN ('social-avatars', 'social-post-media', 'social-story-media')
ORDER BY id;

SELECT bucket_id, COUNT(*) AS object_count
FROM storage.objects
WHERE bucket_id IN ('social-avatars', 'social-post-media', 'social-story-media')
GROUP BY bucket_id;

-- 7. Policies on social_* and storage.objects
SELECT schemaname, tablename, policyname, cmd, roles
FROM pg_policies
WHERE (schemaname = 'public' AND tablename LIKE 'social_%')
   OR (schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE 'social_%')
ORDER BY schemaname, tablename, policyname;

-- 8. Functions, SECURITY DEFINER flag, search_path & ACLs
SELECT p.proname,
       pg_get_function_identity_arguments(p.oid) AS args,
       p.prosecdef,
       p.proconfig,
       p.proacl
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname LIKE 'social_%'
ORDER BY p.proname;
```
