---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: spikes
---

# SPK-3 — Measured dollar-per-capture

| Field | Value |
|---|---|
| **ID** | SPK-3 |
| **Owner** | Eng lead (cost hat); Founder owns the procurement half |
| **Due** | **2026-09-25** |
| **Status** | not started — depends on [SPK-1](./SPK-1.md) (provider chosen) and [SPK-2](./SPK-2.md) (fallback rate) |
| **Blocks** | The COGS numbers in [cost-model.md](../../07-ops/cost-model.md); the v1.1 monetization decision (Q-007); G1.5 |
| **Tests** | [A-012](../assumptions.md) (≤ $0.012 achievable), [A-013](../assumptions.md) (per-second billing), [A-023](../assumptions.md) (5,000-user cap bounds spend), [A-028](../assumptions.md) (data cost) |
| **Mitigates** | [R-004](../risk-register.md) |

## 1. Hypothesis

The end-to-end marginal cost of one capture, at the measured modality mix and with the shipping
pipeline, is **at or below the $0.012 hard block**, and plausibly reaches the **$0.006 target**.

Two prior estimates for this number differed by roughly 6×, which is why nothing is planned against
an estimate. The swing factor is the speech-to-text billing increment: **per-second versus a
one-minute minimum is roughly 45% of variable cost of goods** at a 4-second average utterance, and
it is a contract question, not an engineering one.

The falsifiable form: **measured blended cost exceeds $0.012** ⇒ [A-012](../assumptions.md) is
falsified and a cost intervention is mandatory before any pricing conversation exists.

## 2. Method

1. **Meter the real pipeline, not a model.** Run captures end to end through the production path —
   upload, worker, STT or vision, normalizer, two-tier parser with its real escalation behaviour,
   storage write, sync — in an environment where every vendor call is tagged with a run ID.
2. **Itemise per component, per capture**, and store the itemisation as data so it can be re-cut by
   modality later:

   | Component | What is recorded |
   |---|---|
   | STT | audio seconds sent, **seconds billed**, price per unit, provider, model |
   | Vision / OCR | whether the on-device Latin pre-pass sufficed; if not, image tiles sent, model, tokens in/out |
   | Parser tier 1 | input tokens, output tokens, model |
   | Parser escalation | escalation rate, tokens at tier 2, and confirmation that the cap of **1 escalation + 1 retry** was enforced |
   | Retries | transport retries (free) versus billed re-parses, kept separate |
   | Storage and egress | bytes stored, bytes egressed, retention days actually consumed |
   | Platform compute | queue and worker invocations, wall time, per-invocation platform charges |
   | Client data | bytes uploaded per capture, so [A-028](../assumptions.md) is measured at the same time |

3. **Reconcile against the invoice.** At the end of the measurement window, compare the summed
   per-capture itemisation to the actual vendor invoices for that window. **The invoice is the
   source of truth; the token counter is a hypothesis.** Discrepancy above ±10% is itself a finding
   and must be explained before the number is published.
4. **Capture the billing increment from the invoice**, not from a sales conversation: bill a
   deliberate set of very short clips (0.8 s, 2 s, 4 s) and read what was actually charged. This is
   the empirical answer to **Q-002**.
5. **Run a worst case, not just an average.** A cost model that only holds at the expected mix is not
   a budget — a user who photographs everything must still be affordable.
6. **Model the fleet, not just the unit.** Project from the measured unit cost to the 5,000-user
   invite-capped beta at the free-tier quota (30 AI captures/month, 20/day burst, unlimited manual),
   at both full consumption and a realistic consumption fraction, and state both.
7. **Report the deflection ceiling honestly.** Speech-to-text is never skippable; only the parser
   call can be deflected — by a full template match on a wallet artifact, or by a repeat merchant
   with a fully deterministic normalizer result. Measure the actual deflection rate rather than
   assuming it.

## 3. Sample size

**≥ 500 captures** through the production pipeline, split to the expected modality mix so the
blended number means something:

| Run | Composition | n |
|---|---|---|
| **Blended run** | voice 325 · wallet image 110 · receipt image 65 (the [A-010](../assumptions.md) mix) | 500 |
| **Worst-case run** | all-image captures, receipt-heavy, vision fallback forced where templates miss | 100 |
| **Billing-increment probe** | clips at 0.8 s / 2 s / 4 s, ≥ 30 each | 90 |
| **Escalation probe** | deliberately ambiguous captures that force tier-2 escalation | 50 |

Utterance and image characteristics are drawn from the [SPK-1](./SPK-1.md) and
[SPK-2](./SPK-2.md) corpora so that cost and accuracy are measured on the same material.

## 4. Devices and networks

| | Detail |
|---|---|
| Devices | **LOW** and **MID** Android, plus the **iOS floor** device — device matters here only because the client-side media budget (image downscale, audio encode) determines bytes uploaded and therefore both egress cost and [A-028](../assumptions.md) |
| Media budget under test | Images **1568 px** long edge, JPEG **q80**, target **≤ 300 KB**, hard cap **500 KB**. Audio **Opus 24 kbps mono 16 kHz**, 60 s cap in-app 120 s, 2.5 s silence auto-stop, under 0.6 s discarded |
| Networks | 4G and Wi-Fi from Dhaka for realistic upload behaviour; the degraded-network cases belong to [SPK-5](./SPK-5.md), but any retry storm observed there must be priced here |
| Environment | The production pipeline configuration, not a test harness with different models or different limits |

## 5. Pass bar

| # | Criterion | Bar |
|---|---|---|
| 1 | **Blended cost per capture** at the measured mix | **≤ $0.012** (hard block). Reported against the **≤ $0.006** target. |
| 2 | **Worst-case (all-image) cost per capture** | **≤ $0.012** |
| 3 | Itemisation reconciles to the vendor invoice for the window | **within ±10%** |
| 4 | STT billing increment documented from an actual invoice | Recorded as the Q-002 answer, whatever it is |
| 5 | Tier-2 escalation rate | Within the parser budget; the cap of 1 escalation + 1 retry enforced in **100%** of captures |
| 6 | Platform invocations per capture | **≤ 2** short function invocations **+ 1** worker job |
| 7 | Projected monthly AI spend for the 5,000-user beta at the free-tier quota | Reported at both full and realistic consumption; must sit under the monthly cap that arms the 70% alert |
| 8 | Bytes uploaded per capture | Within the media budget on both platforms |
| 9 | Measured deflection rate (captures that skip the parser call) | Reported, not assumed |

The spike passes if rows 1–3 hold and rows 4–9 are all recorded. Rows 4–9 are not optional: an
unrecorded number here becomes an invented one somewhere else.

## 6. Result

_Not yet run. Fill on completion, then update [cost-model.md](../../07-ops/cost-model.md) and clear
the corresponding `<TBD-…>` markers._

| Component | Voice capture ($) | Wallet image ($) | Receipt image ($) |
|---|---|---|---|
| STT | | — | — |
| On-device pre-pass | — | | |
| Vision model | — | | |
| Parser tier 1 | | | |
| Parser escalation (× rate) | | | |
| Re-parse / retries | | | |
| Storage + egress + platform | | | |
| **Total** | | | |

**Blended at measured mix:** _(empty)_ · **Worst case:** _(empty)_ ·
**Invoice reconciliation:** _(empty)_ · **Billing increment:** _(empty)_ ·
**Projected beta monthly spend:** _(empty)_ · **Date run:** _(empty)_

## 7. Consequence if it fails

**This spike does not block v1 shipping.** v1 is free and invite-capped precisely so that no pricing
promise depends on an unmeasured number. What it blocks is the monetization decision and the size of
the beta.

**If blended cost exceeds $0.012:** interventions in order of preference, each recorded as a `D-nnn`:

1. **Raise deflection.** Extend template-only paths and repeat-merchant shortcuts so more captures
   skip the parser call entirely. Cheapest fix; bounded by the measured deflection ceiling.
2. **Route more aggressively to the cheaper tier**, and tighten the escalation predicate. Watch
   accuracy — every cost saving here trades against [R-003](../risk-register.md).
3. **Tighten the media budget** — shorter audio cap, smaller image target. Bounded by accuracy.
4. **Self-host STT.** The answer of record if the failure is caused by a one-minute billing minimum.
   Adds operational load; does not add a price.
5. **Reduce the quota or the invite cap.** Reduces exposure without changing unit economics.

**If the billing increment is a one-minute minimum:** the response is procurement, then
self-hosting. **It is never a price rise** — there is no price in v1, and inventing one to cover a
contract term is how a product ends up priced above what the market pays
([R-004](../risk-register.md)).

**If invoice reconciliation is worse than ±10%:** the itemisation is not trustworthy and no number
from this spike may be published or written into `cost-model.md` until the gap is explained. A
plausible-looking cost model that does not match the invoice is worse than an explicit `<TBD-…>`.

## 8. Related

[SPK-1](./SPK-1.md) · [SPK-2](./SPK-2.md) · [SPK-5](./SPK-5.md) · [A-012](../assumptions.md) ·
[A-013](../assumptions.md) · [A-023](../assumptions.md) · [A-028](../assumptions.md) ·
[R-004](../risk-register.md) · [cost-model.md](../../07-ops/cost-model.md) ·
[pricing-snapshot.md](../../07-ops/pricing-snapshot.md) ·
[eval-gates.md](../../06-quality/eval-gates.md)
