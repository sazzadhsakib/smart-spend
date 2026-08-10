---
status: stub
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 6-qa
---

# Threat model

> **STUB.** Not yet written. The controls this document will attack are already specified in
> [`security-privacy.md`](./security-privacy.md); this file is the adversary's view of them —
> written to find the gaps between controls, not to restate them.

## Purpose

`security-privacy.md` answers *"what do we do to protect the data?"*. This document answers
*"what would somebody who wants the data actually do, and does the control stop them?"* — per trust
boundary, with a residual risk and an owning test for every row. It is the input to the SP reviewer
at gates G3 and G7, and its rows feed `R-nnn` entries in
[`../01-product/risk-register.md`](../01-product/risk-register.md).

The distinction that makes it worth writing separately: a control register is organised by control
and is therefore blind to the attack that falls between two controls. A threat model is organised by
attacker and boundary, so a gap has nowhere to hide.

## Outline

1. **Method and scope** — STRIDE per trust boundary, plus an explicit non-goal list. Confidence
   labels on every claim about platform behaviour, since several of the load-bearing ones (locked
   capture, keychain accessibility, OEM background execution) are platform facts that change.
2. **Assets, ranked** — the ledger (C2), voice recordings (C3a, biometric-adjacent, bystander
   speech), wallet screenshots (C3b: MSISDN, TrxID, balance), identity (C1), provider keys and the
   two peppers (C5).
3. **Trust boundaries** — device ↔ local encrypted store · device ↔ Supabase · Edge Function ↔
   Postgres · worker ↔ model provider · Storage ↔ signed URL holder · CI ↔ production secrets ·
   human ↔ production data.
4. **Attacker personas** — opportunistic finder of an unlocked phone · household member with routine
   physical access (the coercion case, common in Bangladeshi shared-device households) · remote
   credential-stuffer · a malicious *merchant* who prints an injection on a receipt · a curious
   insider · a compromised dependency or CI runner.
5. **Threat rows.** One table, one row per threat: `asset · boundary · attacker · attack ·
   control · residual · owning TC-`. Planned coverage:
   - device loss, locked and unlocked; the stated `AfterFirstUnlock` tradeoff
   - account takeover via OTP interception, SIM swap (a real BD vector), email change
   - RLS gap — including the catalog-table case that is a product failure rather than a leak
   - Storage: signed-URL replay, path traversal, MIME/polyglot upload
   - backups and admin access; break-glass abuse
   - mobile OS backup leakage and cross-device restore
   - **prompt injection, first order** (printed on a receipt) **and second order** (via merchant
     memory re-entering a prompt)
   - shared-device coercion; what the app must not reveal on any locked surface
   - model-provider compromise or a silent change of subprocessor
   - cost-exhaustion / denial-of-wallet against the anonymous key
   - export path: CSV formula injection, export-after-takeover
   - supply chain: dependency compromise, CI secret exfiltration, a malicious PR touching migrations
6. **Residual risk summary** — what we knowingly accept, and why, in one table. This is the section
   the founder signs.
7. **Assumptions this model rests on** — each with its falsifier, so a platform change invalidates
   the right rows rather than the whole document.

## Blocked on

| # | Blocker | Why it blocks |
|---|---|---|
| 1 | **ADR-0003 (mobile stack) closed** | the local-store implementation, key storage, and the background-execution surface are all stack-dependent; modelling them before the ADR closes produces rows that must be rewritten |
| 2 | [`../04-architecture/api-contracts.md`](../04-architecture/api-contracts.md) populated | the device ↔ Supabase boundary cannot be enumerated without the actual endpoint and error-code surface |
| 3 | EXP-02 (`FLAG_SECURE`) resolved | decides whether the wallet-screenshot attack surface exists at all |
| 4 | [`../03-domain/data-dictionary.md`](../03-domain/data-dictionary.md) final | the asset inventory is derived from it, not restated by hand |

Target: written during phase 3 (Architecture), reviewed at **G3**, re-reviewed at **G7**.
