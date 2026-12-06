# Universal Knowledge — Firestore Security Specification

## 1. Data Invariants
1. **Owner & Verified Auth Invariant**: Every write across `/users/{userId}` and its subcollections (`/briefs`, `/papers`, `/oralExams`, `/labPresets`) requires a verified Firebase Auth user (`request.auth != null && request.auth.token.email_verified == true`) whose `request.auth.uid` equals both the path `{userId}` and `request.resource.data.ownerUid`.
2. **Master Gate Invariant**: Any read or write to `/users/{userId}/briefs/{briefId}`, `/papers/{paperId}`, `/oralExams/{examId}`, or `/labPresets/{presetId}` verifies parent `/users/{userId}` exists and `ownerUid == request.auth.uid` on single-document operations and writes.
3. **PII Isolation Invariant**: User profiles containing `email` (`/users/{userId}`) are readable only by the owner (`isVerifiedOwner(userId)`) or bootstrapped admin (`isAdmin()`). Blanket `isSignedIn()` reads and `list` scraping of `/users` are strictly denied.
4. **Temporal Integrity & Immortality Invariant**: `createdAt` and `updatedAt` MUST equal `request.time` on creation; `createdAt` and `ownerUid` MUST remain equal to `existing().createdAt` and `existing().ownerUid` on update; `updatedAt` MUST equal `request.time` on update.
5. **Resource Exhaustion & Type Safety Invariant**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (max 128 chars) on single-doc paths, every string has explicit `.size()` bounds, and arrays (`citations`, `bibtexEntries`) are strictly bounded (`size() <= 30` / `<= 40`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unverified email spoof trying to write `/users/{uid}/briefs/b1` with `email_verified: false`. -> DENIED.
2. Identity spoofing: User A writing `/users/{userA}/papers/p1` with `ownerUid: userB`. -> DENIED.
3. Orphaned subcollection write: Creating `/users/{uid}/papers/p1` when `/users/{uid}` does not exist. -> DENIED.
4. Shadow/Ghost field injection: Sending `{ ..., isVerified: true, role: "administrator" }` to `/users/{uid}`. -> DENIED (`keys().hasOnly(...)`).
5. Privilege escalation: Attempting to create `/admins/{uid}` from client SDK. -> DENIED (`allow write: if false`).
6. PII blanket read/list: User B calling `get` or `list` on `/users/{userA}`. -> DENIED.
7. ID poisoning: Creating `/users/{uid}/briefs/` with a 500-char or slash-containing ID. -> DENIED (`isValidId`).
8. Timestamp forgery: Creating a brief with backdated `createdAt: "2020-01-01"`. -> DENIED (`createdAt == request.time`).
9. Immutable field mutation: Updating `ownerUid` or `createdAt` on an existing paper draft. -> DENIED.
10. Unbounded array DoW: Sending 500 citations inside a `SynthesisBrief`. -> DENIED (`citations.size() <= 30`).
11. Unbounded payload DoW: Sending a 500 KB `latexBody` string in `PaperDraft`. -> DENIED (`latexBody.size() <= 60000`).
12. Unscoped list scraping: Listing `/users/{userA}/oralExams` as User B or without owner predicate. -> DENIED.
