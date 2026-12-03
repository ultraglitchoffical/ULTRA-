# ULTRA+ 4K Discovery Lab — Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: Every unmatched path is denied (`match /{document=**} { allow read, write: if false; }`).
2. **Admin-Only Discovery Lab Gate**: Access to `/admins/{userId}`, `/lab_verifications/{recordId}`, and `/lab_audit_logs/{logId}` requires an authenticated user with `request.auth.token.email_verified == true` AND either membership in `/admins/$(request.auth.uid)` or the bootstrapped verified admin email (`victoradesina418@gmail.com`).
3. **Deterministic Deduplication**: `/lab_verifications/{recordId}` requires document IDs matching `^(cinezo|cinesrc)_[0-9]+$` and matching `incoming().id == recordId`, guaranteeing at most one verification record per `(provider, tmdbId)`.
4. **Immutable Creator & Server Timestamps**: `serverCreatedAt` is enforced to equal `request.time` on create and remain unchanged on update; `serverUpdatedAt` is enforced to equal `request.time` on create and update.
5. **Immutable Audit Trail**: `/lab_audit_logs/{logId}` allows admin read/create only (`update` and `delete` are permanently `false`), with `adminUid == request.auth.uid` and `createdAt == request.time`.
6. **Bounded Payloads**: Every string, array (`genres <= 15`, `history <= 50`), and key set (`hasAll` + `hasOnly` + `affectedKeys().hasOnly(...)`) is strictly bounded.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or write on `/lab_verifications/cinezo_27205`.
2. Signed-in non-admin user reading or listing `/lab_verifications`.
3. Signed-in user with `email_verified: false` attempting admin email spoofing.
4. Non-admin creating `/admins/{uid}` self-escalation document (`role: "admin"`).
5. Admin creating `/lab_verifications/bad_id` with oversized or malformed document ID.
6. Admin creating `/lab_verifications/cinezo_27205` with shadow field `isVerified: true`.
7. Admin creating `/lab_verifications/cinezo_27205` with invalid provider `"vidsrc"` or invalid status `"Auto 4K"`.
8. Admin creating `/lab_verifications/cinezo_27205` with forged `testedByUid` belonging to another user.
9. Admin creating `/lab_verifications/cinezo_27205` with backdated client `serverCreatedAt` (`!= request.time`).
10. Admin updating `/lab_verifications/cinezo_27205` and mutating immutable `tmdbId`, `provider`, or `serverCreatedAt`.
11. Admin injecting oversized string (`notes` > 2000 chars) or unbounded `history` array (`> 50` items).
12. Admin attempting `update` or `delete` on `/lab_audit_logs/{logId}` to tamper with audit history.
