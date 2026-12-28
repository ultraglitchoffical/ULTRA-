# ULTRA+ Community — Standalone Architecture (Stage 3)

## Target Topology (Same Supabase Project, Independent Apps)

```
┌──────────────────────────────────┐   ┌──────────────────────────────────┐
│  Community Web SPA               │   │  ULTRA+ Streaming Web App        │
│  community/ (Vite + React 19)    │   │  src/ (unchanged /social route)  │
│  - CommunityAuthContext (Supa)   │   │  - AuthContext + ThemeContext    │
│  - CommunityThemeContext (local) │   │  - Optional VITE_STREAMING_*     │
│  - Reuses src/components/social/ │   │  - Never bundled into community/ │
└────────────────┬─────────────────┘   └────────────────┬─────────────────┘
                 │ Bearer JWT (Supabase Auth)           │
                 ▼                                      ▼
┌──────────────────────────────────┐   ┌──────────────────────────────────┐
│  Community Standalone API        │   │  ULTRA+ Main Express Server      │
│  community/server/server.ts      │   │  server.ts (/api/social/*)       │
│  - Supabase-only authMiddleware  │   │  - Untouched dual auth verifier  │
│  - Explicit CORS allowlist       │   └──────────────────────────────────┘
│  - Reuses SocialService/SocialDb │
└────────────────┬─────────────────┘
                 │ SUPABASE_SERVICE_ROLE_KEY (server-side only)
                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Existing ULTRA+ Supabase Project (LOCKED — no second project)          │
│  - Supabase Auth (auth.users)                                           │
│  - public.social_* (36 tables, corrected V4 migration)                  │
│  - 3 private Storage buckets (avatars / post-media / story-media)       │
│  - Edge Function: social-storage-cleanup (NOT OPERATIONAL — see blocker)│
└─────────────────────────────────────────────────────────────────────────┘
```

## Key Architectural Properties
1. **Single source of truth for identity & data:** Same Supabase Auth and `public.social_*` database — zero account duplication or migration split.
2. **Strict domain isolation:** Zero streaming, TMDB, Recombee, Watch Party, 4K, AFK, viewing-profile, or Firebase imports in `community/`.
3. **Configurable branding & origins:** `src/config/communityBrand.ts` reads `VITE_COMMUNITY_*` and `VITE_STREAMING_APP_URL` so Community can deploy on its own domain and rebrand without rewriting UI components.
4. **Reversible migration path:** Both embedded (`/social` in ULTRA+) and standalone (`community/`) modes coexist cleanly and share the same `SocialService` and `Social*` components.
5. **Security boundary:** Service-role credentials stay strictly server-side (`community/server/` & Edge Function). Browser uses only publishable/anon key + user JWT.
