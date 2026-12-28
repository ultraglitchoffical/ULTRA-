# ULTRA+ Community — Media & Storage Audit (Stage 3)

## Locked Bucket Architecture (Private Only)
All three buckets remain **private** inside the existing ULTRA+ Supabase project (never made public):
1. `social-avatars` — JPEG / PNG / WebP (`signedUrl` TTL: `3600s`).
2. `social-post-media` — JPEG / PNG / WebP / GIF (`signedUrl` TTL: `3600s`).
3. `social-story-media` — JPEG / PNG / WebP / MP4 / WebM (`signedUrl` TTL: `900s`).

## Upload Flow & Magic-Byte Validation
- **Current path:** Client reads file → base64 JSON → `POST /api/social/media/upload` → `SocialService.uploadMediaBase64()` (`server/services/socialService.ts:470-516`).
- **Security:** Server checks leading magic bytes via `detectSafeMediaMime()` (`src/utils/socialValidation.ts:112-149`), enforces per-bucket MIME allowlists, strips unsafe filename characters, and namespaces storage paths under `${actor.uid}/`.
- **Payload bottleneck (P0/P1):** Both `server.ts:22` and `community/server/server.ts:23` configure `express.json({ limit: '5mb' })`. Because base64 adds ~33% overhead, raw uploads above **~3.75 MB** are rejected by Express before reaching bucket limits (5 MB / 10 MB / 25 MB).
- **Recommended upgrade:** Signed direct upload URLs (`createSignedUploadUrl`) + server-side finalization check. Not yet implemented (`0` matches in `src/` or `server/`).

## Storage Cleanup Worker Status (**NOT OPERATIONAL**)
- **Implemented files:**
  - `supabase/functions/_shared/socialStorageCleanup.ts` (uses all 6 V4 fenced RPCs; zero legacy unfenced RPCs).
  - `supabase/functions/social-storage-cleanup/index.ts` (`health`, `run`, `inspect`, `reconcile`).
  - `scripts/social_storage_cleanup_worker.ts` (Node CLI runner).
- **Critical blocker:** The `social-storage-cleanup` Edge Function shared-helper deployment currently has an **unresolved missing-module error**, and live deployment, production secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SOCIAL_CLEANUP_JOB_SECRET`), and scheduling are **`NOT VERIFIED`**.
- **Legacy admin button:** `SocialAdminAndModPanel.tsx:245` → `socialDb.ts:1069` still invokes legacy `social_cleanup_expired_artifacts()` instead of the V4 fenced lifecycle.
- **Do NOT claim Storage cleanup is operational** until deployment, secrets, scheduling, and staging verification pass.
