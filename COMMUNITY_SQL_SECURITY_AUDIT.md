# ULTRA+ Community — SQL Security & Deployment-Readiness Audit (V4)

> **Audit Scope:** Full review of:
> - `supabase/migrations/2026_ultra_social_platform.sql` (original — `48,222` bytes — **untouched**)
> - `supabase/migrations/2026_ultra_social_platform_hardened.sql` (V1 — `83,948` bytes — **untouched**)
> - `supabase/migrations/2026_ultra_social_platform_hardened_v2.sql` (V2 — `95,678` bytes — **untouched**)
> - `supabase/migrations/2026_ultra_social_platform_hardened_v3.sql` (V3 — `97,713` bytes — **untouched**)
> - `supabase/migrations/2026_ultra_social_platform_hardened_v4.sql` (earlier V4 revision — `121,820` bytes — **untouched**)
> - `supabase/migrations/2026_ultra_social_platform_hardened_v4_corrected.sql` (**corrected V4 target migration** — `129,881` bytes, `3,228` lines; moved verbatim from `public/assets/aistudio/`)
> - Application-layer callers in `server/services/socialDb.ts`, `server/services/socialService.ts`, `server/routes/socialApi.ts`, and `src/components/social/SocialCallsView.tsx`.
>
> **Mode:** Strictly read-only development & documentation. Zero SQL executed, zero live Supabase connections, zero production changes, zero deployments, zero commits/pushes, zero secrets exposed. **Production launch readiness is NOT declared.**

---

## 1. Locked Architecture & Regression Confirmation

V4 preserves every locked constraint and prior hardening guarantee:
- Existing ULTRA+ Supabase project & `auth.users` accounts (no second project or separate accounts).
- Existing dedicated `public.social_*` tables (strictly additive — zero `DROP TABLE`, zero `TRUNCATE`, zero `DELETE FROM storage.objects`, zero data deleted).
- Existing three private Social Storage buckets (`social-avatars`, `social-post-media`, `social-story-media`).
- Zero changes to ULTRA+ streaming, personalization, Recombee, Watch Party, viewing profiles, or `content_comments`.
- Zero fake seed data; `launch_approved = false` and `scheduled_launch_at = '2027-01-16T00:00:00Z'` preserved (lines `63–64`).
- Exact legacy RPC signatures preserved:
  - `social_cleanup_expired_artifacts()` (`server/services/socialDb.ts:1069`)
  - `social_get_feedback_totals()` (`server/services/socialDb.ts:1287`)
  - `social_claim_storage_cleanup_batch(INTEGER)` (delegates internally to V4 fenced claim at line `2120`)
  - `social_mark_storage_cleanup_done(UUID[])` (line `2137`)
  - `social_record_storage_cleanup_error(UUID, TEXT)` (line `2160`)
- Static integrity verified on V4:
  - **69 / 69** `CREATE POLICY` statements paired with `DROP POLICY IF EXISTS`.
  - **37 / 37** `CREATE OR REPLACE FUNCTION` statements paired with `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon, authenticated` (zero unmatched functions).
  - **37 / 37** functions set `SET search_path = pg_catalog, public`.
  - **0** dangerous SQL matches (`DROP TABLE`, `TRUNCATE `, `DELETE FROM storage.objects`, `ALTER TABLE public.(profiles|content_comments|my_list|watch_history)`).

---

## 2. New V4 Corrections (`V4-01` – `V4-04`)

| V4 ID | Severity | Finding | V4 SQL Status | Exact V4 Resolution | Remaining Backend / Worker Work |
|-------|----------|---------|---------------|---------------------|----------------------------------|
| **V4-01** | **HIGH** | **Pending message request spam & membership reopening** (`social_messages_member_insert`, `social_conv_members_update_own`) | **RESOLVED (SQL)** *(UX polish recommended in app)* | 1. `social_messages_member_insert` (line `2810`) rejects `other.membership_status IN ('declined', 'left')`, rejects blocked pairs, and permits messaging when `other.membership_status = 'request'` **only** if zero prior messages exist in that conversation (preserving initial message #1).<br>2. New row-locked `BEFORE INSERT` trigger `social_guard_message_insert()` (lines `1432–1500`) locks `social_conversations` `FOR UPDATE` before checking active sender profile/membership, `declined`/`left`, bidirectional blocks, and existing message count (counting **all** rows, including `'removed'`, so moderation removal cannot be abused to send again). Prevents concurrent spam bursts across **both** direct RLS and `service_role`!<br>3. New `BEFORE UPDATE` trigger `social_guard_conv_member_update()` (lines `1388–1423`) locks immutable fields (`conversation_id`, `user_id`, `joined_at`) and prevents non-`service_role` callers from self-reopening `'declined'` or `'left'` memberships. | Update `server/services/socialService.ts:1463–1478` (`sendMessage`) to return a clear HTTP `403`/`409` domain error (e.g. `MESSAGE_REQUEST_PENDING` / `CONVERSATION_CLOSED`) before hitting the DB trigger, and verify `socialService.ts:1456` / UI disables the composer while recipient status is `'request'`. |
| **V4-02** | **HIGH** | **Inconsistent unrestricted moderator Story access** (`social_can_view_story`, `social_stories*`, `social_story_media*`, `storage.objects`) | **RESOLVED (SQL)** *(audited backend viewer endpoint still needed)* | 1. Removed the blanket moderator bypass from `social_can_view_story()` (line `1741`) — moderators can no longer bypass expiry/moderation/privacy rules via direct PostgREST queries, **and** can no longer `INSERT` views, reactions, or replies on expired, hidden, removed, or private stories.<br>2. Added gated `SECURITY DEFINER` helper `social_has_active_story_report(UUID)` (line `1791`, returns `FALSE` for non-moderators so ordinary users cannot probe report existence).<br>3. Applied `social_has_active_story_report()` consistently across **all four** evidence read policies: `social_stories_read` (line `2645`), `social_story_media_read` (line `2667`), `social_story_reactions_read` (line `2712`), and `social_story_replies_read` (line `2744`).<br>4. Removed direct moderator `DELETE` bypass from `social_stories_delete` (line `2662`) and `social_storage_delete_own` (line `3007`) so removals must flow through audited `service_role` endpoints without destroying evidence. | Build/maintain audited `service_role` moderation evidence endpoints (logging reads to `social_admin_audit_logs`) for closed/historical reports or broader investigations, and ensure `socialDb.ts:1046` (`getStoryReplies`) / story endpoints enforce identical expiry & report-scoping rules. |
| **V4-03** | **MEDIUM-HIGH** | **Call history vs. active call access after blocking** (`social_calls_participant_read`, `social_call_participants_read`, `social_blocks`) | **RESOLVED (SQL)** *(backend alignment needed)* | 1. Separated historical call records (`status IN ('ended', 'declined', 'missed', 'busy', 'failed')` — preserved and readable by participants even after a block) from active sessions (`status IN ('ringing', 'connecting', 'connected')` — requires `NOT social_is_blocked(caller_id, callee_id)`) in both `social_calls_participant_read` (line `2859`) and `social_call_participants_read` (line `2872`).<br>2. Added `AFTER INSERT` trigger `social_end_active_calls_on_block()` on `public.social_blocks` (lines `1506–1531`) to non-destructively terminate any active call between the blocked pair (`status = 'ended'`, `ended_at = NOW()`, `end_reason = 'blocked'`, computing `duration_seconds` from `connected_at`).<br>3. Preserves V3 `social_call_signals_read` (line `2891`) and `social_call_signals_insert` (line `2910`). | Update `server/services/socialService.ts`: (a) `listCalls()` (`1540`) should preserve historical rows while hiding active blocked calls (handled automatically once trigger runs); (b) `listCallSignals()` (`1591`) / `socialDb.ts:1219` must filter `.eq('recipient_id', actor.uid)` and require active call state; (c) `sendCallSignal()` (`1577`) must validate active call state & active sender profile status; (d) `updateCallState()` (`1546`) should permit cleanup `'end'` without blocking if needed. |
| **V4-04** | **HIGH** | **Storage cleanup post-commit race safety** (`social_storage_cleanup_queue`, `social_claim_storage_cleanup_batch*`) | **SQL PROTOCOL COMPLETE — WORKER NOT YET DEPLOYED** | Explicitly notes that `FOR UPDATE SKIP LOCKED` alone does **not** protect external HTTP `storage.remove()` calls after commit. Implements full DB-side fencing protocol:<br>- State machine (`'pending'`, `'claimed'`, `'completed'`, `'cancelled'`, `'dead_letter'`), 15m quarantine `eligible_at`, lease (`claim_expires_at`), and fencing token (`claim_token`) + `updated_at` trigger (lines `647–744`, `1557`).<br>- `social_is_storage_path_referenced()` helper (line `1013`).<br>- Row-locked `BEFORE INSERT/UPDATE` attach guards (`social_guard_object_media_attach()` lines `1046–1095`, `social_guard_profile_media_attach()` lines `1101–1172`, named `trg_social_z_guard_profile_media_attach` so prefix/moderation checks run first) rejecting re-attachment of `'claimed'`/`'completed'` paths (`ERRCODE '55000'`) and cancelling `'pending'` rows atomically.<br>- Enqueue triggers re-arm `'cancelled'`/`'dead_letter'` rows safely on conflict (lines `1177–1386`) instead of silently dropping them with `DO NOTHING`.<br>- New `service_role`-only fenced RPCs: `social_claim_storage_cleanup_batch_v4` (line `1949`), `social_reverify_storage_cleanup_claim` (line `2019`), `social_complete_storage_cleanup_claim` (line `2063`), `social_fail_storage_cleanup_claim` (line `2089`).<br>- Legacy wrappers preserved cleanly (lines `2120–2176`). | **LAUNCH BLOCKER:** Deploy scheduled cleanup worker / Edge Function implementing the exact V4 fenced protocol below, enforce unique immutable `<uid>/<uuid>.<ext>` upload keys across all upload flows, migrate avatars/covers to `avatar_storage_path`/`cover_storage_path`, and alert on `'dead_letter'` rows. |

---

## 3. Required Storage Cleanup Worker Lifecycle (Honest Concurrency Model)

**Why `FOR UPDATE SKIP LOCKED` alone is insufficient:** `FOR UPDATE SKIP LOCKED` only serializes concurrent SQL claim queries *inside* the claiming transaction. The moment that transaction commits (before the worker makes the external HTTP `storage.remove()` request), the row lock is released — without a state machine, attach guards, lease/fencing token, and pre-delete re-verification, another transaction could re-attach the path and the worker would delete a live file.

**Required worker steps (`service_role` only):**
1. **Unique immutable keys:** Upload every new object to `<user_id>/<uuid>.<ext>` (never overwrite or recycle deleted paths).
2. **Claim with lease + fencing token:** Call `social_claim_storage_cleanup_batch_v4(p_limit, p_lease_seconds)` (default `100`, `600s` lease). Only picks rows where `attempts < 10` and either `(state = 'pending' AND eligible_at <= NOW())` or `(state = 'claimed' AND claim_expires_at <= NOW())` (automatic crash recovery).
3. **Re-verify immediately before external delete:** Call `social_reverify_storage_cleanup_claim(id, claim_token)` immediately before calling Storage API. If it returns `FALSE` (lease expired, token superseded by another worker, or path somehow re-referenced), **abort `storage.remove()`** for that row.
4. **Idempotent external removal:** Call `supabase.storage.from(bucket_id).remove([storage_path])`. Treat `404 / Object not found` as **success** (handles crashes occurring between external removal and DB completion!).
5. **Fenced completion or retry/backoff:**
   - Success → `social_complete_storage_cleanup_claim(id, claim_token)` (stale workers with old tokens are ignored).
   - Error → `social_fail_storage_cleanup_claim(id, claim_token, error.message)` (returns row to `'pending'` with exponential backoff up to 24h, or `'dead_letter'` at `attempts >= 10`).

*Note on residual window:* Because PostgreSQL and Supabase Storage HTTP API do not share a two-phase commit, a tiny window still exists between Step 3 (`reverify`) and Step 4 (`storage.remove()`). In V4, that window is closed against normal application/user writes by the **row-locked `BEFORE INSERT/UPDATE` attach guards** (which reject attaching any `'claimed'`/`'completed'` path) plus **unique immutable `<uid>/<uuid>.<ext>` keys** and the **15-minute `eligible_at` quarantine window**.

---

## 4. Consistent Story Access Matrix (V4)

| Actor / Condition | Active & Unexpired Story | Expired (`expires_at <= NOW()`) | Hidden / Removed (`moderation_status <> 'active'`) |
|-------------------|--------------------------|---------------------------------|--------------------------------------------------|
| **Author** | View content/media/views/reactions/replies (unblocked) | Hidden | Hidden |
| **Permitted viewer / follower** | View content/media; insert own view/reaction/reply; view own view/reaction/reply (unblocked) | Hidden | Hidden |
| **Blocked user (either direction)** | Hidden (content, media, views, reactions, replies) | Hidden | Hidden |
| **Moderator via direct RLS (story has `open`/`reviewing`/`escalated` `story` report)** | Read `stories`, `story_media`, `story_reactions`, `story_replies` *(cannot `INSERT` view/reaction/reply or `DELETE` directly)* | Read `stories`, `story_media`, `story_reactions`, `story_replies` *(evidence)* | Read `stories`, `story_media`, `story_reactions`, `story_replies` *(evidence)* |
| **Moderator via direct RLS (no active `story` report)** | Normal public/follower visibility only (no bypass) | Hidden | Hidden |
| **Story viewer list (`social_story_views_read`)** | Author & viewer only (no direct moderator access) | Hidden | Hidden |
| **Moderator via audited `service_role` backend endpoint** | Allowed & logged to `social_admin_audit_logs` | Allowed & logged to `social_admin_audit_logs` | Allowed & logged to `social_admin_audit_logs` |

*Zero RLS recursion verified:* `social_has_active_story_report()` reads `public.social_reports`, whose policy `social_reports_read` (line `2944`) checks only `reporter_id = auth.uid() OR public.social_is_moderator(auth.uid())`.

---

## 5. Call Access Matrix After Blocking (V4)

| Call Record / Action | Historical (`ended`/`declined`/`missed`/`busy`/`failed`) | Active (`ringing`/`connecting`/`connected`) — Unblocked | Active — Blocked (either direction) |
|----------------------|----------------------------------------------------------|---------------------------------------------------------|-------------------------------------|
| **`social_call_sessions` direct `SELECT`** | **Visible** to caller & callee | **Visible** to caller & callee | **Hidden** *(auto-transitioned to `'ended'`, `end_reason='blocked'` by trigger on `social_blocks`!)* |
| **`social_call_participants` direct `SELECT`** | **Visible** to caller & callee | **Visible** to caller & callee | **Hidden** |
| **`social_call_signals` direct `SELECT` / `INSERT`** | **Hidden / Rejected** | **Allowed** (recipient-only `SELECT`, active profiles) | **Hidden / Rejected** |

---

## 6. Consolidated Status: Original (`S-01`–`S-24`), V2 (`V2-01`–`V2-05`), V3 (`V3-01`–`V3-04`)

### 6.1 Original Findings (`S-01` – `S-24`)
- **21 `RESOLVED (SQL)`:** `S-01`, `S-02`, `S-03`, `S-05`, `S-06`, `S-07`, `S-08`, `S-10`, `S-11`, `S-12`, `S-13`, `S-14`, `S-15`, `S-17`, `S-18`, `S-19`, `S-20`, `S-21`, `S-22`, `S-23`, `S-24`.
- **3 `PARTIALLY RESOLVED (APP / WORKER WORK REMAINING)`:**
  - **`S-04`** (Discoverability): SQL enforced (`social_profiles_read`, line `2380`); backend `socialDb.ts:584`, `socialService.ts:1352`, `socialService.ts:402` still omit `discoverable`/`who_can_find` filters under `service_role`.
  - **`S-09`** (Storage object cleanup): V4 fenced SQL protocol complete; scheduled worker calling `storage.remove()` is **not** deployed yet.
  - **`S-16`** (Call signaling): V3/V4 SQL hardened (`social_call_signals_read` line `2891`, `social_call_signals_insert` line `2910`, `trg_social_end_active_calls_on_block` line `1531`); backend `listCallSignals()` (`socialService.ts:1591`, `socialDb.ts:1219`) still omits `.eq('recipient_id', actor.uid)` and active-call-state checks, and `sendCallSignal()` (`socialService.ts:1577`) still omits active-call-state & active-sender checks (`requireCallParticipant()` at `1527–1538` already checks blocks & participation).

### 6.2 V2 & V3 Findings
- **`V2-01`** (Discoverability): **PARTIALLY RESOLVED** (SQL done; backend gaps remain).
- **`V2-02`** (Call signal recipient privacy): **PARTIALLY RESOLVED** (SQL done; backend gaps remain).
- **`V2-03`** (Avatar/cover cleanup): **PARTIALLY RESOLVED** (SQL done + V4 fenced protocol; upload UI & worker remain).
- **`V2-04`** (Follow `42501` column-grant fix via `social_can_direct_follow()` line `1649` / `social_can_request_follow()` line `1669`): **RESOLVED (SQL)**.
- **`V2-05`** (Story views/reactions/replies expiry & blocks): **RESOLVED (SQL)** (upgraded by V3 & V4).
- **`V3-01`** (Call signal bidirectional blocks): **RESOLVED (SQL)** (`social_call_signals_read`, line `2891`).
- **`V3-02`** (Critical V2 `author_id` shadowing bug in `social_story_replies_read`): **RESOLVED (SQL)** (line `2744`).
- **`V3-03`** (Report-scoped moderator reads on replies/reactions): **RESOLVED (SQL)** (expanded in V4 to `stories`, `story_media`, `stories_delete`, and `storage.objects`).
- **`V3-04`** (V2 header typo): **RESOLVED (SQL)**.

---

## 7. Exact Verified V4 SQL Line Reference Map

Directly verified against `supabase/migrations/2026_ultra_social_platform_hardened_v4.sql`:
- `launch_approved` / `scheduled_launch_at`: lines `63–64`
- `avatar_storage_path` / `cover_storage_path`: lines `164–165`, `201–202`
- `social_call_signals_call_recipient_created_idx`: line `555`
- `social_storage_cleanup_queue` table, constraints & indexes: lines `647–744` (`state_check` `711–717`, `claim_check` `668`, `723–729`, `pending_idx` `738`, `expired_lease_idx` `742`)
- `social_extract_avatar_storage_path()`: line `753`
- `social_is_storage_path_referenced()`: line `1013`
- `social_guard_object_media_attach()` + triggers (`post_media`, `story_media`): lines `1046–1095`
- `social_guard_profile_media_attach()` + `trg_social_z_guard_profile_media_attach`: lines `1101–1172`
- `social_enqueue_story_media_cleanup()`, `social_enqueue_post_media_cleanup()`, `social_enqueue_profile_media_cleanup()`: lines `1177`, `1227`, `1274`
- `social_guard_conv_member_update()` + trigger: lines `1388`, `1423`
- `social_guard_message_insert()` + trigger: lines `1432`, `1500`
- `social_end_active_calls_on_block()` + trigger: lines `1506`, `1531`
- `trg_social_storage_cleanup_queue_touch`: line `1557`
- `social_can_direct_follow()` & `social_can_request_follow()`: lines `1649`, `1669`
- `social_can_view_story()` (moderator bypass removed): line `1741`
- `social_has_active_story_report()`: line `1791`
- `social_cleanup_expired_artifacts_v2()`: line `1909`
- V4 fenced cleanup RPCs: `social_claim_storage_cleanup_batch_v4` (`1949`), `social_reverify_storage_cleanup_claim` (`2019`), `social_complete_storage_cleanup_claim` (`2063`), `social_fail_storage_cleanup_claim` (`2089`)
- Legacy cleanup wrappers: `social_claim_storage_cleanup_batch` (`2120`), `social_mark_storage_cleanup_done` (`2137`), `social_record_storage_cleanup_error` (`2160`)
- Section 11B privilege lockdown (**37** `REVOKE ALL` statements): line `2179+` (`social_is_storage_path_referenced` `2200`, `social_has_active_story_report` `2258`)
- `social_profiles_read` (`2380`), `social_follows_insert_own` (`2434`), `social_follow_requests_insert` (`2456`)
- Story policies: `social_stories_read` (`2645`), `social_stories_delete` (`2662`), `social_story_media_read` (`2667`), `social_story_views_read` (`2686`), `social_story_reactions_read` (`2712`), `social_story_replies_read` (`2744`)
- Messaging policies: `social_conv_members_update_own` (`2795`), `social_messages_member_insert` (`2810`)
- Call policies: `social_calls_participant_read` (`2859`), `social_call_participants_read` (`2872`), `social_call_signals_read` (`2891`), `social_call_signals_insert` (`2910`)
- `social_reports_read`: line `2944`
- Section 13 Storage buckets & `social_storage_delete_own`: lines `2981`, `3007`

---

## 8. Remaining Backend / Frontend / Operational Launch Blockers

These are **mandatory before production launch** (SQL alone does not deploy or fix them):
1. **Scheduled Storage cleanup worker (`HIGH`):** Implement cron / Edge Function following the 5-step V4 fenced protocol in Section 3 (with `dead_letter` alerting and `404`-as-success handling).
2. **Immutable upload keys & avatar/cover storage-path flow (`HIGH`):** Ensure all uploads use fresh `<uid>/<uuid>.<ext>` keys; persist `avatar_storage_path` / `cover_storage_path` (never expiring signed URLs); re-sign URLs on read.
3. **Discoverability enforcement in `service_role` backend (`HIGH`):** Fix `socialDb.ts:584`, `socialService.ts:1352` (remove `!q &&` bypass), and `socialService.ts:402`.
4. **Call signal recipient, state & active-sender enforcement in `service_role` backend (`HIGH`):** Fix `socialDb.ts:1219–1225` (`.eq('recipient_id', actor.uid)`), `socialService.ts:1577–1595` (active call state + active sender profile status), and `updateCallState()` cleanup handling on blocked calls.
5. **Friendly API error mapping for pending message requests & audited moderation evidence endpoints (`MEDIUM-HIGH`):** Map trigger errors cleanly in `sendMessage()` (`socialService.ts:1463`), and route closed-case/historical moderator story inspections through audited `service_role` endpoints logging to `social_admin_audit_logs`.
6. **Direct signed upload URL flow (`HIGH`):** Resolve `server.ts:22` `express.json({ limit: '5mb' })` base64 upload cap.
7. **TURN relay credential minting (`HIGH`):** Add `GET /api/social/calls/ice-servers` issuing ephemeral TURN credentials and wire into `SocialCallsView.tsx:69`.
8. **Live Supabase read-only inspection + automated RLS/concurrency/HTTP/Storage/TURN/E2E test suites.**

---

## 9. Pre- & Post-Deployment Verification Checklists

### Pre-Deployment (Read-Only, Before Applying V4)
- [ ] Confirm PITR / full backup exists for the shared ULTRA+ Supabase project.
- [ ] Inspect existing `public.social_*` tables, row counts, `social_release_config` (`launch_approved = false`), and `social_beta_testers` admin/mod rows.
- [ ] Inspect existing `social_storage_cleanup_queue` rows (if any) to verify `processed_at` backfill behavior and check for any orphaned `storage.objects`.
- [ ] Inspect `social_messages` in existing `'request'` conversations for pre-existing multi-message threads (trigger blocks *future* inserts only; zero existing messages are deleted).
- [ ] Inspect active `social_call_sessions` involving currently blocked pairs.

### Post-Deployment (After Approved Maintenance Apply)
1. Verify all `37` `social_*` functions match Section 11B privileges (`anon_can_exec = false`, `auth_can_exec = false` on all internal/trigger/backend RPCs; `service_can_exec = true` on backend RPCs).
2. Test with real non-admin JWTs and concurrent transactions:
   - Pending `'request'` conversation: Message #1 succeeds; Message #2 (and concurrent duplicate Message #1 race) fails with `42501`; after recipient accepts, normal messaging succeeds; after `'declined'` or `'left'`, sending fails and recipient cannot self-reopen via direct `UPDATE`.
   - Moderator without active `story` report: **cannot** read expired/hidden/removed/private `social_stories` or `social_story_media`, **cannot** insert views/reactions/replies on inactive stories, and **cannot** delete `social_stories` or `storage.objects` directly.
   - Moderator **with** `open`/`reviewing`/`escalated` `story` report: **can** read `social_stories`, `social_story_media`, `social_story_reactions`, and `social_story_replies` for that reported story only.
   - Call blocking: historical (`ended`/`declined`/`missed`/`busy`/`failed`) call rows stay readable by both participants after blocking; active calls immediately transition to `ended` (`end_reason='blocked'`), disappear from active access, and reject signaling.
   - Storage cleanup fencing: attempting to attach a `'claimed'` or `'completed'` path fails (`55000`); attaching a `'pending'` path cancels it safely; stale `claim_token` fails `reverify`/`complete`/`fail`; re-arming a `'cancelled'` path works cleanly on next delete.
3. Confirm all 3 buckets remain `public = false` (`5242880`, `10485760`, `26214400`) and `social_release_config.launch_approved` remains `false`.
