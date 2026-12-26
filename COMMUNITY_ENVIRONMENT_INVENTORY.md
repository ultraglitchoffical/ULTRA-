# ULTRA+ Community — Environment, Dependencies & Hard-Coded Registry

> **Security Note:** No real secret values are printed in this document. Only environment variable names, public identifiers, and redacted fallback locations are recorded.

---

## 1. Environment Variables Inventory

### 1.1 Required for Standalone ULTRA+ Community

| Variable | Scope | Current Usage | Action for Standalone Community |
|----------|-------|---------------|---------------------------------|
| `VITE_SUPABASE_URL` | Client | `src/lib/supabase.ts` | Required; remove hard-coded fallback URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Client | `src/lib/supabase.ts` | Required; remove hard-coded fallback key |
| `SUPABASE_URL` | Server | `server/services/socialDb.ts:444`, `server/middleware/authTokenVerifier.ts:24` | Required; remove hard-coded fallback URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server ONLY | `server/services/socialDb.ts:445` | Required; reject `sb_publishable_*` keys (`line 446`) |
| `PORT` | Server | `.env.example:38`, `server.ts:19` (currently hard-coded `3000`) | Read `process.env.PORT \|\| 3000` |
| `NODE_ENV` | Server | `.env.example:39` | `development` / `production` |
| `VITE_SITE_URL` / `VITE_APP_URL` / `APP_URL` | Client/Server | `src/services/authRedirectService.ts:29-31`, `.env.example:32-34` | Set to standalone Community domain |

### 1.2 Optional / Recommended for Standalone Community

| Variable | Scope | Current Usage | Notes |
|----------|-------|---------------|-------|
| `SOCIAL_TURN_URL` | Server ONLY | `server/services/socialService.ts:87`, `.env.example:65` | Optional WebRTC TURN relay URL (STUN-only beta if blank) |
| `SOCIAL_TURN_USERNAME` | Server ONLY | `server/services/socialService.ts:88`, `.env.example:66` | Optional TURN credential username |
| `SOCIAL_TURN_CREDENTIAL` | Server ONLY | `server/services/socialService.ts:89`, `.env.example:67` | Optional TURN credential secret |
| `COMMUNITY_ADMIN_EMAILS` | Server ONLY | *Recommended replacement* for `LAB_ADMIN_EMAILS` (`server/middleware/authTokenVerifier.ts:50`) | Avoid coupling Community admin RBAC to 4K Lab env var name |
| `VITE_COMMUNITY_API_BASE_URL` | Client | *New optional var* | Only needed if frontend & Express API run on separate origins |
| `SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_ANON_KEY` | Server | `authTokenVerifier.ts:30-32` | Only needed if verifying tokens via Auth REST endpoint |

### 1.3 ULTRA+ Streaming Vars NOT Needed in Community (Drop)

From `.env.example`: `TMDB_API_KEY`, `TMDB_READ_ACCESS_TOKEN`, `VIDCORE_BASE_URL`, `NXSHA_BASE_URL`, `OPENAI_API_KEY`, `FERO_MODEL`, `GEMINI_API_KEY`, `VITE_HCAPTCHA_SITEKEY`, `ADMIN_KEY`, `LAB_ADMIN_EMAILS`, `INDEXNOW_KEY`, `INDEXNOW_HOST`, `VITE_WATCH_PARTY_SERVER_URL`, `VITE_TENRAI_SERVER_KEY`, `AD_PROVIDER_NAME`, `AD_PROVIDER_CLIENT_ID`, `RECOMBEE_DATABASE_ID`, `RECOMBEE_PRIVATE_TOKEN`, `RECOMBEE_REGION_HOST`, `RECOMBEE_MAX_ITEMS`, `SYNC_JOB_SECRET`.

---

## 2. Hard-Coded Branding, URLs, Emails & Project Identifiers Registry

Every verified hard-coded ULTRA+ reference impacting extraction:

| Type | Value / Pattern | File & Exact Line(s) | Cleanup Action |
|------|-----------------|----------------------|----------------|
| Brand Copy | `'ULTRA+ Social'` / `'ULTRA+ Member'` / `'ULTRA+ team'` | `server/routes/socialApi.ts:49`; `server/services/socialDb.ts:350,461,474`; `server/services/socialService.ts:244-249,261,266,680,861,1011,1158,1519`; `src/pages/SocialPage.tsx:147,161,215,222`; `src/components/social/SocialInfoSection.tsx:90,100,170,188`; `src/components/social/SocialSetupCard.tsx:80`; `supabase/migrations/2026_ultra_social_platform.sql:29` | Parameterize or rename to `ULTRA+ Community` |
| Error Copy Leakage | `'Please sign in with your ULTRA+ account to submit or manage 4K reports.'` | `server/middleware/authTokenVerifier.ts:351` | Rebuild middleware with neutral Community message |
| Production Site URL | `'https://ultraplus.ai.studio'` | `src/services/authRedirectService.ts:19`; `.env.example:32-34,43` | Replace with Community domain via env var |
| Supabase Project Ref / URL Fallback | `'https://xeixvjbecmtsfbhulmpt.supabase.co'` | `src/lib/supabase.ts:26`; `server/middleware/authTokenVerifier.ts:24-26`; `.env.example:22,24` | Remove hard-coded fallback; require env var |
| Supabase Publishable Key Fallback | `sb_publishable_*` *(redacted)* | `src/lib/supabase.ts:38`; `server/middleware/authTokenVerifier.ts:30-33`; `.env.example:23,25` | Remove hard-coded fallback; require env var |
| Admin Emails | `victoradesina418@gmail.com`, `ultraglitchsupport@gmail.com` (+ typo `ultragltichsupport@gmail.com` in streaming DDL) | `server/middleware/authTokenVerifier.ts:35-38`; `src/lib/supabase.ts:461-468,472-513,630-631` | Remove from code; drive via `COMMUNITY_ADMIN_EMAILS` + DB `social_beta_testers` |
| Firebase Project Config | `projectId: "avid-imprint-0xctm"`, `authDomain: "avid-imprint-0xctm.firebaseapp.com"`, `firestoreDatabaseId: "ai-studio-ultrastream-6967898a-27d4-4e65-b239-d8bba78b687f"` *(apiKey/appId/oAuthClientId redacted)* | `firebase-applet-config.json:1-12` (transitively imported by `server/middleware/authTokenVerifier.ts:3`) | Drop Firebase completely if Community uses Supabase Auth only |
| Launch Target Date | `'2027-01-16T00:00:00Z'` | `src/types/social.ts:425`; `supabase/migrations/2026_ultra_social_platform.sql:25` | Preserve as scheduled launch default (gated by `launch_approved=false`) |
| Reserved Handles | `'ultraplus'`, `'ultra'`, `'ultra_plus'`, `'fero'` | `src/types/social.ts:478`; `supabase/migrations/2026_ultra_social_platform.sql:78-115` | Keep reserved (prevents impersonation) and add `'community'` if desired |
| localStorage / Hash Keys | `'ultra_social_live_announcement_dismissed_v1'`, salt `'ultra-social-ip:'` | `src/context/SocialContext.tsx:9`; `server/services/socialRateLimiter.ts:32` | Optional rename in standalone repo |
| PWA / Manifest Metadata | `name: 'ULTRA+ — Cinematic Streaming'`, `short_name: 'ULTRA+'`, `discovery-lab.html` | `vite.config.ts:26-27,168` | Rebuild Community `vite.config.ts` |

---

## 3. `package.json` Dependency Matrix

From verified `package.json` (`48` lines):

### Keep in Standalone Community
- **Runtime:** `@supabase/supabase-js` (`^2.112.4`), `dotenv` (`^17.2.3`), `express` (`^4.21.2`), `lucide-react` (`^0.546.0`), `react` (`^19.0.1`), `react-dom` (`^19.0.1`), `@tailwindcss/vite` (`^4.1.14`), `@vitejs/plugin-react` (`^5.0.4`), `vite` (`^6.2.3`).
- **Dev:** `@types/express`, `@types/node`, `@types/react`, `@types/react-dom`, `autoprefixer`, `esbuild`, `eslint`, `tailwindcss`, `tsx`, `typescript`.

### Drop (Not Used by Any Social File)
- `@google/genai`, `openai` (AI assistants)
- `firebase`, `@firebase/eslint-plugin-security-rules` (only needed if keeping Firebase Auth federation)
- `socket.io-client` (Watch Party)
- `framer-motion`, `motion` (verified zero imports in any Social file; only used by `Header.tsx` and `MobileNavDrawer.tsx`)
- `@hcaptcha/react-hcaptcha` (re-add intentionally if anti-bot signup protection is desired)
- `vite-plugin-pwa` (re-add intentionally with Community branding if PWA is desired)

---

## 4. Build, Runtime & Hosting Configuration Notes

- **Build command (current repo):** `vite build && esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs` (`package.json:8`)
- **Start command:** `node dist/server.cjs` (`package.json:9`)
- **Typecheck:** `tsc --noEmit` (`package.json:12`)
- **Critical Express Config Updates Needed in Community:**
  - Increase upload body limit or switch `/api/social/media/upload` to direct signed upload URLs (`createSignedUploadUrl`) because `server.ts:22` limits JSON to `5mb`.
  - Add explicit CORS allowlist if Community frontend and API are deployed on different origins (currently no `Access-Control-Allow-Origin` header is set in `server.ts:26-32`).
  - Configure `app.set('trust proxy', 1)` behind reverse proxies so `req.ip` hashes unique client IPs properly in `socialRateLimiter.ts`.
  - Schedule `public.social_cleanup_expired_artifacts()` + Storage object deletion via cron / Supabase Edge Function.
