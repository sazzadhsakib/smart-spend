---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: spikes
---

# SPK-2 — Wallet-screenshot extraction accuracy

| Field | Value |
|---|---|
| **ID** | SPK-2 |
| **Owner** | Eng lead (AI hat) |
| **Due** | **2026-09-20** |
| **Status** | not started — **blocked by [EXP-02](./EXP-02.md)** |
| **Gated by** | [EXP-02](./EXP-02.md) (due 2026-08-17). No template work is funded until EXP-02 returns. |
| **Blocks** | MFS template extractors in M2; the image half of the cost model |
| **Tests** | [A-005](../assumptions.md) (confirmations are template-parseable), [A-010](../assumptions.md) (modality mix) |
| **Mitigates** | [R-002](../risk-register.md) |

## 1. Hypothesis

A **regex-first, versioned template parser** — no model call — extracts amount, counterparty,
transaction ID and timestamp from a Bangladeshi mobile-wallet confirmation artifact for the majority
of artifacts, at an amount accuracy high enough to auto-commit, with a vision-model fallback
handling the remainder at a rate the cost model can carry.

Two properties make this worth building even though the pipeline is not a moat: the templates are
deterministic (so they are auditable and cheap), and **the same grammar applies whether the artifact
is the wallet's own transaction screen or a screenshot of the confirmation SMS** — which is why the
corpus survives EXP-02 failing.

**Artifact under test depends on EXP-02:**

| EXP-02 outcome | Primary artifact for this spike |
|---|---|
| PASS | The wallet app's transaction/confirmation screen |
| PARTIAL | Wallet screens for the providers that allow it; confirmation-SMS screenshots for the rest |
| FAIL | Screenshot of the confirmation SMS in the default SMS app, corpus re-stratified, same grammar |

## 2. Method

1. **Collect a consented corpus** (§3) from staff and volunteers, using test accounts and small real
   transactions. Every artifact passes the production redaction path **before storage**: MSISDN
   masked to last 3 digits, transaction ID replaced by an HMAC, balance line dropped entirely,
   personal names replaced with a placeholder. Nothing unredacted is written to disk or to the
   corpus bucket. Consent is written; storage is a private bucket; deletion on request is honoured.
2. **Label twice.** Two annotators independently record ground truth for amount, counterparty,
   transaction ID, timestamp, direction (send / receive / payment / cash-out) and fee. Disagreements
   are adjudicated, and the κ on amount is recorded — a template evaluated against a single
   annotator's labels is not evidence.
3. **Hold out 30%** of the corpus, sealed, and evaluate against it once. Templates are written
   against the 70% development split only.
4. **Build the pre-pass exactly as it will ship:** on-device OCR is **Latin-script only** — no
   Bengali recognizer exists on either platform ([A-011](../assumptions.md)) — so the on-device pass
   is used for the blur/framing gate and to detect the wallet's Latin chrome (amount digits,
   `Tk`, transaction-ID label). Any Bangla text goes to the cloud vision model.
5. **Score three paths separately**, because they have different costs and different failure modes:
   - **Template-only**: regex over the OCR/text layer, no model call. Cheapest and auditable.
   - **Template + vision fallback**: the cropped amount/merchant region only, never the whole
     unredacted image.
   - **Vision-only baseline**: for comparison, to know what the templates are actually buying.
6. **Measure template decay explicitly.** Include ≥2 app versions per provider in the corpus and
   report accuracy per version. A template suite that only works on today's build is a maintenance
   liability, and the maintenance cadence — not the regexes — is the defensible asset
   ([competitive-landscape.md §2](../competitive-landscape.md)).
7. **Verify the failure mode.** A template miss must degrade to the model path, and a model miss must
   degrade to the review queue. Neither may produce an error, a blank row, or a silent drop. Assert
   this, do not assume it.
8. **Verify idempotency.** Share the same screenshot twice, from two apps, after a reinstall. The
   unique `(user_id, wallet, trxid)` index must produce **exactly one** transaction.
9. **Verify injection resistance.** Include adversarial artifacts in the corpus — a screenshot whose
   visible text contains instruction-shaped strings, and a counterparty name crafted to be a
   second-order injection through merchant memory. Auto-commits from these must be zero.

## 3. Sample size

**n = 300 artifacts**, stratified:

| Dimension | Split |
|---|---|
| Provider | bKash 120 · Nagad 100 · Rocket 50 · Upay 30 |
| App version | ≥ 2 versions per provider |
| App language setting | Bangla and English UI, both present per provider |
| Transaction type | send money · cash out · merchant payment · receive · bill pay |
| Screen density / size | ≥ 3 distinct densities |
| Capture quality | full screenshot · user-cropped · re-compressed by a messaging app · photographed-off-another-screen (rare but real) |
| Adversarial | ≥ 15 artifacts with instruction-shaped or injection-shaped text |

70% development split (210) / **30% sealed holdout (90)**.

If EXP-02 forces the SMS fallback, the same 300-artifact count and the same stratification apply to
confirmation-SMS screenshots, with the provider split preserved.

## 4. Devices and networks

| | Detail |
|---|---|
| Capture devices | **LOW** (2 GB / Android 11 / Snapdragon 439 class) and **MID** (4 GB Android 12); **iOS floor** device (iPhone SE 2020) for Share Extension artifacts |
| Android versions | 13, 14, 15 — screenshot pipelines and compression differ |
| Share paths | Android `ACTION_SEND` share sheet and Photo Picker; iOS Share Extension (`public.image`) and PHPicker. Both must produce an artifact of equal quality — a lossy path on one platform is a finding. |
| Networks | Not applicable to extraction accuracy (extraction runs server-side), but the **upload** must be measured under the [SPK-5](./SPK-5.md) media budget: 1568 px long edge, JPEG q80, target ≤ 300 KB, hard cap 500 KB |

## 5. Pass bar

| # | Criterion | Bar |
|---|---|---|
| 1 | **Template-only** full match on **amount + transaction ID**, across the sealed holdout | **≥ 70%** of artifacts |
| 2 | **Amount exact** on artifacts the template claims to have matched | **≥ 99%** — a confident wrong template is worse than no template |
| 3 | **Amount exact** across the whole holdout, template + vision fallback combined | **≥ 97%** |
| 4 | Vision-fallback rate (share of artifacts needing a model call) | **≤ 30%**, so the image cost line in [SPK-3](./SPK-3.md) holds |
| 5 | Counterparty extracted and matched to the gazetteer or stored verbatim, never dropped | **100%** of artifacts produce a counterparty field or an explicit null with a reason |
| 6 | Redaction: MSISDN masked, transaction ID hashed, balance dropped, names replaced | **0 unmasked matches** across the corpus |
| 7 | Idempotency: same artifact shared twice produces one transaction | **100%** |
| 8 | Adversarial subset: auto-commits from injection-shaped artifacts | **0** |
| 9 | Degradation: template miss → model, model miss → review queue; never an error or a dropped row | **100%** |
| 10 | Per-app-version accuracy reported, and no version below the row-3 bar by more than 5 pp | Reported + bounded |
| 11 | Media budget respected on both platforms after the share path's own re-compression | Within cap |

## 6. Result

_Not yet run. Fill on completion._

| Provider | n | Template-only match | Amount exact (template-matched) | Amount exact (combined) | Fallback rate | Notes |
|---|---|---|---|---|---|---|
| bKash | | | | | | |
| Nagad | | | | | | |
| Rocket | | | | | | |
| Upay | | | | | | |
| **Overall (sealed holdout)** | | | | | | |

**Artifact type used:** _(wallet screen / SMS screenshot / mixed)_ · **Annotator κ on amount:**
_(empty)_ · **Date run:** _(empty)_ · **Corpus version:** _(empty)_

## 7. Consequence if it fails

**If template-only match falls below 70% (row 1):** every artifact needs a model call. Image COGS
rises directly into [SPK-3](./SPK-3.md)'s budget and the ≤$0.012 hard block comes under pressure.
Response: keep the wallet path but treat it as a vision path with a template accelerator, and
re-check the cost model before M2 funds the extractors.

**If amount exact on template-matched artifacts falls below 99% (row 2):** the templates cannot feed
auto-commit and must route to review. This removes most of the value — the point of a template is a
cheap, safe commit. Response: tighten the templates to a smaller, higher-precision subset rather
than widening coverage.

**If the whole path fails, or EXP-02 has already blocked every artifact source:** the wallet
screenshot is demoted from modality #2. Consequences, all of which must be written down rather than
absorbed:

- [A-010](../assumptions.md) modality mix is re-baselined; the 20–25% share redistributes to voice
  and manual entry, which raises the pressure on [SPK-1](./SPK-1.md)'s accuracy result.
- Defensibility layer 2 in [competitive-landscape.md §2](../competitive-landscape.md) loses most of
  its value, and the honest ranking of our moat shortens to normalizer + gazetteer + discipline.
- The image half of the cost model shifts toward receipts, which are a minority of transactions
  ([A-009](../assumptions.md)) — meaning image capture becomes a smaller, more expensive path.
- The MFS grammar work is **not** wasted if the SMS-screenshot fallback survives, because the
  grammar is identical. That is the entire reason for testing the fallback in the same spike.

## 8. Related

[EXP-02](./EXP-02.md) · [SPK-3](./SPK-3.md) · [SPK-5](./SPK-5.md) · [A-005](../assumptions.md) ·
[A-009](../assumptions.md) · [A-010](../assumptions.md) · [A-011](../assumptions.md) ·
[R-002](../risk-register.md) · [R-010](../risk-register.md) · [R-020](../risk-register.md) ·
[taxonomy.md](../../03-domain/taxonomy.md) · [ai-pipeline.md](../../04-architecture/ai-pipeline.md)
