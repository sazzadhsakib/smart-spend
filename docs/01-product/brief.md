---
status: approved
owner: founder
version: 0.1.1
updated: 2026-08-10
phase: discovery
---

# Product brief — the corrected definition

## 1. The thesis

**SmartSpend is a capture appliance with a ledger attached.**

The product is a capture surface that turns a spoken sentence or a photograph into a durable local
row before the network is consulted, a cloud parse queue that turns that row into typed fields, and
a review queue that makes an AI mistake cheap to fix. Totals, a category breakdown and one monthly
budget sit on top. That ledger half is table stakes — necessary, not differentiating.

### Why the original dashboard-first brief was mis-weighted

The original brief described a consolidation dashboard: connect accounts, aggregate transactions,
render charts, generate insights and recommendations. That shape is correct for a market where the
transaction data already exists in machine-readable form and the only unsolved problem is
presentation. Bangladesh is not that market, and will not be one on this product's timeline:

| Assumption the dashboard-first brief made | What is actually true in Bangladesh |
|---|---|
| Bank/card feeds supply the rows | 56.9M cards but only ~2.5M credit cards *(Jul 2025)* — roughly 1.4% of the population. Cards are not the payment layer. |
| An aggregator exists to connect to | No consumer aggregator. Bangladesh Bank targets Open Banking guidelines by June 2026; production consumer data access is a 2028+ prospect (see [A-004](./assumptions.md)). 3 of 118 BD banks are reachable via any global aggregator. |
| Wallet APIs will fill the gap | bKash/Nagad/Rocket expose no consumer data API. Automated SMS reading is a Play-policy trap on Android and forbidden on iOS. |
| The user's job is understanding | The user's job is *recording*. Nothing to understand until rows exist. |

So the brief spent its ambition on the last 20% of the value chain — charts, insights,
recommendations — and none on the 80% that actually fails: **getting a row into the ledger without
typing.** Every budget app in this market dies at the same place. The user installs it, types six
transactions by hand, misses a day, and never opens it again. The competitor that beats us is not
Monefy; it is the Notes app and mental arithmetic (see
[competitive-landscape.md](./competitive-landscape.md)).

The correction is a re-weighting, not a new idea. Data entry is the product. The dashboard stays,
minimal, because a capture tool with nowhere to put the data is a voice recorder.

## 2. Who it is for

Primary: salaried Bangladeshis aged 22–40 in Dhaka and other metros who want to know where their
money goes, have tried at least one budget app, and abandoned it inside two weeks. Secondary:
freelancers with irregular income who need a defensible expense record, and household managers
tracking family cash. Full definitions with measurable job signals in
[personas-jtbd.md](./personas-jtbd.md).

The unifying trait is not income or age. It is that **their spending is mostly cash and mobile
financial services (MFS), so no system anywhere holds their transaction history.** If they do not
record it in the moment, it is gone.

## 3. The problem

1. **Nothing records the transaction for them.** MFS is the payment layer, not cards. Each wallet
   sees only its own traffic and is blind to cash, to other wallets, and to card spend. There is no
   ledger that spans a household's actual money.
2. **Manual entry is the abandonment mechanism.** Typing amount + category + merchant + date costs
   more attention than the transaction did. Best-in-class manual entry (Monefy) is about four
   seconds and a lot of taps; it still loses to not bothering.
3. **The moment of capture is hostile.** Standing at a tea stall, in a rickshaw, in a market or
   street above ~65 dBA — the ambient-noise threshold past which STT accuracy degrades
   ([A-007](./assumptions.md)) — on a 2 GB phone, on an indoor 4G cell that is not actually
   delivering 4G. Any product that needs the network at the moment of capture fails here.
4. **Language is not a rendering problem.** Amounts arrive as colloquial Bangla number words
   (`dedh hajar` = 1500, `arai sho` = 250), often code-switched with English (`Uber e 250 gelo`),
   with `taka` usually omitted, and numerals in Bengali ০–৯ or ASCII. One phoneme slip between
   `sho`/`hajar`/`lakh` is a 10× or 100× error in a money record.

## 4. The core loop

```
capture  ──▶  parse  ──▶  review  ──▶  ledger
   │                                      │
   └──────────  correction memory  ◀───────┘
```

| Stage | What happens | Contract |
|---|---|---|
| **Capture** | User speaks a spend, photographs a receipt, shares a wallet screenshot into the app, or types it. A row with a client-minted UUIDv7 is written to encrypted local storage. Nothing about this stage touches the network, the account state, or the quota counter. | [capture-spec.md](../02-requirements/capture-spec.md) |
| **Parse** | The outbox uploads media when a network exists. A worker runs STT (voice) or the vision model (image), then the deterministic Bangla amount normalizer, then the two-tier parser, then computed confidence. Result: typed fields with evidence spans. | [ai-pipeline.md](../04-architecture/ai-pipeline.md) |
| **Review** | Rows that fail the auto-commit predicate land in a review queue with their evidence attached. One tap accepts; a field edit corrects. A correction teaches a merchant→category rule that applies to later captures. | [review-correction-spec.md](../02-requirements/review-correction-spec.md) |
| **Ledger** | Committed rows appear in a day-grouped list with totals, a category breakdown, one monthly budget and a templated weekly summary. | [ledger-dashboard-spec.md](../02-requirements/ledger-dashboard-spec.md) |

Three properties of the loop are load-bearing and are stated here so no later document quietly
weakens them:

- **Capture never fails.** Not on no network, not on captive portal, not on airplane mode, not on a
  force-stopped app, not when signed out (anonymous sign-in exists from first launch), not when the
  monthly AI quota is exhausted. Quota gates *parsing*, never capture.
- **No row is ever silently lost or silently wrong.** Unparsed captures are never auto-deleted.
  A capture that cannot be parsed becomes a visible, prefilled manual-entry draft with its media
  attached, not a disappearance. A parsed amount is not auto-committed unless the deterministic
  normalizer and the model agree within ৳1.
- **Correction is part of the loop, not an error path.** The review queue is a first-class screen.
  The product's honest claim is *cheap correction*, not *no correction*.

Manual entry is a first-class capture path, at parity with the AI paths, not a fallback. At
market-noise word error rates ([A-007](./assumptions.md)), and in offices, mosques and libraries,
speaking is not available.

## 5. What "seamless" concretely means

"Seamless" is three numbers. They are **owned solely by
[capture-spec.md](../02-requirements/capture-spec.md)**; this section restates them so the brief and
the spec cannot drift, and every gate measures them on the LOW reference device (2 GB RAM /
Android 11 / Snapdragon 439 class) at p90 unless stated.

| # | Metric | Target | Why this is the binding number |
|---|---|---|---|
| **(a)** | Cold app launch → **capture armed** (mic live or shutter ready) | **≤ 2.5 s p90 on LOW**; warm launch ≤ 800 ms | The home-screen widget is P1, not P0, so the user's real path is *open the app and record*. Cold launch is therefore the first thing standing between the user and the ledger. |
| **(b)** | Capture stop/tap → **durable local write** | **≤ 150 ms p95** | Below this, the row is safe before the user can walk away, lose signal, or be interrupted. This is the durability guarantee, not a smoothness preference. |
| **(c)** | Recording stop → **committed** (capture row sealed, UI dismissable) | **≤ 400 ms** | Defines "and dismiss". If the user has to wait to put the phone away, capture cost is not lower than typing. |

All three are validated by [SPK-4](./spikes/SPK-4.md), which measures them on each candidate mobile
stack and is the primary evidence input to
[ADR-0003](../04-architecture/adr/0003-mobile-stack.md). Until SPK-4 reports, any stack claim is a
guess.

What "seamless" does **not** mean: it does not mean instant parsing (parsing is asynchronous and may
take hours on a bad connection — that is designed, and surfaced), and it does not mean zero
correction (see §7 and [positioning.md](./positioning.md)).

## 6. What this product is NOT

Carried unchanged from the original brief, because these exclusions are still correct:

| Not | Consequence |
|---|---|
| **Not a bank** | We hold no funds, move no money, issue no instrument, and take no custody. |
| **Not financial advice** | No "you should", no recommendations, no product suggestions. All numeric copy is templated; an advice-classifier check runs on user-facing strings. |
| **Not tax software** | No tax computation, no filing, no VAT reclaim, no NBR integration. |
| **Not investing** | No portfolios, no securities, no returns, no affiliate links to any financial product. |
| **Not lending** | No credit scoring, no BNPL, no loan matching, no sale or sharing of spend data with lenders. |
| **Not business accounting** | No double-entry, no invoices, no payables/receivables, no micro-merchant khata. Personal and household spend only. |
| **Not a social network** | No feed, no friends, no leaderboards, no sharing of spend by default. |

## 7. v1 non-goals

Everything below is understood, wanted by somebody, and deliberately out of v1. Adding any of it
requires a `D-nnn` in [decision-log.md](../90-process/decision-log.md). Full table in
[roadmap.md](./roadmap.md).

**Cut because they are the last 20% of the value chain:**
- Insights engine, LLM-written advice, LLM weekly digest (v1 weekly summary is fully templated).
- Goals, savings targets, forecasting.
- Recurring-transaction detection.
- Multiple budgets, budget rollover.

**Cut because they are P1 capture surfaces, not P0 (founder ruling):**
- Home-screen widget, Android Quick Settings tile, Siri / Assistant shortcuts, App Intents.
  P0 capture surfaces are exactly three: the in-app capture screen, a share-sheet target for
  `image/*`, and manual entry. The widget is documented and designed for, and ships in v1.1.

**Cut because they are unpriced or unmeasured:**
- Monetization: no billing code, no tiers, no pricing, no paywall. v1 is free and invite-capped at
  5,000 users. Pricing is a v1.1 decision made on measured COGS from [SPK-3](./spikes/SPK-3.md).
- On-device deskew/perspective correction (v1.1, funded only if it buys ≥10 pp).
- Line-item receipt extraction, VAT/subtotal split (v1 extracts merchant, total, date, currency).
- Handwritten slips.

**Cut because the platform or the law forbids them, or because they do not exist here:**
- SMS/email parsing, bank APIs, wallet APIs, PDF statement import, screen-scraping — never in this
  roadmap.
- On-device ASR (spike only; cloud STT is the canonical path in v1, unconditionally).
- Watch apps, tablet-optimised layouts, web app.
- Multi-account, multi-currency FX conversion, transaction splits, shared/household ledgers.
- Market-2 engineering (PK/ID/NG). i18n plumbing ships in v1; a second market does not.

## 8. How we will know this brief was right

The brief is falsifiable, and its central assumption is registered as
[A-001](./assumptions.md) (cash-and-MFS dominance means voice, not OCR, is the primary modality).
The beta measures the following and the numbers, not this document, decide:

| Signal | Where it is defined |
|---|---|
| Measured modality mix (voice vs wallet screenshot vs receipt vs manual) | [A-001](./assumptions.md), [A-010](./assumptions.md) |
| Voice correction rate < 10% | [roadmap.md](./roadmap.md) M3 exit |
| Auto-commit ≥ 70% at ≤ 1% wrong-amount on the sealed holdout | [eval-gates.md](../06-quality/eval-gates.md) |
| Metrics (a)/(b)/(c) met on LOW | [SPK-4](./spikes/SPK-4.md), [non-functional.md](../02-requirements/non-functional.md) |
| Measured COGS ≤ $0.012/capture | [SPK-3](./spikes/SPK-3.md), [cost-model.md](../07-ops/cost-model.md) |
| D7 ≥ 40% in the closed beta | [roadmap.md](./roadmap.md) M3 exit |

## Change log

| Version | Date | Change |
|---|---|---|
| 0.1.0 | 2026-08-10 | First draft. Re-weights the original dashboard-first brief to capture-first; records the three latency metrics; records v1 non-goals under the founder rulings (both platforms in v1, widget P1). |
| 0.1.1 | 2026-08-10 | Seam-audit defect 43 (K-17): ambient-noise threshold reconciled to ~65 dBA (was >75 dBA) and [A-007] cited at both WER restatements (§3, §4). |
