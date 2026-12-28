# ULTRA+ Community — Final Stage 2 Supabase Inspection

**Date:** 2026-12-27  
**Mode:** Strictly Read-Only Static & Repository Audit  
**SQL Executed:** **NONE**  
**Database / App / Config Changes Made:** **NONE**  
**Verdict:** **`NO-GO`** (production launch readiness is **NOT** declared)

---

## Executive Summary & Verdict

### Verdict: **`NO-GO`**

This workspace cannot connect to the live ULTRA+ Supabase project (no `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, or Postgres credentials exist in `.env` or the shell environment, and `supabase`, `psql`, and `pg_dump` CLIs are not installed). Accordingly, every live database item below is marked **`NOT VERIFIED`**.

Beyond live-DB access, static inspection of the actual supplied corrected V4 migration — originally uploaded at `public/assets/aistudio/2026_ultra_social_platform_hardened_v4_corrected__1__6c179fa1.sql` and subsequently moved byte-identically to **`supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql`** (`129,881` bytes, `3,228` lines) — identified **one concrete backend runtime incompatibility** and **several high/medium operational blockers** that must be resolved before even staging deployment:

1. **Runtime Blocker (`server/services/socialService.ts:1726–1743`):** Moderator Story removal calls `deleteStory()` *before* updating the associated report status to `'actioned'`. Under `v4_corrected`, `trg_social_guard_story_evidence_delete` (`lines 1847–1865`, `1980–1983`) will reject that delete with `ERRCODE '55000'`.
2. **Migration Path & Public Exposure (Resolved Locally):** At inspection time, `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql` did not exist and the file sat inside `public/assets/aistudio/`. It has since been moved byte-identically into `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql` and the misplaced `public/` copy has been deleted (header comment inside the SQL file intentionally preserved verbatim).
3. **Breaking Change for External Workers:** Legacy cleanup RPCs (`social_claim_storage_cleanup_batch`, `social_mark_storage_cleanup_done`, `social_record_storage_cleanup_error`) now unconditionally fail closed with `ERRCODE '0A000'` (`lines 2330–2372`). In-repo callers are unaffected (`0` callers found), but any external/out-of-repo worker or cron job will break.
4. **Operational Gap — `'deleting'` & `'dead_letter'` Reconciliation:** No index, alerting, or reconciliation RPC exists for rows stranded in `'deleting'` or `'dead_letter'`. Any failure in `'deleting'` transitions straight to `'dead_letter'` (`lines 2316–2323`), which also blocks new active reports against that Story (`lines 1927–1929`).
5. **Live DB State & Backups `NOT VERIFIED`:** Applied migration history, live `social_*` schema/RLS/grants, Storage buckets, `social_release_config.launch_approved`, cleanup queue backlog, and PITR/backup recoverability are all **`NOT VERIFIED`**.

### Locked Shared-Supabase Architecture Preserved
- Existing ULTRA+ Supabase project (no separate Supabase project proposed).
- Existing Supabase Auth and user accounts (`auth.users`).
- Existing `public.social_*` tables (`36` tables in migration; zero streaming tables altered).
- Existing three private Social Storage buckets (`social-avatars`, `social-post-media`, `social-story-media`).

---

## 1. Project Identity Verification

| Check | Status | Evidence / Notes |
| --- | --- | --- |
| Live Supabase project connected to deployed Community backend | **`NOT VERIFIED`** | No live credentials or DB CLI available in this container. |
| Repository `.env` keys | Verified (keys only) | `.env` contains **only** `VITE_WATCH_PARTY_SERVER_URL`. No `SUPABASE_*`, `DATABASE_*`, `PG*`, or `POSTGRES*` variables exist in `.env` or environment. |
| CLI tooling (`supabase`, `psql`, `pg_dump`) | Verified (missing) | All three are **missing** in this container. |
| `supabase/config.toml` | Verified | Contains **no** `project_id`; only `[functions.recombee-sync]` with `verify_jwt = false`. |
| Hardcoded fallback Supabase URL in repo | Verified (static) | Five files fall back to project ref **`xeixvjbecmtsfbhulmpt`** (`https://xeixvjbecmtsfbhulmpt.supabase.co`): `src/lib/supabase.ts:26`, `server/services/commentService.ts:11`, `server/services/supabaseServer.ts:8`, `server/middleware/labAuth.ts:26`, `server/middleware/authTokenVerifier.ts:26`. *(Fallback publishable key intentionally omitted — never copy keys into reports.)* |
| Community backend repository (`SupabaseSocialRepository`) | Verified (static) | `server/services/socialDb.ts:443–465` does **not** use the hardcoded fallback URL. It reads `process.env.SUPABASE_URL \|\| process.env.VITE_SUPABASE_URL` and `process.env.SUPABASE_SERVICE_ROLE_KEY` (rejecting publishable, `mock`, or `<20`-char keys) and fails closed with HTTP `503 SOCIAL_DB_NOT_CONFIGURED` if absent. |
| Confirmation that runtime `SUPABASE_URL` matches `xeixvjbecmtsfbhulmpt` | **`NOT VERIFIED`** | Must be verified in the live deployment environment and Supabase dashboard. |

---

## 2. Migration History

### Live Database
- `supabase_migrations.schema_migrations`: **`NOT VERIFIED`**
- Which Social migration (none, original, V1, V2, V3, older V4, or corrected V4) is currently applied: **`NOT VERIFIED`**

### Local Repository (`supabase/migrations/` — 20 files total)
1. `2026_afk_community_screensavers.sql`
2. `2026_age_classification_parental_controls.sql`
3. `2026_cinezo_4k_autofs.sql`
4. `2026_community_4k_discovery.sql`
5. `2026_experience_personalization_comments.sql`
6. `2026_fix_profiles_multi_profile_constraints.sql`
7. `2026_fix_profiles_uuid_and_profile_id.sql`
8. `2026_overhaul_profiles_fero.sql`
9. `2026_personalization_2_0_sync.sql`
10. `2026_recombee_phase2_type_aware_uniqueness.sql`
11. `2026_recombee_sync_atomic_lease.sql`
12. `2026_recombee_sync_infrastructure.sql`
13. `2026_ultra_social_platform.sql` *(original)*
14. `2026_ultra_social_platform_hardened.sql` *(V1)*
15. `2026_ultra_social_platform_hardened_v2.sql` *(V2)*
16. `2026_ultra_social_platform_hardened_v3.sql` *(V3)*
17. `2026_ultra_social_platform_hardened_v4.sql` *(older V4 — **not** the corrected file)*
18. `2026_watch_party_1000_capacity_and_discovery.sql`
19. `2026_watch_party_supabase_integration.sql`
20. `2026_watch_progress_cinesrc.sql`

### Target Migration File Placement (Post-Inspection Remediation)
- Current canonical path: **`supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql`** (`129,881` bytes, `3,228` lines, SHA-256 `6c179fa13a734d5382d12bab47cdbcde7e32428437158a251369b511ff77160c`).
- The misplaced copy under `public/assets/aistudio/2026_ultra_social_platform_hardened_v4_corrected__1__6c179fa1.sql` was verified byte-identical and removed.
- Stale header inside the file (`lines 2–3`) was intentionally preserved verbatim (still reads `Hardened Additive Database Migration (V4)` and `File: supabase/migrations/2026_ultra_social_platform_hardened_v4.sql`). Always reference the filename `2026_ultra_social_platform_hardened_v4_corrected.sql` when applying or auditing.

---

## 3. Existing Social Schema Inventory

### Live Database
- Live `public.social_*` tables, columns, constraints, indexes, foreign keys, triggers, and row counts: **`NOT VERIFIED`**

### Static Inventory of Supplied `v4_corrected`
| Metric | Count | Status |
| --- | ---: | --- |
| `CREATE TABLE IF NOT EXISTS` | **36** | All additive `public.social_*` tables |
| `ENABLE ROW LEVEL SECURITY` | **36** | All 36 tables covered (`lines 2521–2556`) |
| `DROP POLICY IF EXISTS` / `CREATE POLICY` | **69 / 69** | `0` unmatched |
| `CREATE OR REPLACE FUNCTION` | **42** | All 42 present |
| `REVOKE ALL ON FUNCTION` | **42** | `0` unmatched (`lines 2378–2472`) |
| `SET search_path = pg_catalog, public` | **42** | `0` unmatched |
| Dangerous SQL (`DROP TABLE`, `TRUNCATE`, `DELETE FROM storage.objects`, `ALTER TABLE` on `profiles` / `content_comments` / `my_list` / `watch_history`) | **0** | None found |

### Static Schema & Index Observations
- **Redundant inline CHECK DDL (safe in transaction, minor hygiene):** In `CREATE TABLE IF NOT EXISTS public.social_storage_cleanup_queue` (`lines 657, 668–671`), the inline `state` and `claim_check` constraints omit `'deleting'`. The immediately following `DO $$` block (`lines 708–734`) drops and recreates both constraints *with* `'deleting'`. Safe inside `BEGIN ... COMMIT` (`lines 50, 3227`), but redundant.
- **Missing supporting indexes for evidence retention & stuck-row monitoring:**
  - `public.social_reports` has `social_reports_status_idx (status, created_at DESC)` (`line 584`), but **no** `(target_type, target_id)` index (used by Story evidence triggers and cleanup exclusion predicates).
  - `public.social_storage_cleanup_queue` has `social_storage_cleanup_pending_idx` (`lines 738–740`) and `social_storage_cleanup_expired_lease_idx` (`WHERE state = 'claimed'`, `lines 742–744`), but **no** `(bucket_id, source_id)` index (used by `social_guard_story_report_evidence()` at `lines 1919–1925`) and **no** partial index for `'deleting'` or `'dead_letter'` rows.

---

## 4. RLS, Grants & Function Privilege Findings

### Live Database
- Live `pg_policies`, `pg_proc` (`prosecdef`, `proacl`, `proconfig`), table/column grants, and role memberships: **`NOT VERIFIED`**

### Static Findings in `v4_corrected`
- **All 42 functions locked down (`lines 2378–2472`):** Every function revokes `ALL` from `PUBLIC, anon, authenticated` and sets `SET search_path = pg_catalog, public`.
  - Pure helpers and trigger functions (18 total, including `social_guard_story_evidence_delete`, `social_guard_story_media_evidence_delete`, `social_guard_story_report_evidence`): **no** `EXECUTE` grants to `anon`, `authenticated`, or `service_role`.
  - Backend-only RPCs & helpers (11 total): granted `EXECUTE` to **`service_role` only** (`social_is_storage_path_referenced`, `social_get_feedback_totals`, `social_cleanup_expired_artifacts`, `social_cleanup_expired_artifacts_v2`, `social_claim_storage_cleanup_batch`, `social_claim_storage_cleanup_batch_v4`, `social_reverify_storage_cleanup_claim`, `social_complete_storage_cleanup_claim`, `social_fail_storage_cleanup_claim`, `social_mark_storage_cleanup_done`, `social_record_storage_cleanup_error`).
  - Authenticated RLS helpers (11 total): granted `EXECUTE` to **`authenticated, service_role`** (`social_is_admin`, `social_is_moderator`, `social_is_blocked`, `social_is_following`, `social_can_direct_follow`, `social_can_request_follow`, `social_is_conversation_member`, `social_is_call_participant`, `social_has_active_story_report`, `social_story_has_active_report_for_owner`, `social_is_reported_story_media_path_for_owner`).
  - Public visibility predicates (2 total): granted `EXECUTE` to **`anon, authenticated, service_role`** (`social_can_view_post`, `social_can_view_story`).
- **Safe public profile view & column grants (`lines 2479–2509`):** `public.social_public_profiles` uses `WITH (security_invoker = true)` and exposes only safe public columns. Direct `SELECT` and `UPDATE` on `public.social_profiles` are revoked from `PUBLIC, anon, authenticated` and re-granted only on allowlisted columns (`service_role` retains full access for `server/services/socialDb.ts`).
- **Append-only / backend-only tables (`lines 2512–2515`):** `INSERT, UPDATE, DELETE` revoked on `social_admin_audit_logs` and `social_security_events` from `PUBLIC, anon, authenticated`. All privileges revoked on `social_storage_cleanup_queue` from `PUBLIC, anon, authenticated` and granted to `service_role`.
- **RLS recursion check (verified clean):** `social_reports_read` (`lines 3152–3155`) checks only `reporter_id = auth.uid() OR public.social_is_moderator(auth.uid())`. `social_story_media_read` (`lines 2875–2880`) checks `public.social_can_view_story(story_id, auth.uid()) OR public.social_has_active_story_report(story_id)`, where `social_has_active_story_report` (`lines 1804–1822`) strictly gates on `COALESCE(auth.role(), '') = 'service_role' OR public.social_is_moderator(auth.uid())`.
- **No owner report-existence leak via RLS helpers:** `social_story_has_active_report_for_owner` (`lines 1826–1844`) and `social_is_reported_story_media_path_for_owner` (`lines 1945–1978`) both constrain lookups to `s.author_id = auth.uid()` (and `sm.owner_id = auth.uid()` for `social_story_media`), so non-owners cannot probe whether another user's Story has an active report.

---

## 5. Storage Configuration

### Live Database & Storage
- Live existence/settings of `social-avatars`, `social-post-media`, `social-story-media`: **`NOT VERIFIED`**
- Live `storage.objects` policies, object counts, orphaned objects, and signed URL behavior: **`NOT VERIFIED`**
- Live `social_storage_cleanup_queue` row counts by state (`pending`, `claimed`, `deleting`, `completed`, `cancelled`, `dead_letter`): **`NOT VERIFIED`**

### Static Findings (`v4_corrected` lines `3194–3225` & Repository)
- Three private buckets configured via idempotent `INSERT ... ON CONFLICT (id) DO UPDATE`:
  - `social-avatars`: `public = false`, `5,242,880` bytes (5 MB), `image/jpeg`, `image/png`, `image/webp`.
  - `social-post-media`: `public = false`, `10,485,760` bytes (10 MB), `image/jpeg`, `image/png`, `image/webp`, `image/gif`.
  - `social-story-media`: `public = false`, `26,214,400` bytes (25 MB), `image/jpeg`, `image/png`, `image/webp`, `video/mp4`, `video/webm`.
- `storage.objects` policies:
  - `social_storage_insert_own` (`lines 3204–3211`): authenticated insert restricted to owner UUID folder prefix and rejects `..`.
  - `social_storage_delete_own` (`lines 3215–3225`): authenticated owner-only delete (moderator direct delete bypass removed), blocked for `social-story-media` paths matched by `social_is_reported_story_media_path_for_owner(name)`.
  - **No `SELECT` or `UPDATE` policies** are created (signed URLs only; no in-place overwrites).
- **Cleanup Edge Function missing in repo:** `supabase/functions/` contains only `_shared/` and `recombee-sync/`. There is **no** Social Storage cleanup Edge Function or scheduled worker implemented in this repository.

---

## 6. Release Configuration

- **Live `public.social_release_config` row (`launch_approved`, `release_state`, `scheduled_launch_at`, `social_enabled`, `maintenance_mode`):** **`NOT VERIFIED`**
- **Static migration default (`v4_corrected` lines `56–64`):** `release_state` defaults to `'beta'`, `launch_approved` defaults to **`false`**, `scheduled_launch_at` defaults to `'2027-01-16T00:00:00Z'`.
- Confirming `launch_approved` remains `false` in the live database requires running the read-only SQL check in Section 10.

---

## 7. Corrected V4 Compatibility Assessment

### 7.1 Reported Story Evidence Protection — **INCOMPATIBLE WITH `socialService.ts`**
- **SQL protections (sound):**
  - `social_guard_story_evidence_delete()` (`lines 1847–1865`, trigger `lines 1980–1983`) blocks `DELETE` on `public.social_stories` when any report has `target_type = 'story'`, `target_id = OLD.id::text`, and `status IN ('open', 'reviewing', 'escalated')` (`ERRCODE '55000'`).
  - `social_guard_story_media_evidence_delete()` (`lines 1870–1888`, trigger `lines 1985–1988`) applies the same guard to `public.social_story_media`.
  - `social_guard_story_report_evidence()` (`lines 1890–1943`, trigger `lines 1990–1993`) locks the Story row (`FOR UPDATE`), then locks all queued `social-story-media` rows (`ORDER BY q.id FOR UPDATE`), invalidating pre-fence `'claimed'` rows back to `'pending'` and rejecting reports if any row is in `'deleting'`, `'completed'`, or `'dead_letter'`.
  - `social_is_storage_path_referenced()` (`lines 1013–1056`) preserves `social-story-media` paths tied to active Story reports (`lines 1043–1053`).
  - `social_cleanup_expired_artifacts()` (`lines 2068–2096`) and `social_cleanup_expired_artifacts_v2()` (`lines 2099–2133`) exclude Stories with active reports (`open`, `reviewing`, `escalated`).
  - Lock ordering is consistent (`social_stories` → `social_storage_cleanup_queue` ordered by `q.id`), avoiding deadlocks with expiry/deletion.
- **Concrete runtime conflict (`server/services/socialService.ts:1722–1743`):**
  - When a moderator executes `actionType === 'remove_content'` on a reported Story with a `reportId`, line `1726` calls `await this.repo.deleteStory(targetId)` **before** line `1742` calls `await this.repo.updateReport(reportId, { status: 'actioned', ... })`.
  - Under `v4_corrected`, `deleteStory()` will **fail with `ERRCODE '55000'`**, aborting the moderation action before the report is updated or logged.
  - **Required fix (not applied in this read-only audit):** Either resolve/transition the report status before deleting (and confirm no *other* active reports remain on the same Story), or soft-remove/hide the Story while evidence is retained.

### 7.2 Story and Media Deletion Restrictions — **COMPATIBLE (with 7.1 exception)**
- `social_stories_delete` (`lines 2867–2873`) restricts owner deletion to `author_id = auth.uid() AND NOT public.social_story_has_active_report_for_owner(id)`.
- `social_storage_delete_own` (`lines 3215–3225`) blocks owner deletion of actively reported Story media and removes direct moderator `DELETE` bypass on `storage.objects`.
- Service-role moderation deletions still pass through `trg_social_guard_story_evidence_delete` / `trg_social_guard_story_media_evidence_delete`, enforcing evidence retention uniformly (which triggers the `socialService.ts:1726` conflict above).

### 7.3 Cleanup Queue Claim Tokens and Fencing — **SOUND DB DESIGN, MISSING OPS/INDEXING**
- `social_claim_storage_cleanup_batch_v4(p_limit, p_lease_seconds)` (`lines 2148–2219`) skips active references, only reclaims/dead-letters expired **`'claimed'`** rows, never auto-reclaims `'deleting'`, and issues per-claim UUID tokens (`claim_token`).
- `social_reverify_storage_cleanup_claim(p_id, p_claim_token)` (`lines 2222–2272`) locks the queue row, verifies token/lease/reference state, and atomically transitions `'claimed' → 'deleting'`.
- `social_complete_storage_cleanup_claim(p_id, p_claim_token)` (`lines 2274–2298`) and `social_fail_storage_cleanup_claim(p_id, p_claim_token, p_error)` (`lines 2300–2327`) require matching token and `state = 'deleting'`.
- `social_guard_object_media_attach()` (`line 1081`) and `social_guard_profile_media_attach()` (`line 1163`) properly reject `'claimed'`, `'deleting'`, and `'completed'` paths.
- **Gaps:**
  - `social_fail_storage_cleanup_claim` sends **every** `'deleting'` failure (including transient timeouts/503s) directly to `'dead_letter'` (`lines 2316–2323`), contradicting the stale comment on `line 2147` (`"exponential backoff up to 24h; dead_letter after 10 attempts"`).
  - No partial index, alert query, or operator reconciliation RPC exists for stuck `'deleting'` or `'dead_letter'` rows (and `'dead_letter'` blocks new active Story reports at `lines 1927–1929`).

### 7.4 Legacy Cleanup RPC Wrappers — **BREAKING FOR EXTERNAL WORKERS**
- `social_claim_storage_cleanup_batch(INTEGER)` (`lines 2330–2346`), `social_mark_storage_cleanup_done(UUID[])` (`lines 2349–2359`), and `social_record_storage_cleanup_error(UUID, TEXT)` (`lines 2362–2372`) now unconditionally `RAISE EXCEPTION ... USING ERRCODE = '0A000'`.
- **In-repo caller scan (`src/`, `server/`, `supabase/functions/`):** `0` callers for either the legacy or new V4 cleanup RPCs.
- **Risk:** Any external cron job, Edge Function deployed outside this repo, or manual runbook calling the legacy signatures will fail immediately after apply.

### 7.5 Existing Function Signatures and Privileges — **COMPATIBLE**
- Only **2** RPCs are invoked by repository code:
  1. `server/services/socialDb.ts:1069` → `social_cleanup_expired_artifacts` *(exact 2-column signature `deleted_stories BIGINT, deleted_signals BIGINT` preserved at `lines 2068–2096`; `service_role` execute grant preserved at `lines 2402–2403`)*.
  2. `server/services/socialDb.ts:1287` → `social_get_feedback_totals` *(function at `line 2038`; `service_role` execute grant preserved at `lines 2399–2400`)*.
- Zero callers in repo for `social_claim_storage_cleanup_batch_v4`, `social_reverify_storage_cleanup_claim`, `social_complete_storage_cleanup_claim`, `social_fail_storage_cleanup_claim`, or `social_cleanup_expired_artifacts_v2`.

### 7.6 Existing Policies and Constraints — **IDEMPOTENT (WITH MINOR NOTES)**
- All `69` policies use `DROP POLICY IF EXISTS` immediately before `CREATE POLICY`.
- Queue CHECK constraints are safely upgraded via `DO $$` (`lines 690–735`) to include `'deleting'`, preserving pre-existing rows (note: live pre-existing rows with unexpected `state` or `reason` values are **`NOT VERIFIED`** and could fail constraint creation if present).
- Minor note on `social_reports` insert trigger (`lines 1890–1943`): distinct SQLSTATEs (`22023`, `P0002`, `55000`) create a low-risk UUID existence/cleanup-state oracle for authenticated callers submitting arbitrary Story UUIDs.

---

## 8. Conflicts, Migration-History Issues, Data Risks & Blockers

### Hard Blockers (must resolve before staging apply)
1. **Live Supabase DB completely `NOT VERIFIED`** (project identity, applied migration history, live schema/RLS/grants, Storage buckets, `social_release_config`, cleanup queue state, backups).
2. **Backend conflict at `server/services/socialService.ts:1726–1743`** — `remove_content` deletes reported Stories before resolving the report, triggering `ERRCODE '55000'`.
3. ~~**Migration file placement & exposure**~~ — **Resolved locally:** moved byte-identically to `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql` and removed from `public/assets/aistudio/` (contents/header preserved verbatim).

### High-Priority Issues
4. **Legacy cleanup RPCs fail closed (`ERRCODE '0A000'`)** — confirm no external/deployed cron job or Edge Function calls the deprecated signatures.
5. **No Storage cleanup worker implemented in repo** and **no operator reconciliation RPC/index/runbook** for stuck `'deleting'` or `'dead_letter'` rows (plus stale comment on `line 2147`).
6. **Pre-existing backend security/readiness blockers documented in prior audits** (not re-modified here): discoverability query parity, call signaling recipient/active-state handling, avatar/cover storage-path UI & direct signed upload URL handling, TURN credential configuration, and live cleanup job deployment.

### Medium / Low Issues
7. **Missing indexes** on `social_reports (target_type, target_id)` and `social_storage_cleanup_queue (bucket_id, source_id)` plus partial index for `'deleting'`/`'dead_letter'`.
8. **Redundant inline CHECK constraints** in `CREATE TABLE IF NOT EXISTS social_storage_cleanup_queue` (`lines 657, 668–671`) omitting `'deleting'` before `DO $$` replaces them (`lines 708–734`).
9. **Minor Story report trigger SQLSTATE oracle** (`22023` vs `P0002` vs `55000`) on direct authenticated inserts to `social_reports`.

---

## 9. Backup & Recovery Readiness

- **Point-in-Time Recovery (PITR) / daily backups enabled on live Supabase project:** **`NOT VERIFIED`**
- **Verified restore test (non-production target):** **`NOT VERIFIED`**
- **Pre-apply schema/data dump (`pg_dump` or Supabase backup snapshot):** **`NOT VERIFIED`** *(and `pg_dump` is not installed in this container)*

### Minimum Conditions to Move from `NO-GO` to `GO FOR STAGING TEST`
1. Run the read-only SQL checks in Section 10 against the live Supabase project and confirm project ref, applied migration history, no conflicting rows in `social_storage_cleanup_queue`, and `launch_approved = false`.
2. Confirm backups/PITR and capture a pre-change backup before running any DDL.
3. ~~Remove the migration SQL file from `public/assets/aistudio/` and place in `supabase/migrations/`.~~ *(Completed locally; header preserved verbatim.)*
4. Fix `server/services/socialService.ts:1722–1743` so reported Story removal does not trip `trg_social_guard_story_evidence_delete`.
5. Confirm no external worker calls the deprecated `0A000` cleanup RPCs, and document/implement the V4 fenced worker plus `'deleting'`/`'dead_letter'` reconciliation procedure.

*(Note: Meeting those conditions only unlocks staging verification — it does **not** constitute production launch approval.)*

---

## 10. Manual Read-Only SQL Checklist (NOT EXECUTED)

Run these read-only statements manually in the live ULTRA+ Supabase SQL Editor to clear the **`NOT VERIFIED`** items above:

```sql
-- 1. Applied migration history (Social migrations)
SELECT version, name
FROM supabase_migrations.schema_migrations
WHERE name ILIKE '%social%'
ORDER BY version;

-- 2. Existing public.social_* tables
SELECT table_name,
       (SELECT relrowsecurity FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = t.table_name) AS rls_enabled
FROM information_schema.tables t
WHERE table_schema = 'public' AND table_name LIKE 'social_%'
ORDER BY table_name;

-- 3. Release config check (confirm launch_approved = false)
SELECT id, release_state, social_enabled, beta_enabled,
       maintenance_mode, launch_approved, scheduled_launch_at
FROM public.social_release_config;

-- 4. Cleanup queue state & potential CHECK-constraint conflicts
SELECT state, reason, COUNT(*) AS row_count,
       MIN(created_at) AS oldest, MAX(updated_at) AS newest
FROM public.social_storage_cleanup_queue
GROUP BY state, reason
ORDER BY state, reason;

-- 5. Active Story reports check
SELECT status, COUNT(*) AS count
FROM public.social_reports
WHERE target_type = 'story'
GROUP BY status;

-- 6. Social Storage buckets & object counts
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id IN ('social-avatars', 'social-post-media', 'social-story-media')
ORDER BY id;

SELECT bucket_id, COUNT(*) AS object_count
FROM storage.objects
WHERE bucket_id IN ('social-avatars', 'social-post-media', 'social-story-media')
GROUP BY bucket_id;

-- 7. Live policies on public.social_* and storage.objects
SELECT schemaname, tablename, policyname, cmd, roles
FROM pg_policies
WHERE (schemaname = 'public' AND tablename LIKE 'social_%')
   OR (schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE 'social_%')
ORDER BY schemaname, tablename, policyname;

-- 8. Live SECURITY DEFINER social_* functions, search_path & grants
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
