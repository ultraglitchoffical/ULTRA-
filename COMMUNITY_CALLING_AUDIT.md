# ULTRA+ Community — Calling Audit (Stage 3)

## Existing Implementation
- **UI:** `src/components/social/SocialCallsView.tsx` — Real `RTCPeerConnection` WebRTC audio/video calling, explicit media permission request on user action, mute/camera toggles, call history list, and honest infrastructure notice banner.
- **Backend:** `server/services/socialService.ts:1495-1595` — `startCall`, `listCalls`, `updateCallState` (`accept`, `decline`, `end`, `miss`), `sendCallSignal` (max `32_000` bytes payload), `listCallSignals`.
- **Signaling transport:** HTTP polling every `2000ms` (no Realtime channel).
- **Privacy & blocks:** `startCall()` checks `whoCanCall` and bidirectional blocks. `requireCallParticipant()` rejects non-participants (logs `unauthorized_call_access` security event) and blocks signaling/state updates when blocked either way.

## TURN / Internet-Wide Reliability Warning
- **TURN is NOT configured or verified.** `getCallingInfraStatus()` (`socialService.ts:86-118`) checks `SOCIAL_TURN_URL`, `SOCIAL_TURN_USERNAME`, and `SOCIAL_TURN_CREDENTIAL`. Without them, calling runs **STUN-only** (`stun:stun.l.google.com:19302`, `stun:stun1.l.google.com:19302`).
- **Status:** Calling MUST NOT be claimed reliable internet-wide. Symmetric NATs, mobile carriers, and corporate firewalls will fail to connect without TURN relay.

## Additional Gaps
1. **No ephemeral TURN credential minting** (static credentials in env would need careful rotation).
2. **No global incoming-call alert / ringtone** outside the Calls tab.
3. **No device selector** (microphone/camera/speaker switching) or network-quality indicator.
4. **No ICE restart / reconnection flow.**
5. **Call history after blocking:** `listCalls()` returns historical call sessions regardless of later blocks (intentional history separation), while `requireCallParticipant()` rejects signaling/state actions on blocked pairs (`socialService.ts:1534-1536`).
6. **Live signaling RLS verification:** `NOT VERIFIED`.
