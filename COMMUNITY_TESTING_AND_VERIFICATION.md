# ULTRA+ Community — Testing & Verification Report (Stage 3)

## Automated Offline Tests Executed
| Suite | File | Scope | Result |
| --- | --- | --- | --- |
| Core Social Domain | `scripts/test_ultra_social.ts` | Auth guards, launch timer, 24h Story expiry, blocks, messaging, calls, moderation, feedback | Verified via CLI (see final summary for exact count). |
| V4 Storage Cleanup | `scripts/test_social_storage_cleanup.ts` | V4 fenced claim/reverify/complete/fail lifecycle, zero legacy RPCs, secret handling | Verified via CLI (see final summary for exact count). |
| Stage 3 Extraction & Config | `scripts/test_community_stage3.ts` | `communityBrand` defaults/overrides, standalone Supabase-only auth middleware, CORS allowlist/wildcard rejection, pagination dedup, static check for zero streaming/Firebase/hardcoded-secret coupling inside `community/` | Verified via CLI (see final summary for exact count). |

## Static Checks & Build Verification
- `tsc --noEmit` (`lint_applet`) — verifies main app & shared Social types.
- `vite build && esbuild server.ts ...` (`compile_applet`) — verifies production bundle compilation.
- Standalone `community/server/*.ts` TypeScript check via `npx tsc --noEmit`.

## Explicit `NOT VERIFIED` Items (Requires Live Environment)
- Live Supabase database connection, applied migration history, and table/RLS/grant state.
- Live Storage bucket privacy policies (`social-avatars`, `social-post-media`, `social-story-media`).
- Live `social-storage-cleanup` Edge Function deployment, secrets, cron schedule, and reconciliation run.
- Live Story deletion/evidence-retention trigger execution.
- Live end-to-end browser auth flow with real Supabase Auth tokens.
- Cross-network WebRTC calling (TURN relay not configured/verified).
- Real backup/PITR recovery testing.
- Browser rendering of standalone `community/` Vite dev/build server against a live backend.
