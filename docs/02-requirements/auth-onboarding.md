---
status: stub
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 2-requirements
---

# Identity and the first 60 seconds

**Purpose.** This document will specify how a person goes from opening the app for the first time to
having a captured spend saved and an account that owns it — without a signup wall, and without ever
paying an SMS cost for a user who never came back. The settled shape is anonymous sign-in at first
launch so that a real `auth.users` row always exists and RLS holds from the first byte, capture
before signup, and phone OTP conversion through a BD-local SMS aggregator only at the moment the
user has something worth keeping. It will also own permission sequencing and timing — mic on mic
tap, camera on receipt tap, notifications on day 7 after the first weekly summary exists, never at
launch — and the consent records that make cloud AI processing lawful, including the pre-signup case
where the subject is a device-scoped anonymous ID. Everything here is `FR-ACC-*` territory, and the
numeric gates it depends on already exist in [non-functional.md](./non-functional.md) as
`NFR-SEC-008`, `NFR-PRIV-008` and `NFR-PERF-005`.

## Section outline

1. **Anonymous sign-in** — anonymous session minted at first launch; why a real `auth.users` row
   from the start rather than re-parenting later; session lifetime and refresh; what happens if the
   anonymous session cannot be minted offline; the anonymous-key abuse surface and its rate limits.
2. **Capture before signup** — no signup wall; capture, parse, review and ledger all work under the
   anonymous identity; what is and is not available before conversion; the "so you don't lose this"
   conversion prompt and where it appears; device-loss consequences stated honestly.
3. **Phone OTP conversion** — BD-local SMS aggregator selection and the **cost line per message**,
   including the delivery-failure and retry cost; OTP length, expiry ≤600 s, attempt limits and
   lockout; the anonymous → permanent user upgrade transaction; what happens to captures made
   before conversion; email as an optional second factor for recovery.
4. **Permission sequencing and timing** — the self-owned pre-permission card before every system
   prompt; mic on mic tap, camera on receipt tap, notifications on day 7; "Not now" leaves a fully
   working app; the denied, permanently-denied, auto-reset and device-wide-muted states from
   [device-matrix.md](./device-matrix.md) §6; the iOS one-shot prompt versus the Android one-time
   grant.
5. **Consent capture** — `policy_versions` and `consent_events`; purposes `cloud_ai`, `improve_ai`,
   `analytics`, all default Off; the pre-mic card's four lines; the anonymous-subject to
   user-subject merge record; revocation and what it does to a queue already in flight; the layered
   disclosure path from inline note to full policy.
6. **First-run flow and states** — the empty, loading, error and offline states of every step, and
   the guarantee that a total backend outage still lets a first-time user capture.

## Blocked on

- **Q3 — data residency posture under PDPA 2026.** The consent copy and the pre-mic card name a
  processing region; writing them before the region is settled produces a legal commitment we may
  have to retract.
- **SMS aggregator selection and its per-message price**, which is the cost line in §3 and is
  currently unquoted.
- **`05-ux/copy-deck.md`**, which owns the permission strings and the pre-mic card copy in `en` and
  `bn-BD`; those strings are a legal commitment about retention and must not be drafted twice.
- **[functional.md](./functional.md)** must first carry the `FR-ACC-*` series this document
  elaborates.
