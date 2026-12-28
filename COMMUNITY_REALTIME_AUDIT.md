# ULTRA+ Community — Realtime Audit (Stage 3)

## Direct Codebase Finding
- **Supabase Realtime subscriptions (`supabase.channel(...)`) in Social/Community:** **ZERO.** Verified via grep across `src/` and `server/`.

## Current Transport Behavior
| Feature | Current Mechanism | Interval / Trigger | Latency / Reliability Notes |
| --- | --- | --- | --- |
| Direct Messages (`SocialMessagesView.tsx:69`) | HTTP `GET` polling | Every `8000ms` | 0–8s delay; unnecessary idle traffic. |
| WebRTC Call Signaling (`SocialCallsView.tsx`) | HTTP `GET` polling | Every `2000ms` | Acceptable for beta signaling; higher call-setup latency than Realtime. |
| Notifications (`SocialNotificationsView.tsx:29`) | One-time `GET` | On component mount | No live updates while tab stays open. |
| Feed (`SocialPage.tsx`, `CommunityShell.tsx`) | Manual / tab switch | Stage 3 added Refresh button | No live new-post banner. |
| Stories (`SocialStoriesSection.tsx`) | `GET` on mount/action | Manual refresh | No live Story expiration tick beyond initial load. |
| Typing / Online Presence | Absent | N/A | Not implemented. |

## Recommended Stage 5 Upgrade Path (Post-V4 Verification)
1. Enable Supabase Realtime replication selectively on `social_messages`, `social_call_signals`, and `social_notifications` **only after** verifying live V4 RLS policies (especially bidirectional block enforcement on `social_call_signals_read` and `social_messages`).
2. Keep authenticated API fallback when Realtime disconnects.
3. Avoid broadcasting raw payloads on public channels; use private user/conversation channels with RLS.
