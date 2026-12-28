# ULTRA+ Community — Messaging Audit (Stage 3)

## Existing Implementation
- **UI:** `src/components/social/SocialMessagesView.tsx` — 1:1 conversations sidebar, message list with sent/read timestamps, message request Accept/Decline header buttons, and message composer.
- **Backend:** `server/services/socialService.ts:1381-1489` — `startOrGetConversation`, `listConversations`, `listMessages`, `sendMessage`, `respondToMessageRequest`.
- **Transport:** HTTP polling every `8000ms` (`SocialMessagesView.tsx:69`). No WebSocket / Supabase Realtime subscription is active.
- **Blocks & privacy:** `startOrGetConversation()` checks bidirectional blocks and `whoCanMessage` (`nobody` rejected; `followers` creates `'request'` membership if target does not follow sender).

## Stage 3 Improvement Completed
- `SocialMessagesView.tsx` now disables the message composer and send button when `membershipStatus` is `'request'`, `'declined'`, or `'left'`, with an inline prompt telling recipients to accept the request before replying.

## Critical Backend Alignment Gap (Documented — Not Modified Without Approval)
- **`sendMessage()` peer-status check:** `server/services/socialService.ts:1463-1478` calls `requireConversationParticipant(actor, conversationId)`, which only validates the **sender's** `membershipStatus`. It does **not** check whether the **recipient's** membership is `'request'` or `'declined'` (meaning the service-role backend path can allow repeated sends while recipient status is `'request'` or `'declined'`, even though corrected V4 RLS blocks direct client inserts). Recommended fix prior to Stage 5 beta.

## Missing Features
- No message attachments (image/video/audio).
- No pagination for older messages (`listMessages` hardcoded to latest `100`).
- No Realtime message delivery, typing indicators, or online presence.
- No edit, delete, unsend, reaction, or reply-to-message actions.
- No conversation mute/leave/archive UI (fields exist in `social_conversation_members`).
- No group messaging.
