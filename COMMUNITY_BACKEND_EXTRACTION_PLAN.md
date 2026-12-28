# ULTRA+ Community — Backend Extraction Plan & Status (Stage 3)

## Host Coupling Removed in Standalone Backend
The existing ULTRA+ backend router (`server/routes/socialApi.ts`) imports `server/middleware/authTokenVerifier.ts`, which pulls in:
- `firebase-applet-config.json` (line 3)
- Hardcoded fallback Supabase URL (line 26) and publishable key (line 33)
- Hardcoded `DEFAULT_ADMIN_EMAILS` (lines 35–38) and `LAB_ADMIN_EMAILS` (line 50)
- A 4K-specific 401 message (line 351)

## Extracted Standalone Backend Files (Created in Stage 3)
- `community/server/authMiddleware.ts` — Clean **Supabase-only JWT verifier** (`POST`-free `GET /auth/v1/user`). Zero Firebase dependency, zero hardcoded URLs, zero hardcoded fallback keys, zero hardcoded admin emails. Reads `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `COMMUNITY_ADMIN_EMAILS` strictly from `process.env`. Fails closed (`401` on invalid/missing token, `503` when auth config is missing).
- `community/server/cors.ts` — Explicit CORS allowlist (`COMMUNITY_ALLOWED_ORIGINS`, rejects wildcard `*` and unlisted browser origins with `403`) + baseline security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Resource-Policy`).
- `community/server/router.ts` — Reuses existing `SocialService`, `SupabaseSocialRepository`, and `SocialRateLimiter` directly with the standalone Supabase-only auth middleware. **Zero** duplicate business logic and **zero** import of `authTokenVerifier.ts` or Firebase.
- `community/server/server.ts` — Standalone Express entry point (`x-powered-by` disabled, configurable `trust proxy`, `/health` endpoint, `/api/social/*` router, `404` catch-all, graceful `SIGTERM`/`SIGINT` shutdown). Zero streaming, TMDB, Recombee, Watch Party, 4K, or AFK imports.
- `community/.env.example` — Documents client `VITE_*` vs server-only env vars with blank placeholders.

## Preserved Existing ULTRA+ Backend (Untouched)
- `server.ts`, `server/routes/socialApi.ts`, `server/middleware/authTokenVerifier.ts`, `server/services/socialService.ts` (including Story moderator removal at lines `1722-1743`), and `server/services/socialDb.ts`.

## Remaining Backend Hardening Before Production
1. Replace base64 JSON upload (`express.json({ limit: '5mb' })`) with signed direct upload URLs (`createSignedUploadUrl`).
2. Add peer-membership status check (`'request'`/`'declined'`) inside `SocialService.sendMessage()` (`socialService.ts:1463-1478`).
3. Enforce `!p.discoverable` consistently inside `SocialService.discover()` when `q` is non-empty (`socialService.ts:1355`).
4. Replace in-memory `SocialRateLimiter` (`socialRateLimiter.ts`) with Redis/Upstash or Postgres-backed limiter before multi-instance deployment.
5. Align admin Story cleanup button (`socialDb.ts:1069`) with the V4 fenced cleanup worker once deployed.
