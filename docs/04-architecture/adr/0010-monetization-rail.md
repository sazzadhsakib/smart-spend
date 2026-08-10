---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 3-architecture
---

# ADR-0010 — Monetization rail

| | |
|---|---|
| **Status** | **Deferred to v1.1.** No billing code ships in v1 |
| Deciders | founder |
| Decide by | beta + 30 days, on measured COGS |
| Open questions | Q-007 |
| Related | [ADR-0005](./0005-parser-model-escalation.md), [`../../07-ops/cost-model.md`](../../07-ops/cost-model.md) |

## Context

**v1 ships free, invite-capped at 5,000 users.** This ADR exists to record *why* nothing is being
built, what the options are, and what evidence closes it — so the decision is deferred rather than
forgotten.

The reason to defer is arithmetic. The inherited plan priced a Plus tier at Tk 149 for 300 captures.
At the hard-block cost of $0.012 per capture, 300 captures cost roughly Tk 440 against a net of about
Tk 110. Pricing set before COGS is measured is a guess that becomes a promise the moment a user pays.

The two numbers that decide this are both unknown today:

- **Measured cost per capture.** The planning model spans $0.0053 to $0.0113 depending on STT billing
  granularity, prompt-cache configuration and escalation rate — a 2.1× range on the dominant variable
  cost.
- **Measured captures per paying user per month.** The 60/month planning assumption is not observed
  behaviour.

Shipping no billing in v1 also removes Play Billing integration, store-commission modelling, VAT
handling and anti-steering policy risk from M1 entirely — four workstreams that produce zero learning
about whether the product works.

## Options considered

| Option | For | Against |
|---|---|---|
| **Web checkout (SSLCommerz / bKash / Nagad)** | Local rails users already trust; bKash is how people actually pay; no store commission | Store policy: purchases of digital content inside an app must use store billing on both platforms (high confidence). A web-checkout flow reachable from the app is anti-steering risk and a plausible rejection; the flow must live outside the app and be discovered outside it |
| **Store billing (Play Billing + StoreKit)** | Policy-safe; one-tap; handles tax and refunds | Commission (15% under the small-business programmes) on already-thin margins; **bKash is not a Play billing method**, so the payment instrument most users have is unavailable; card penetration is ~2.5M cards nationally |
| **Both — web primary, store secondary** | Web economics for users who can pay that way; store compliance for in-app purchase | Two integrations, two reconciliation paths, two refund flows, two support surfaces. Real work for a solo founder |
| **Usage-based top-ups instead of a subscription** | Aligns revenue with the variable cost that actually drives COGS | Unfamiliar model for consumer finance apps; adds a metering and balance surface; premature before COGS is known |
| **Free forever, monetize later via B2B or data** | No billing at all | No credible path; selling financial data is explicitly off the table and stated as such in the positioning |

## Decision

**Defer. No billing rail is chosen and no billing code is written in v1.**

Decided now, so v1 can be built without ambiguity:

1. **v1 is free and invite-capped at 5,000 users.** The cap is the cost control: at the pessimistic
   per-capture cost and the full 30-capture monthly quota, worst-case AI spend is bounded at roughly
   $1,700/month.
2. **Free-tier usage policy: 30 AI captures/month, 20/day burst, unlimited manual entry.** Quota is
   enforced on **parsing**, never on capture.
3. **No pricing appears anywhere in v1** — not in the app, not in the store listing, not in the docs
   beyond the cost model.
4. **The cost ledger is built in v1 even though billing is not.** `cost_ledger` accrues per-user
   per-month micro-USD from day one, because the decision this ADR defers is made from that table.
5. **Decision input is measured COGS at beta + 30 days**, plus observed captures per active user and
   the modality mix.

**Current lean, held loosely:** web-primary via a local rail, in-app store billing secondary, with
pricing set from measured COGS rather than from a target margin. Recorded as a lean, not a decision.

## Consequences

**Positive**

- M1 and M2 carry no billing, no store-commission modelling, no VAT and no anti-steering risk.
- The pricing decision will be made against two measured numbers instead of two assumed ones.
- The invite cap makes the downside bounded and known, which is what makes shipping free safe.

**Negative / accepted**

- No revenue signal during beta. Willingness-to-pay must be inferred from retention and from
  qualitative research rather than from conversions.
- Retrofitting billing later means an entitlement model, a receipt-validation path and a migration for
  existing free users — real work deliberately postponed, not avoided.
- If measured COGS lands near the $0.012 hard block, the viable price may exceed what the market will
  pay. That is a product finding that must be surfaced immediately rather than absorbed by lowering
  the quota until the numbers work.

**Neutral**

- The free-tier quota doubles as a cost control and as a pricing experiment: the distribution of
  captures per user across 5,000 beta users is the single most useful input to whichever rail is
  chosen.

## Evidence needed

| # | Evidence | When |
|---|---|---|
| E1 | Measured cost per capture from `cost_ledger` over ≥30 days of real traffic | beta + 30 d |
| E2 | Distribution of AI captures per active user per month, and the share hitting the 30/month cap | beta + 30 d |
| E3 | Measured modality mix, which drives the Tier A / Tier B ratio | beta + 30 d |
| E4 | D7 / D30 retention, as the proxy for willingness to pay | beta + 30 d |
| E5 | Store policy review of a web-checkout flow reachable from the app, on both platforms | before v1.1 |
| E6 | Local rail quotes: settlement fees, payout cadence, refund mechanics | before v1.1 |
