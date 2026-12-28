# ULTRA+ Community — Feed Feature Audit (Stage 3)

## Existing Implementation
- **Route & service:** `GET /api/social/feed` (`server/routes/socialApi.ts:276`, `community/server/router.ts`) calling `SocialService.listFeed()` (`server/services/socialService.ts:823-898`).
- **Supported tabs:** `home`, `following`, `trending`, `discover` (alias for public), `saved`, plus author-profile filtering via `?handle=`.
- **Filtering & safety:** Applies `hiddenIds`, bidirectional `blockedIds`, `mutedSet` (except self), `canViewerSeePostRecord()`, and `visibility === 'public'` for `trending`/`discover`.
- **Cursor pagination:** Backend accepts `before` (ISO UTC) and `limit` (clamped to `SOCIAL_LIMITS.maxFeedPageSize`) and returns `{ items, nextCursor }`.

## Stage 3 Enhancements Completed
- Added cursor pagination (**Load more posts**) using `nextCursor` and ID deduplication (`mergeUniqueById` in `src/config/communityBrand.ts`) to both `src/pages/SocialPage.tsx` and `community/src/components/CommunityShell.tsx`.
- Added explicit **Refresh** button to both feed shells.
- Replaced plain `"Loading posts..."` text with accessible loading skeleton placeholders (`aria-busy="true"`).

## Known Gaps & Limitations
1. **No `for_you`, `latest`, `media`, or `communities` tabs** in backend/UI yet.
2. **Trending sort is page-local:** `trending` fetches `limit * 3` most recent rows, slices to `limit`, then sorts by `likeCount * 2 + commentCount * 3` (`socialService.ts:892-896`). It is not a global time-windowed ranking query.
3. **Saved tab has no pagination:** `saved` fetches `savedIds.slice(0, limit)` and returns `nextCursor: null` (`socialService.ts:837-844`).
4. **No Realtime feed insertion / new-post banner.**
5. **No fake/demo content:** Empty states honestly show no posts when DB is empty or unconfigured.
6. **Over-fetching per request:** `hydratePost` performs per-post queries; batching is recommended for Stage 5 beta scale.
