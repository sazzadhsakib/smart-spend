---
status: draft
owner: founder
version: 0.2.0
updated: 2026-08-10
phase: 3-architecture
---

# ADR-0005 — Parser model and escalation policy

| | |
|---|---|
| **Status** | **Proposed** |
| Deciders | founder |
| Related | [ADR-0004](./0004-asr-provider.md), [`../ai-pipeline.md`](../ai-pipeline.md) §7 |

## Context

The parser turns a transcript or an image into a validated extraction object. It must:

- Read Bangla script, Bengali numerals, Romanized Bangla and English, often in one utterance.
- Read printed thermal receipts, MFS confirmation screenshots and (later) handwritten slips.
- Emit output that is machine-checkable — a strict schema plus **machine-anchorable evidence spans**,
  so a claim can be verified against its source rather than trusted.
- Cost **≤$0.012 per capture hard block, ≤$0.006 target**, in a market where the whole product must
  eventually be affordable at a few hundred taka a month.
- Fail bounded. A capture may not consume unbounded money or unbounded time.

The traffic is strongly bimodal: most captures are a clean sentence or a clean wallet screenshot with
one obvious amount; a minority are crumpled, blurred, multi-total or ambiguous. Paying frontier-model
prices for the easy 85% is the single largest avoidable cost in the system.

## Options considered

| Option | For | Against |
|---|---|---|
| **Single frontier model for everything** | Simplest; one prompt, one eval, best accuracy per capture | Cost is ~4–6× the two-tier design on the easy majority. Blows the per-capture budget before any other line is counted |
| **Single cheap model for everything** | Cheapest; predictable | The hard tail is exactly where wrong amounts come from, and a wrong amount is the failure that destroys trust permanently. No escalation means the tail routes to review, raising the review burden and cutting auto-commit below the 70% gate |
| **Two-tier: cheap first, escalate on a predicate** | Cheap model absorbs the easy majority; the expensive model sees only what the predicate flags; cost and latency are both bounded | Two prompts, two evals, an escalation predicate that must itself be calibrated, and a bound that must be enforced or costs run away |
| **Open-weights VLM, self-hosted** | No per-token cost; no vendor egress | Bangla-script vision quality is the open question and the eval cost to answer it is large; GPU ops for a solo founder; loses structured-output enforcement and the refusal signal |
| **Gemini as the parser** (already a candidate transcriber) | One fewer vendor if it also wins ADR-0004 | Doubles the prompt-injection surface across two request shapes and two eval matrices for a marginal gain. Rejected on structure, not quality |

## Decision

**Two-tier Claude parser, escalating on an explicit predicate, with a hard bound.**

| | Tier A | Tier B |
|---|---|---|
| Model | `claude-haiku-4-5` | `claude-sonnet-5` |
| Price | $1 / $5 per MTok `<TBD-Q-002>` | $3 / $15 per MTok (introductory $2 / $10 through 2026-08-31) `<TBD-Q-002>` — to be recorded in `docs/07-ops/pricing-snapshot.md` with dated citations |
| Traffic | ~85% | escalations only — assumed ~15%; target ≤ 0.15, fail-band > 0.18 (K-16) |
| Image | 1568 px (~1 600 image tokens) | full-res original up to 2576 px (up to ~4 784 image tokens) |
| Thinking | **omitted** — Haiku 4.5 has no adaptive thinking and rejects `output_config.effort` | `thinking: {type:"adaptive"}` + `effort: "medium"` |
| `max_tokens` | 1024 | **4096** — on Sonnet 5 this caps thinking **plus** text together |

Fixed for both tiers: structured output via `output_config.format` against
`extraction-1.2.0`; **no tools** (the array is absent, not empty); no prefill; no sampling parameters;
SDK `max_retries: 0` because the worker owns retry.

**Escalation predicate** — the exact boolean, restated from
[`../ai-pipeline.md`](../ai-pipeline.md) §7.2:

```
escalate := amount IS NULL  OR  p_amount < T_amount  OR  p_currency < T_currency
         OR overall < T_overall  OR  schema_validation_failed
         OR multiple_total_candidates
         OR (kind = 'receipt_image' AND occurred_at IS NULL)
         OR normalizer_disagrees  OR  injection_flags > 0
```

`T_*` are **derived from a target precision on the sealed holdout**, never hand-picked, and are
written to `app_config` by the nightly calibration job.

**Bound: at most one escalation and at most one retry per tier.** Retry only for transport failures —
never for a low-confidence result, never for a schema failure that has already escalated, never after
`stop_reason: "refusal"`. Exhausting the bound routes to `needs_review` with the evidence attached.
Nothing is silently dropped.

Model ids, prompt templates and thresholds live in `app_config` / `prompt_versions`, never in the
binary, so a model swap is a config change.

## Consequences

**Positive**

- Cost per capture is bounded by construction: worst case is Tier A + Tier A retry + Tier B + Tier B
  retry, and the escalation rate is a measured, tunable number rather than an emergent one.
- Latency is bounded the same way.
- Every attempt is retained in `extraction_result`, so a capture can be replayed against a new prompt
  version and diffed — regressions are attributable to a `model_id` plus a `prompt_version`.
- `refused` is a first-class outcome rather than an exception.

**Negative / accepted**

- Two prompts to maintain and two eval baselines to hold.
- Escalation rate is a live cost driver: 15% → 8% is worth ~$0.0013 per capture `<TBD-SPK-3>`, and
  it is driven by normalizer coverage and calibration quality rather than by prompt tweaking.
- Two API surface differences must be honoured rather than assumed away: **Haiku 4.5 rejects
  `effort` and adaptive thinking**, and **Sonnet 5's `max_tokens` covers thinking as well as text**.
  Both are easy to get wrong from memory and both fail loudly only in production.
- Tier B output tokens including thinking are the least certain line in the cost model
  (`<TBD-SPK-3>`).
- Vendor concentration: Anthropic for parsing, a separate vendor for STT. Accepted deliberately — one
  hardened parser request shape is worth more than vendor diversity on the injection-exposed
  component.

**Neutral**

- The prompt-caching floor differs by model (4 096 tokens on Haiku 4.5, 1 024 on Sonnet 5), which
  makes a *larger* Tier A prefix cheaper than a small one. Treated as a cost lever in
  [`../ai-pipeline.md`](../ai-pipeline.md) §10.4, not as a constraint.

## Evidence needed

| # | Evidence | When |
|---|---|---|
| E1 | Measured escalation rate on the GS-v1 dev split; target ≤ 0.15, fail-band > 0.18 (K-16) | M2 |
| E2 | Measured Tier B output tokens including thinking, and $/capture end to end | SPK-3 |
| E3 | Accuracy gate on the sealed holdout: amount exact-match ≥97%, currency ≥99%, category top-1 ≥85% | M2 |
| E4 | Auto-commit ≥70% at wrong-amount ≤1% | M2 |
| E5 | Adversarial corpus `AC-v1` (floor ≥40 cases, currently 47 — K-05): **0 auto-commits, 0 schema escapes** | M2 |
| E6 | Confirmed behaviour under `stop_reason: "refusal"` end to end, including a null `stop_details` | M1 |
