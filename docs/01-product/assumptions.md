---
status: draft
owner: founder
version: 0.2.0
updated: 2026-08-10
phase: discovery
---

# Assumption register (`A-nnn`)

Every load-bearing belief in this product that is **not web-verified** lives here with a named
experiment that could kill it, an owner and a date. A claim without a falsifier is not an
assumption, it is a hope, and it does not belong in a plan.

Rule: if a number appears anywhere in `docs/` and it was not measured or cited from a dated source,
there must be an `A-nnn` row for it here, and the number must carry a `<TBD-…>` marker at the point
of use.

## Scales and vocabulary

**Confidence** — the probability the claim holds as stated:

| Value | Meaning |
|---|---|
| `high` | Documented by a primary source or by a capability we have verified ourselves. Would be surprising to be wrong. |
| `med` | Reasoned from evidence with a real chance of being wrong. Plan should survive it being wrong. |
| `low` | Estimate, extrapolation, or a single stale source. Treat any dependent number as fiction until measured. |

**Status** — `open` (falsifier not yet run) · `accepted` (falsifier run, claim held) · `falsified`
(claim died; the consequence is recorded and a `D-nnn` exists) · `parked` (claim belongs to a
deferred scope; not worth testing yet) · `superseded`.

**Owner** is a hat, not a headcount. The founder wears all of them today; the hat names the
capability that must be hired first. Hats: `Founder`, `Eng lead`, `AI`, `PM`, `Ops`.

## The register

| ID | Claim | Conf. | Falsifier — the specific experiment that would disprove it | Owner | Decide by | Status |
|---|---|---|---|---|---|---|
| **A-001** | **Cash-and-MFS dominance means voice, not OCR, is the primary capture modality.** Most transactions leave no artifact to photograph, so a spoken sentence is the only thing that exists at the moment of spend. | med | Beta modality mix at ≥1,000 activated users: voice must be ≥50% of AI captures **and** cash-flagged rows ≥50% of committed rows. Falsified if manual or image capture exceeds voice, or if cash share is below half. Re-run per persona segment ([personas-jtbd.md](./personas-jtbd.md)). | PM | beta+30d | open |
| **A-002** | Incumbent trackers (Money Manager, Monefy, Wallet) will not ship voice capture within 12 months; they can do it in a quarter but lack the ad-ARPU incentive. | med | Quarterly teardown ([competitive-landscape.md §3.1](./competitive-landscape.md)). Any incumbent shipping voice capture in any language falsifies it. | Founder | quarterly, next 2026-11-02 | open |
| **A-003** | MFS providers stay single-wallet: none ships a cross-wallet summary or accepts manual/cash entries. | med | Same quarterly teardown, plus a Bangladesh Bank circular watch for any shared-statement mandate. | Founder | quarterly, next 2026-11-02 | open |
| **A-004** | No consumer bank or wallet data access exists before 2028. Bank feeds are not a roadmap item. | med | Track publication of BB Open Banking guidelines (targeted June 2026) and the first production consumer data API; re-check semi-annually. Falsified by any general-availability consumer aggregator covering >10 BD banks. | Founder | 2027-02-01 | open |
| **A-005** | MFS confirmations (SMS text and transaction screens) are semi-structured and template-parseable at a high rate. | high | 100 real confirmations spanning bKash/Nagad/Rocket/Upay and ≥2 app versions each: ≥95% must yield amount + TrxID by template alone, no model. Part of [SPK-2](./spikes/SPK-2.md). | Eng lead | 2026-09-20 | open |
| **A-006** | **MFS transaction screens do not set `FLAG_SECURE`, so users can screenshot them.** 20–25% of the expected modality mix depends on this. | low | [EXP-02](./spikes/EXP-02.md) — current production builds of bKash, Nagad, Rocket, Upay on Android 13/14/15, one hour, real devices. | Eng lead | **2026-08-17** | open — urgent, gates [SPK-2](./spikes/SPK-2.md) |
| **A-007** | Cloud STT clears the accuracy floor for colloquial code-switched Bangla once the deterministic normalizer runs as an independent second path. Plan against 12–25% WER in quiet audio and 25–40% in market noise. | med | [SPK-1](./spikes/SPK-1.md) bake-off measured on the golden set at all three noise tiers. Falsified if no candidate provider clears the amount-accuracy floor in the quiet tier. | Eng lead | 2026-09-15 | open |
| **A-008** | On-device ASR is not viable on the LOW reference device, so cloud STT is the canonical path. | med | EXP-01 — quantised small ASR model on LOW and MID devices against real-time factor, latency, memory, thermal and WER bars. **Cost spike only: it cannot gate release, because nothing in the roadmap changes if it passes.** | Eng lead | 2026-09-30 | open, non-blocking |
| **A-009** | Printed receipts cover only 10–20% of transaction count (30–45% of value) in the target segments. | low | Measured receipt-photo share in beta, cross-checked against a small spend-diary study if beta contradicts it. | Ops | beta+30d | open |
| **A-010** | Modality mix will land near voice 60–70% / wallet screenshot 20–25% / receipt photo 10–15%. | med | Instrument every capture with its source surface; re-baseline at 1,000 MAU. This is the direct measurement of A-001 and drives [cost-model.md](../07-ops/cost-model.md). | PM | beta+30d | open |
| **A-011** | On-device OCR is Latin-script only — no Bengali recognizer exists on either platform — so all Bangla text must go to the cloud vision model. On-device OCR is limited to the blur/framing gate and the Latin-chrome wallet-template pre-pass. | high | Re-verify at each platform ML release. Falsified the day a Bengali on-device recognizer ships, which would materially cut image COGS. | Eng lead | 2026-09-01, then per platform release | open |
| **A-012** | Per-capture COGS can be held at ≤ $0.012 hard block, ≤ $0.006 target. | med | [SPK-3](./spikes/SPK-3.md) — measured $/capture over ≥500 real captures at the measured modality mix, itemised per component. | Eng lead | 2026-09-25 | open |
| **A-013** | Per-second STT billing is obtainable. If vendors bill a 1-minute minimum, STT becomes roughly 45% of variable COGS and the cost model breaks. | low | Written quotes from ≥3 candidate vendors stating the billing increment (open question Q-002). Marked `<TBD-Q-002>` wherever the number is used. | Founder | 2026-09-15 | open |
| **A-014** | At least one candidate mobile stack can hold cold launch → capture armed ≤ 2.5 s p90 on the LOW device, with durable local write ≤ 150 ms p95. | med | [SPK-4](./spikes/SPK-4.md), measured per candidate stack on LOW. **Blocks [ADR-0003](../04-architecture/adr/0003-mobile-stack.md).** If no stack clears it, the metric or the minimum device changes — recorded as a `D-nnn`, never quietly relaxed. | Eng lead | **2026-08-24** | open — blocks ADR-0003 |
| **A-015** | Bangladesh's Personal Data Protection Act 2026 (enforcement ~May 2027) covers financial-behaviour data and may require at least one synchronised in-country copy. | med | Written opinion from Bangladesh counsel on scope and residency for a non-custodial personal finance app (open question Q-003). | Founder | 2026-11-01 | open |
| **A-016** | Zero-retention, no-training contractual terms are obtainable from the chosen STT and vision vendors. A vendor without them is disqualified regardless of accuracy. | med | Signed DPA / ZDR terms per vendor, recorded per line in [dpa-status.md](../07-ops/dpa-status.md). | Founder | 2026-09-30 | open |
| **A-017** | A computed, isotonic-calibrated confidence score reaches ≥70% auto-commit at ≤1% wrong-amount. | med | Calibration fit on the GS-v1 dev split, evaluated once on the sealed holdout. Both numbers are release gates in [eval-gates.md](../06-quality/eval-gates.md). | AI | 2026-11-15 | open |
| **A-018** | A 600-item dual-annotated golden set (GS-v1) is large enough to gate release; the larger stratified utterance set can wait until after beta. | med | Confidence-interval width on the sealed holdout: if the CI on wrong-amount exceeds ±1 pp, the set is too small and must be grown before the gate is trusted. | AI | 2026-10-15 | open |
| **A-019** | A ~1,200-entry BD merchant gazetteer with transliteration-aware matching reaches precision ≥0.95 and recall ≥0.70. | med | 300 hand-labelled merchant mentions held out from the seed. | AI | 2026-11-15 | open |
| **A-020** | Retention lands near M1 35% / M3 18% / M6 12%, and lumpy-income users (P2) are not churn even though their day-coverage looks like it. | low | Cohort tracking from beta day 1, **segmented by persona shape** before any conclusion about retention is drawn. | PM | beta+90d | open |
| **A-021** | The salaried 22–40 Dhaka professional is the primary segment. | low | Segment the beta cohort by the persona signals in [personas-jtbd.md](./personas-jtbd.md); primary = highest (day-coverage × non-manual share). Falsified if another segment leads on both. | PM | beta+60d | open |
| **A-022** | Android mass-tier dominates the BD device base. The ~95% figure is browser share used as a proxy for install base, not install base. | med | Play Console + App Store Connect device and OS mix at ≥1,000 installs. Drives whether the LOW reference device is right. | PM | beta+30d | open |
| **A-023** | A 5,000-user invite cap bounds monthly AI spend to a tolerable figure at the free-tier quota of 30 AI captures/month with a 20/day burst. | med | Measured monthly AI spend at full beta against the modelled cap; alert at 70% of budget. | Founder | beta+30d | open |
| **A-024** | Users will accept sending audio and images to a third-party cloud model when it is disclosed plainly before the first capture. | med | Acceptance rate at the pre-mic consent card ≥70% of first-run users. Below that, the consent copy or the architecture has to change — note that declining consent means captures land as manual drafts, never as a silently stuck queue. | PM | beta+30d | open |
| **A-025** | The offline queue drains reliably on real Bangladeshi 2G/EDGE, high-latency and captive-portal networks without losing or duplicating a capture. | med | [SPK-5](./spikes/SPK-5.md) across the full bad-network matrix. | Eng lead | 2026-09-10 | open |
| **A-026** | Bangla-language ASO has near-zero competition, making organic discovery viable without paid installs. | med | Keyword-difficulty check on the Bangla intent terms plus monthly rank tracking after launch. Falsified if a funded competitor occupies the top results before we rank. | Founder | 2026-10-01 | open |
| **A-027** | Paid installs are uneconomic at every realistic conversion rate; distribution must be organic ("demo is the ad", community seeding, Bangla content, referral). | low | Recompute LTV:CAC once a price and a measured conversion rate exist. **Do not buy installs before conversion and M3 retention are measured.** | Founder | v1.1 | parked — no monetization in v1 |
| **A-028** | Per-user mobile data cost is negligible under the media budget (1568 px / q80 / ≤300 KB images; Opus 24 kbps audio). | med | Measure actual bytes-per-capture in beta telemetry against the budget; surface per-capture bytes in Settings so the claim is user-verifiable. | Eng lead | beta+30d | open |
| **A-029** | BD mobile-data tariff is ~Tk 150/GB for the target segment's typical prepaid data packs. Backs the "~Tk 0.75 of mobile data per capture" figure in [capture-spec.md §7.4](../02-requirements/capture-spec.md). | low | Check current data-pack pricing from the major operators (Grameenphone, Robi, Banglalink, Teletalk) and recompute the per-capture cost; re-check at beta against measured bytes-per-capture ([A-028]). | Ops | 2026-09-25 | open |

## Assumptions that were promoted out of this register

Recorded so nobody re-opens them. These are settled decisions, not assumptions, and live in
[decision-log.md](../90-process/decision-log.md):

| Was an assumption | Now settled as |
|---|---|
| Which backend | Supabase — [ADR-0001](../04-architecture/adr/0001-backend-supabase.md) |
| Whether capture can depend on the network | It cannot — hybrid offline capture, [ADR-0002](../04-architecture/adr/0002-hybrid-offline-capture.md) |
| Whether both platforms ship in v1 | Both iOS and Android ship in v1, fully functional (founder ruling) |
| Whether the home-screen widget is required | It is not. P0 capture surfaces are the in-app capture screen, the share-sheet target and manual entry; widget/QS tile/Siri are P1 (founder ruling) |
| Whether v1 is monetized | It is not. Free, invite-capped at 5,000 users |
| Whether automated SMS reading is an option | It is not, on either platform, ever |

## Review cadence

| When | What happens |
|---|---|
| **Weekly**, during Discovery and Spikes | Any assumption whose decide-by date falls inside 14 days is reviewed; overdue rows are escalated, never silently extended. |
| **At each phase gate** (G1, G1.5, G2, G3, …) | Every assumption blocking that gate must be `accepted` or `falsified`, not `open`. G1.5 specifically requires [EXP-02](./spikes/EXP-02.md) resolved and [SPK-1](./spikes/SPK-1.md)/[SPK-3](./spikes/SPK-3.md)/[SPK-4](./spikes/SPK-4.md)/[SPK-5](./spikes/SPK-5.md) numbers written into [non-functional.md](../02-requirements/non-functional.md). |
| **Quarterly** | Competitive teardown writes an explicit verdict back onto A-002 and A-003. |
| **beta+30d, +60d, +90d** | Every `beta+` row is re-baselined from real traffic. This is a scheduled re-write of this file, not a spot check. |
| **On any falsification** | The claim's status becomes `falsified`, the consequence is written into [roadmap.md](./roadmap.md) or [risk-register.md](./risk-register.md), and a `D-nnn` records what we did about it. A falsified assumption that changes nothing was not load-bearing and should be deleted. |

## Change log

| Version | Date | Change |
|---|---|---|
| 0.1.0 | 2026-08-10 | First draft. 28 rows seeded from the market section's `[A-]` and `M-nn` items plus the founder rulings; A-001 seeded as the cash-and-MFS/voice-primary claim; monetization-dependent rows parked because v1 is free. |
| 0.2.0 | 2026-08-10 | Seam-audit defects 40/43: added A-029 (BD mobile-data tariff ~Tk 150/GB, low confidence) backing the capture-spec §7.4 data-cost figure. |
