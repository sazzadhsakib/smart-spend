---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 3-architecture
---

# ADR-0009 — Identity and anonymous auth

| | |
|---|---|
| **Status** | **Proposed** |
| Deciders | founder |
| Related | [ADR-0001](./0001-backend-supabase.md), [`../../02-requirements/auth-onboarding.md`](../../02-requirements/auth-onboarding.md) |

## Context

Two requirements point in opposite directions.

**Product:** the first 60 seconds must contain no signup wall. Launch → capture one expense → watch it
parse → *then* be offered an account, framed as "so you don't lose this". A signup wall in front of a
capture appliance is a wall in front of the only thing the product does.

**Security:** every table is protected by RLS predicated on `auth.uid()`. A row with a null owner is a
row outside the security model, and "we'll re-parent it at signup" is a migration that must run
exactly once, correctly, on a device that may be offline, for data the user has not yet agreed to
store.

Market constraints: phone is the identity in Bangladesh, not email. SMS costs real money
(BDT 0.35–0.50 per message, ~1.4 messages per signup ≈ $0.006 CAC), so paying it for a user who
churns in 90 seconds is waste. Google/Apple sign-in exists but is secondary here.

## Options considered

| Option | For | Against |
|---|---|---|
| **Forced signup before first capture** | Simplest identity model; RLS trivially holds | Kills the product's opening move. Pays SMS cost for every install, including the ones that bounce |
| **Local-only until signup, then upload** | No server identity needed early | Two storage models; the "upload everything at signup" migration is exactly the re-parenting problem moved later and made bigger; the user cannot see a parse before signing up, which removes the reason to sign up |
| **Nullable `user_id` with a device id, re-parented at signup** | Server rows exist immediately | Punches a hole in RLS at the exact table that holds financial data. Every policy needs an `OR device_id = …` branch, which is a second, weaker security model living beside the first. Rejected on security grounds |
| **Custom device-key JWTs minted by an Edge Function** | Full control | Reimplements a battle-tested auth system, including rotation, revocation and reuse detection, for no gain |
| **Anonymous sign-in first, phone OTP at conversion** | A real `auth.users` row exists from first launch, so `user_id` is never null and RLS holds unmodified; no re-parenting ever happens; SMS is paid only for users who convert | Anonymous users accumulate and must be swept; the anon key can be abused to mint identities; account recovery is impossible before conversion and must be said plainly |

## Decision

**Supabase anonymous sign-in at first launch; phone OTP conversion later, via a BD-local SMS
aggregator.**

1. **Anonymous sign-in runs on first launch, best-effort and non-blocking.** A real `auth.users` row
   exists before the first capture reaches the server, so `user_id` is never null and RLS needs no
   special case. **Capture does not wait for it** — a capture created before the anonymous session
   exists is written locally and drains once a session is available. Sign-in is not on the capture
   path (see [`../architecture.md`](../architecture.md) §2.3).
2. **Conversion is phone OTP**, offered after the first successful parse, framed as preservation.
   Email and Google are linkable secondary methods.
3. **The anonymous identity is upgraded in place.** The same `auth.users` row gains a phone. No data
   moves, no rows are re-parented, no migration runs.
4. **Consent is recorded against the anonymous subject and carried forward.** `consent_events` rows
   carry `subject_type ∈ {anon, user}`; at conversion, new user-scoped rows are inserted referencing
   the anonymous rows (`merged_from`), both are retained, and the merge is logged. Consent recorded
   before signup is not silently discarded and not silently promoted.
5. **Token handling is designed for a device that is offline for days.** Refresh token in
   Keychain/Keystore; refreshed on every app foreground and at the start of every drain, before the
   first op rather than after the first failure; refresh-token TTL 90 days with rotation and reuse
   detection; session 30 days absolute / 7 days idle. A `401` mid-drain pauses the drain, refreshes
   and resumes — it never discards the outbox and never accrues a failure.
6. **Abuse controls on the anonymous path**, because anyone holding the public anon key can mint
   identities and burn the AI budget: per-user 30 AI captures/month and 20/day, per-IP registration
   and parse rate limits, and a global monthly spend cap with a hard cutoff to manual entry plus an
   in-app banner at 70%.
7. **Account-takeover hardening**, configured and asserted: OTP expiry ≤600 s, leaked-password
   protection on, secure email change (both addresses confirm), sign-out-everywhere, new-device alert,
   **step-up re-auth for export, delete and email change**, and export blocked for 10 minutes after an
   email change.
8. **We say the honest thing about recovery.** Before conversion, the account exists only on that
   device. If the device is lost, the data is gone. That is stated at the point the user is offered an
   account, not buried in a policy.

## Consequences

**Positive**

- No signup wall, and no security hole. The two requirements that appeared to conflict are both met
  because the identity is real from the first launch.
- Re-parenting — a migration that would have to run once, correctly, offline, on financial data —
  never exists.
- SMS cost is paid only for retained users, roughly aligning CAC with value.
- RLS policies stay in the single canonical shape, which keeps the generated pgTAP suite meaningful.

**Negative / accepted**

- Anonymous accounts accumulate. A sweep deletes anonymous users with zero captures after 30 days and
  anonymous users with captures after 24 months of inactivity, both with a deletion receipt.
- The anon key is public by design; abuse controls are load-bearing rather than defensive extras.
- Multi-device before conversion is impossible — there is no identity to attach a second device to.
  Acceptable, and it is one more reason to convert.
- Pre-conversion account recovery is impossible and must be communicated, which costs some conversion.

**Neutral**

- SMS aggregator choice is a procurement item, not an architecture item; the OTP flow is
  aggregator-agnostic behind a provider port.

## Evidence needed

| # | Evidence | When |
|---|---|---|
| E1 | A capture created before anonymous sign-in completes still persists and later syncs to the correct user | M1 |
| E2 | Anonymous → phone OTP upgrade preserves every row and every consent record, verified end to end | M2 |
| E3 | Expired-JWT-mid-drain path: pause, refresh, resume, no data loss, no nack accrual | M1 |
| E4 | Anon-key abuse test: rate limits hold under a scripted burst from one IP | M2 |
| E5 | Measured SMS cost per conversion against the ~$0.006 assumption | M3 |
| E6 | Step-up re-auth enforced on export and delete; export blocked 10 minutes after an email change | M2 |
