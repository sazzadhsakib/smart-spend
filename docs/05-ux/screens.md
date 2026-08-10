---
status: stub
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 4-ux
---

# Screens — P0 inventory

**STUB.** This file is the index and the rule. One file per screen lands in `docs/05-ux/screens/`
during phase 4; none exist yet.

## 1. The five-state rule

**Every screen document must specify all five states. A screen document that specifies fewer is
incomplete and blocks G4.** The states are not optional per screen — a screen with no meaningful
empty state must say so and say why, in the empty-state section, rather than omitting it.

| State | What it must specify |
|---|---|
| **empty** | First run and after-deletion. The one action offered, and the copy. Never a dead end. |
| **loading** | What is shown before data resolves. Skeleton or state text — never a bare spinner on a screen that has cached local data. |
| **error** | A failure of ours, phrased as ours (design-system.md P4). The recovery action, and where the user's data went in the meantime. |
| **offline** | Airplane mode / no network / captive portal. What still works — capture and manual entry always do — and what is queued. |
| **low-confidence** | Any provisional or `needs_review` value on this screen: how it renders (dotted rule + state glyph + a11y suffix), and how it is corrected without reopening the form. |

Screens carrying no financial values still specify **low-confidence**, because the pending-capture
count and the queue badge are themselves confidence-bearing.

Every screen document additionally states: its `SCR-` ID, the `FR-` requirements it satisfies, its
entry and exit points, its `motion.*` and touch-target compliance, and its bn-BD layout at 200% text
scale.

## 2. P0 screen inventory

| ID | Screen | One line |
|---|---|---|
| `SCR-CAP-001` | Capture — voice | In-app voice capture: cold launch to armed, record, auto-stop, durable local write, dismiss. The binding latency surface. |
| `SCR-CAP-002` | Capture — camera | In-app receipt/wallet-screenshot capture with the on-device blur and framing gate, then local persist and dismiss. |
| `SCR-CAP-003` | Share-sheet ingest | System share target for `image/*`: accepts an image from any app, persists locally, returns the user to where they were. |
| `SCR-CAP-004` | Manual entry | Unlimited, offline, never quota-gated. Amount, category, merchant, date in ≤3 taps. The fallback under every failure on every other screen. |
| `SCR-REV-001` | Review queue | The list of captures needing a human: one-tap accept, 10 s undo, batch clearing, stalled items surfaced as prefilled drafts. |
| `SCR-REV-002` | Correction card | One capture with its evidence adjacent to the questioned field. Field-level edit that never reopens the whole form. |
| `SCR-TXN-001` | Ledger | Day-grouped transaction list with totals, provisional rows visibly distinct, per-row provenance glyph. |
| `SCR-BUD-001` | Budget | One monthly budget with per-category limits, category breakdown, and unconfirmed spend excluded from alerts. |
| `SCR-ONB-001` | First run and consent | Capture before signup. Pre-permission cards in sequence, cloud-AI consent, then the account offer. |
| `SCR-SET-001` | Settings and privacy controls | Retention toggles, cloud-AI and `improve_ai` consent, app lock, export, account deletion, quota state. |

## 3. Not P0

`SCR-WGT-001` (home-screen widget), the Android QS tile, Siri / Assistant shortcuts and the Android
share-target shortcut are **P1**. The founder ruling is that capture surfaces for v1 are the in-app
capture screen, the share-sheet target, and manual entry; the widget is documented but not built in
v1, and the binding latency constraint is cold app launch to capture armed, not widget tap to DB
write. See [capture-spec.md](../02-requirements/capture-spec.md) and
[roadmap.md](../01-product/roadmap.md).

## 4. To be written

- `screens/SCR-*.md` — ten files, one per row above, each with the five states in §1
- Flow diagrams for capture → parse → review → ledger, and for first run
- Per-screen bn-BD length and 200%-text-scale evidence

## 5. Related documents

- [design-system.md](./design-system.md) — tokens, the provisional-value rendering contract, the a11y floor
- [copy-deck.md](./copy-deck.md) — every string on these screens
- [capture-spec.md](../02-requirements/capture-spec.md) · [review-correction-spec.md](../02-requirements/review-correction-spec.md) · [ledger-dashboard-spec.md](../02-requirements/ledger-dashboard-spec.md) · [auth-onboarding.md](../02-requirements/auth-onboarding.md)
