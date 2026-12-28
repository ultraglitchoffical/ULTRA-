# ULTRA+ Community — Posts & Interactions Audit (Stage 3)

## Posts
- **Composer:** `src/components/social/SocialPostComposer.tsx` supports 10 post types (`text`, `image`, `movie`, `tv`, `anime`, `recommendation`, `discussion`, `question`, `poll`, `content_ref`), max 4 images (`social-post-media` bucket), polls (2–6 options), visibility selector, and optional movie/TV/anime title reference.
- **Card:** `src/components/social/SocialPostCard.tsx` supports inline edit (owner only), delete (owner/moderator), hide (non-owner), report modal, like toggle, save/bookmark toggle, copy share link, poll voting, and expandable comments.
- **Stage 3 updates:**
  - Added editable **alt-text input** per uploaded image in `SocialPostComposer.tsx`.
  - Added live **character counter** (`body.length / SOCIAL_LIMITS.postBodyMax`) in `SocialPostComposer.tsx`.
  - Decoupled share links and content-ref destinations in `SocialPostCard.tsx` via `getCommunityPostShareUrl()` and `getContentRefDestination()` (`src/config/communityBrand.ts`).

## Comments
- Strictly stored in `public.social_comments` (isolated from ULTRA+ `content_comments` / TMDB reviews).
- Flattened to max depth 2 (`socialService.ts:1038`).
- Backend supports edit, delete, like, and hide (`server/routes/socialApi.ts:374-406`).
- **UI Gap:** `SocialPostCard.tsx` currently renders flat comment list with add-comment form only; UI buttons for comment edit, delete, reply-to-comment, like, hide, and report are not yet wired in the card drawer.

## Missing / Future Enhancements
- Video post uploads (post composer restricts to JPEG/PNG/WebP/GIF).
- Drag-and-drop image picker and upload progress bar.
- Reposts/quotes, hashtag indexing, and edit-history view.
- Comment moderation/reply/like controls inside `SocialPostCard.tsx`.
- Server-side `post_media` cleanup verification depends on resolving the `social-storage-cleanup` worker deployment.
