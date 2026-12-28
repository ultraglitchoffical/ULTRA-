# ULTRA+ Community — Discovery Audit (Stage 3)

## Existing Implementation
- **UI:** `src/components/social/SocialDiscoverView.tsx` — search input returning matching **People** and **Posts**.
- **Backend:** `GET /api/social/discover` → `SocialService.discover()` (`server/services/socialService.ts:1332-1375`).
- **Behavior:** Queries up to `40` profiles and up to `20` trending public posts, filters blocked accounts and non-active profiles, respects `whoCanFind` (`nobody`, `followers`).

## Verified Privacy Alignment Bug (P1 — Documented)
- At `server/services/socialService.ts:1355`:
  ```ts
  if (!q && !p.discoverable) return false;
  ```
- **Issue:** When a search query `q` IS provided, `discoverable = false` is **not** filtered out in the service layer (only `whoCanFind` is checked). Corrected V4 SQL RLS is stricter; backend service should enforce `!p.discoverable` consistently or document exact product contract between `discoverable` (browse/suggestions) and `whoCanFind` (direct search).

## Known Gaps
1. **No pagination** (fixed 40 profiles, 20 posts).
2. **Search operates on in-memory slice:** Post search filters only the top `20` trending posts returned by `listFeed({ tab: 'trending', limit: 20 })` (`socialService.ts:1346,1366-1372`), NOT full-text database search.
3. **No category filters, hashtags, or recent searches.**
4. **No Communities/Groups discovery** (tables absent in V4 schema).
5. **No fake trending content:** Returns empty lists honestly when DB has no matching rows.
