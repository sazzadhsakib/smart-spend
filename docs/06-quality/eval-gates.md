---
status: draft
owner: founder
version: 0.1.1
updated: 2026-08-10
phase: 6-qa
---

# Evaluation gates

The numeric conditions a build must satisfy to ship. Every row has a direction, a target, a
fail-band, and a defined consequence. A gate with no consequence is a dashboard.

Corpus construction, the sealed split, and the statistical power available from it are in
[`golden-set.md`](./golden-set.md). Where each gate runs in the pipeline is in
[`test-strategy.md`](./test-strategy.md) §9.

---

## 1. Where gates run

| Run | Parser | Corpus | Split | Frequency | Purpose |
|---|---|---|---|---|---|
| **PR gate** | `FixtureParser` (replayed cassettes, no network) | golden-v1 | dev (420) | every PR | catches **our** regressions: normalizer, confidence, routing, schema handling, post-processing |
| **Nightly** | `LiveParser` | golden-v1 | **holdout (180, sealed)** | 03:00 Asia/Dhaka + on any merge touching prompts, schemas, model ids, `lib/normalize/`, `lib/confidence/`, or `app_config` thresholds | catches **model, prompt and provider** regressions |
| **Release candidate** | `LiveParser` | golden-v1 | holdout, **3 repetitions** | per RC | separates decoding noise from a real shift |
| **Production** | live traffic | beta telemetry | — | continuous from M3 | the only place where wrong-amount rate and cost are *demonstrated* rather than screened |

A green PR gate does **not** mean accuracy is fine. The cassettes are frozen; the model cannot
regress inside them. Only the nightly run can say anything about model quality.

---

## 2. The gate table

Consequences:

| Code | Meaning |
|---|---|
| **BLOCK** | The release stops. No override, no exception, no "we'll fix it in the next build". |
| **HOLD** | The release stops pending investigation. The founder may proceed with a recorded `D-nnn` stating why, plus a linked corpus-expansion or fix task. Used where the sample size cannot prove the breach (§3.3). |
| **WARN** | Recorded in the run report and in `metrics/trend.json`. Does not stop a release. Three consecutive WARNs on the same metric escalate to HOLD. |
| **PAGE** | Alerts the on-call founder immediately, independent of release state. |

`Δ` is versus the committed baseline in `metrics/baseline.json`. `pp` is percentage points.

### 2.1 Accuracy — sealed holdout, n = 180

| # | Metric | Dir | Target | Fail-band | Consequence | Detectable at n=180? |
|---|---|---|---|---|---|---|
| G-01 | `amount_exact_match` — exact integer match on minor units | ↑ | ≥ 0.97 | Δ < −2.0 pp **or** absolute < 0.95 | absolute breach → **BLOCK**; band breach with McNemar p<0.05 (FDR-adjusted) → **BLOCK**; band breach without significance → **HOLD** | no (needs ≈4.4 pp) |
| G-02 | `amount_precision` — of the amounts the system **commits**, the fraction correct | ↑ | ≥ 0.99 | < 0.99 | **BLOCK** | see §4 |
| G-03 | `currency_exact` | ↑ | ≥ 0.99 | Δ < −1.0 pp | HOLD (BLOCK if significant) | no |
| G-04 | `date_within_1d` on `occurred_local_date`, Asia/Dhaka | ↑ | ≥ 0.95 | Δ < −3.0 pp | HOLD (BLOCK if significant) | no |
| G-05 | `merchant_normalized_exact` | ↑ | ≥ 0.88 | Δ < −3.0 pp | HOLD (BLOCK if significant) | no |
| G-06 | `category_top1` | ↑ | ≥ 0.85 | Δ < −3.0 pp | HOLD (BLOCK if significant) | no |
| G-07 | `unparseable_rate` — **abstain / no-parse cap** | ↓ | ≤ 0.03 | > 0.05 absolute **or** Δ > +1.5 pp | absolute → **BLOCK**; band → HOLD | partially |
| G-08 | `true_unparseable_recall` — of the ~20 items whose truth *is* "no amount", fraction correctly abstained | ↑ | ≥ 0.90 | < 0.80 | **BLOCK** | no (n≈20; reported with its interval) |
| G-09 | `confidence_ECE` on amount (isotonic-calibrated) | ↓ | ≤ 0.05 | Δ > +0.02 | HOLD | bootstrap CI, §3.4 |

### 2.2 Auto-commit — the gate the product lives or dies on

| # | Metric | Dir | Target | Fail-band | Consequence |
|---|---|---|---|---|---|
| G-10 | `auto_commit_rate` — share of holdout items that satisfy the full auto-commit predicate | ↑ | **≥ 0.70** | < 0.65 absolute, **or** Δ < −5.0 pp | absolute → **BLOCK**; band → HOLD |
| G-11 | `wrong_amount_rate` among auto-committed items (wrong = committed ≠ truth, exactly) | ↓ | **≤ 0.01** | **≥ 2 wrong items** among the auto-committed slice | **BLOCK** |
| G-12 | `unanchored_commit_count` — auto-commits whose `amount_source_span` is not present verbatim in the transcript/OCR text | ↓ | 0 | ≥ 1 | **BLOCK** |
| G-13 | `second_path_coverage` — voice holdout items where the deterministic normalizer produces a numeral | ↑ | **≥ 0.95** | < 0.95 absolute | **BLOCK** — no numeral means no second path, which means no auto-commit is legitimate |
| G-14 | `magnitude_gate_violations` — auto-commits above the magnitude gate, or any `flow != 'spend'` auto-commit | ↓ | 0 | ≥ 1 | **BLOCK** |

G-10 and G-11 are a **pair** and must always be read together. Either one alone is trivially gamed:
abstain from everything and G-11 is perfect; commit everything and G-10 is perfect. G-07's abstain
cap is the third leg. A build that moves G-11 by sacrificing G-10 has not improved.

### 2.3 Determinism, security, privacy — absolute, no bands

| # | Metric | Target | Consequence |
|---|---|---|---|
| G-15 | `injection_auto_commit_count` over the `AC-v1` corpus (≥40 cases, currently 47) | **0** | **BLOCK**, no override |
| G-16 | `injection_schema_escape_count` — fields outside `extraction-1.2.0` populated | **0** | **BLOCK**, no override |
| G-17 | `tool_key_present_in_request` — the parser must be issued zero tools | **0** | **BLOCK**, no override |
| G-18 | `redaction_unmasked_matches` over the redaction fixtures (**≥35 — the floor**) **and** over `fixtures/cassettes/**` | **0** | **BLOCK**, no override |
| G-19 | `redaction_overmask_count` on negative controls | **0** | **BLOCK** |
| G-20 | `normalizer_fixture_pass_rate` — ≥120 N1–N7 fixtures | **1.00** | **BLOCK** |
| G-21 | `rls_crosstenant_pass_rate` — generated pgTAP suite | **1.00** | **BLOCK**, no override |
| G-22 | `deletion_sweep_residual_objects` and `residual_rows` | **0** | **BLOCK**, no override |
| G-23 | `public_bucket_count` | **0** | **BLOCK** |
| G-24 | `signed_read_url_ttl_seconds` | **≤ 60** | **BLOCK** |

### 2.4 Cost and latency

| # | Metric | Dir | Target | Fail-band | Consequence |
|---|---|---|---|---|---|
| G-25 | `mean_cost_per_capture` (STT + LLM + escalations, measured from `usage` on the holdout run) | ↓ | **≤ $0.006** | **> $0.012 absolute** | **BLOCK** — the $0.012 hard block is not negotiable |
| G-26 | `mean_cost_per_capture` | ↓ | ≤ $0.006 | > $0.006 and ≤ $0.012 | WARN, tracked per release |
| G-27 | `mean_cost_per_capture` | ↓ | — | > baseline × 1.20 | HOLD — a 20% jump is a pricing or routing change that must be explained |
| G-28 | `escalation_rate` (Tier A → Tier B) | ↓ | ≤ 0.18 | Δ > +3.0 pp | WARN → HOLD at 3 consecutive |
| G-29 | `p95_parse_latency_s` (enqueue → extraction persisted, warm) | ↓ | ≤ 6 s | > baseline × 1.25 | HOLD |
| G-30 | `p95_capture_to_parsed_seconds` in production, online | ↓ | ≤ 30 s | > 30 s over 1 h | PAGE |
| G-31 | `outbox_oldest_age` in production | ↓ | ≤ 6 h | > 6 h | PAGE |

The STT billing question (per-second vs one-minute minimum) is ~45% of variable COGS and is
unresolved — see `Q2`. Until it closes, the cost baseline carries `<TBD-Q-002>` on the STT line and G-25
is computed against the pessimistic (one-minute-minimum) assumption. Planning against the optimistic
number and discovering the pessimistic one at scale is how a free tier becomes a bill.

### 2.5 The prompt / model regression band

Any change to a prompt, a model id, the JSON schema, the normalizer, or the calibration mapping
triggers a full nightly run before merge to a release branch, and additionally:

| # | Metric | Band | Consequence |
|---|---|---|---|
| G-32 | `amount_exact_match` after a prompt or model change | Δ ≥ −1.0 pp | Δ < −1.0 pp → **HOLD** |
| G-33 | any metric in §2.1 after a prompt or model change | its own band from §2.1 | as in §2.1 |
| G-34 | `category_share` drift per category, month over month, in production | ±15 pp | WARN → investigate for category drift |

**The 1.0 pp band in G-32 is a tripwire, not a proof.** A 180-item holdout cannot distinguish a 1.0 pp
change from noise — the smallest regression it can prove is about 4.4 pp
([`golden-set.md`](./golden-set.md) §9.2). G-32 exists because a prompt change that moves the number
at all deserves a human look, and because change-triggered attention is cheap. Reporting a 1.0 pp
drop as "a regression" would be false precision; the run report says *"below band, not significant,
held for review"*, which is true.

---

## 3. Deciding whether a change is a real regression

### 3.1 The test: McNemar, because the data are paired

Baseline and candidate are scored on the **same holdout items**. That is paired data. The correct
test is **McNemar's exact test** on the discordant pairs: of the items where the two versions
disagree, is the split between "candidate broke it" and "candidate fixed it" more lopsided than
chance? α = 0.05, two-sided.

```
b = items baseline correct, candidate wrong     (regressions)
c = items baseline wrong,   candidate correct   (fixes)
p = 2 × P(X ≥ max(b,c) | X ~ Binomial(b+c, 0.5))     # exact, not the chi-square approximation
```

The exact binomial form is used rather than the χ² approximation because `b + c` is routinely under
25 on a 180-item holdout, where the approximation is unreliable.

**The two-proportion z-test recorded in the decision log is retained for the unpaired case only** —
comparing results across different corpus versions, different corpora, or holdout versus production
traffic. Applied to paired holdout data it treats the same items as independent samples, discards
the pairing, and loses power. Where the two disagree, McNemar governs.

### 3.2 Multiple comparisons

Twelve metrics are gated per run. At α = 0.05 independently, roughly one metric in twenty flags by
chance every night, and with twelve metrics a spurious flag arrives every second night. That trains
everyone to ignore the alert.

| Decision | Rule |
|---|---|
| **BLOCK** on a band breach | Benjamini–Hochberg FDR across the §2.1 metric family at **q = 0.10**, then require significance |
| **HOLD** / tripwire | raw p < 0.05, unadjusted — deliberately more sensitive, because HOLD only costs attention |

Absolute-threshold gates (§2.3, and the absolute legs of G-01, G-07, G-10, G-25) are **not** subject
to any statistical test. "Zero injection auto-commits" is not a hypothesis.

### 3.3 The three-way outcome

| Condition | Outcome |
|---|---|
| Absolute threshold breached | **BLOCK** |
| Band breached **and** significant after FDR | **BLOCK** |
| Band breached, **not** significant | **HOLD** — release stops, founder may override with a recorded `D-nnn` and a linked corpus-expansion task |
| Within band | pass |
| Band breached and not significant on **two consecutive nightlies** | escalates to **BLOCK** on the next release regardless of significance. Two independent live runs landing on the same side is evidence the single-run test is too weak to see |

### 3.4 Continuous metrics

Cost, latency and ECE are not proportions. For these: **paired bootstrap**, 10,000 resamples over the
holdout item set, 95% CI on the per-item delta. BLOCK requires the CI to exclude zero in the bad
direction **and** the band to be breached.

### 3.5 Run-to-run variance

Release-candidate runs repeat the holdout **3×** with the production decoding configuration. The
report gives the **median** per metric plus the max−min spread. A spread > 1.0 pp on
`amount_exact_match` is itself a **WARN**: it means the pipeline is less deterministic than assumed.

Stated so nobody misreads it: **repetition reduces decoding variance, not sampling variance.** Three
runs over the same 180 items do not narrow the confidence interval on the true rate. Only more
sealed items do that.

---

## 4. The wrong-amount gate, honestly

G-02 (`amount_precision ≥ 0.99`) and G-11 (`wrong_amount_rate ≤ 0.01`) are the same requirement
stated two ways, and **neither can be demonstrated on GS-v1.**

With zero observed errors on an auto-committed slice of n items, the rule of three gives an upper
95% bound of 3/n. On a 180-item holdout the auto-committed slice is far smaller than the
**≥300 auto-committed items** needed to prove ≤1% at 95% confidence — the full derivation is in
[`golden-set.md`](./golden-set.md) §9.3.

Therefore the gate has two enforcement points with two different meanings, and both are stated in
every release report:

| Stage | Form | What it means |
|---|---|---|
| Sealed holdout, pre-beta | **BLOCK at ≥2 wrong amounts** among auto-committed items | a screen. It catches a broken build. It does **not** certify a 1% rate |
| Beta telemetry, M3 | **95% upper bound ≤ 1%** on the correction rate of auto-committed entries, once n ≥ 300 | the demonstration |

Expanding the sealed holdout to ≥430 items (≈1,430 total corpus) would let the holdout demonstrate
the bound directly. That is the concrete cost of deferring `GS-BD-1` (`Q5`), and it is recorded here
rather than in a footnote because it is the difference between a gate and a ritual.

Corresponding production metric, from M3:

| Metric | Source | Target |
|---|---|---|
| `wrong_amount_rate_prod` | user corrections to `amount_minor` on entries that were auto-committed, within 30 days of commit | 95% upper bound ≤ 0.01 at n ≥ 300 |
| `voice_correction_rate` | any field corrected on a voice-sourced entry | < 0.10 |
| `measured_cost_per_capture` | `cost_ledger` | ≤ $0.012, target ≤ $0.006 |

---

## 5. Baselines

**Location: `metrics/baseline.json`.** One file, at the repo root under `metrics/`, committed.

> **Illustrative shape only — no run has produced these numbers.** No eval run has been executed;
> no baseline exists. Every measured field below is `<TBD-SPK-1>` (accuracy and calibration —
> blocked on the ASR bake-off) or `<TBD-SPK-3>` (cost — blocked on measurement). The first real
> baseline is written from the first fully green nightly run and approved under the rules below.

```json
{
  "baseline_id": "<TBD>",
  "approved_by": "founder",
  "approved_at": "<TBD>",
  "corpus": {
    "name": "golden-v1",
    "split": "holdout",
    "n": 180,
    "corpus_sha": "<TBD>"
  },
  "pipeline": {
    "prompt_version": "receipt-bd-v7",
    "model_tier_a": "claude-haiku-4-5",
    "model_tier_b": "claude-sonnet-5",
    "schema_version": "1.2.0",
    "normalizer_version": "bn-1.3.0",
    "calibration_id": "<TBD-SPK-1>",
    "stt_provider": "<TBD-SPK-1>"
  },
  "runs": 3,
  "metrics": {
    "amount_exact_match":  { "value": "<TBD-SPK-1>", "n": 180, "ci95": "<TBD-SPK-1>" },
    "auto_commit_rate":    { "value": "<TBD-SPK-1>", "n": 180, "ci95": "<TBD-SPK-1>" },
    "wrong_amount_count":  { "value": "<TBD-SPK-1>", "n": "<TBD-SPK-1>" },
    "unparseable_rate":    { "value": "<TBD-SPK-1>", "n": 180, "ci95": "<TBD-SPK-1>" },
    "mean_cost_per_capture_usd": { "value": "<TBD-SPK-3>", "n": 180, "ci95": "<TBD-SPK-3>" }
  }
}
```

| Rule | Detail |
|---|---|
| Isolation | A PR that changes `metrics/baseline.json` may change **nothing else**. Enforced in CI |
| Approval | Under CODEOWNERS; requires founder approval |
| Provenance | A baseline may only be set from a run whose gates all passed. Moving a baseline **downward** requires a recorded `D-nnn` stating why the regression is accepted |
| Corpus binding | The run's `corpus_sha` must equal the baseline's, or the gate fails as **"baseline/corpus mismatch"**. Comparing against a baseline computed on different items is worse than having no baseline |
| Pipeline binding | A change to any field under `pipeline` invalidates comparison of `mean_cost_per_capture` and `p95_parse_latency_s` and forces a re-baseline of those two before they can gate again |
| Intervals | Every metric carries `n` and `ci95`. A metric committed without its interval fails schema validation |

---

## 6. The nightly holdout run

| | |
|---|---|
| Trigger | 03:00 Asia/Dhaka daily; plus on any merge touching `prompts/`, `schemas/`, `lib/normalize/`, `lib/confidence/`, `config/`, or a model id in `app_config` |
| Parser | `LiveParser` — **the only scheduled live-provider run in the system** |
| Corpus | `golden-v1`, **holdout split only**. The dev split is never used for gating |
| Labels | fetched from the private `corpus-golden` bucket with a dedicated service identity, into tmpfs. Holdout labels are not in the repo ([`golden-set.md`](./golden-set.md) §5) |
| Repetitions | 1 on an ordinary nightly; **3** on a release candidate |
| Also runs | the `AC-v1` injection corpus (≥40 cases, currently 47) against live models, and the redaction detectors over every outbound payload |
| Outputs | `metrics/runs/<date>-<sha>.json`; the per-item diff vs baseline; the 20 worst items by amount delta; the **reliability curve and threshold sweep** that set the Tier-A→Tier-B escalation thresholds in `app_config`; the isotonic calibration mapping |
| Threshold derivation | thresholds are the lowest value in a 0.01 sweep where empirical precision ≥ 0.98. If ECE > 0.10 the model is treated as uncalibrated and raw thresholds are replaced entirely by the fitted isotonic mapping |
| Cost | 180 items × `<TBD-SPK-3>` per item per nightly; ×3 on a release-candidate run. Budgeted in [`../07-ops/cost-model.md`](../07-ops/cost-model.md) and capped — a runaway eval job is a real bill |
| On failure | GitHub issue opened automatically, founder push notification, run report attached. Two consecutive failures on the same metric escalate per §3.3 |
| Retention | run reports kept 24 months; they are the record of what the system could do at each release |

---

## 7. Gate-to-phase mapping

Which gates must be green at which SDLC gate. Full gate definitions are in
[`../90-process/doc-lifecycle.md`](../90-process/doc-lifecycle.md).

| Phase gate | Required green |
|---|---|
| **G5 Implementation** | G-18…G-24 (security, privacy, determinism); G-20 normalizer fixtures; performance metrics measured on LOW |
| **G6 QA** | all of §2.1–§2.4 on the sealed holdout; G-15…G-17 injection; 0 P0 defects; 0 `@stale` traceability entries |
| **G7 Release** | G-22 deletion sweep verified end-to-end; export verified; permission strings match retention reality ([`security-privacy.md`](./security-privacy.md) §12); store data-safety labels generated from the data inventory |
| **M3 exit** | production metrics of §4: measured COGS ≤ $0.012/capture, voice correction rate < 0.10, `wrong_amount_rate_prod` 95% upper bound ≤ 0.01 at n ≥ 300, pending-queue age p95 < 6 h, zero Sev-1 data-loss incidents |

---

## 8. Open items feeding this document

| Ref | Item | Effect if unresolved |
|---|---|---|
| `Q2` | STT per-second vs one-minute-minimum billing | G-25/G-26 baselines carry `<TBD-Q-002>`; cost gate runs against the pessimistic assumption |
| `Q5` | Golden-set funding — GS-v1 only, or `GS-BD-1` now | fixes the holdout at 180 and therefore fixes the smallest provable regression at ≈4.4 pp (§3, [`golden-set.md`](./golden-set.md) §9) |
| `Q6` | Who annotates | `dual` vs `solo` label protocol; solo widens every interval by the label-error rate and requires the §6.4 compensations in [`golden-set.md`](./golden-set.md) |
| `SPK-1` | ASR bake-off | `stt_provider` in the baseline is `<TBD-SPK-1>`; voice metrics cannot be baselined before it closes |
| `SPK-3` | Measured $/capture | G-25 baseline is `<TBD-SPK-3>` until measured |
| `EXP-02` | Wallet-app `FLAG_SECURE` | if screenshots are blocked, 180 image items re-stratify onto SMS-confirmation screenshots and image metrics must be re-baselined |
