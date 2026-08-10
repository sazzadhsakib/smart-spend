---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 3-architecture
---

# ADR-0004 — ASR provider for Bangla / code-switched speech

| | |
|---|---|
| **Status** | **OPEN.** No primary is chosen. Decide by **2026-09-15** |
| Deciders | founder |
| Closed by | **SPK-1** — ASR bake-off on the GS-v1 audio slice |
| Open questions | Q-002 (billing granularity) |
| Related | [ADR-0002](./0002-hybrid-offline-capture.md), [ADR-0008](./0008-media-residency-retention.md), [`../ai-pipeline.md`](../ai-pipeline.md) §3 |

## Context

Voice is the majority modality (planning assumption: 60% of captures). The transcript is the input to
both the parser and the deterministic normalizer, so transcription quality sets the ceiling on
everything downstream: if the number is lost in the transcript, no model and no validator can recover
it.

The workload is specific and unfriendly:

- 12-second utterances, spoken at conversational speed.
- Heavy intra-sentence code-switching between Bangla and English — "chal ar dim, dedh hajar",
  "Uber e gelam, three fifty".
- Regional variation: Sylheti and Chittagonian are not optional coverage in this market.
- Market, street and vehicle noise as the normal recording environment.
- The one token that must survive is a number, often expressed as a scale-word idiom
  (দেড়, সাড়ে, আড়াই) rather than as digits.

**Vendor benchmarks do not describe this workload.** Published Bangla WER is typically measured on
read-aloud corpora — FLEURS, Common Voice — where a speaker reads a prepared sentence into a quiet
microphone in one language. A number from that setting is evidence that a provider supports Bangla at
all. Choosing a primary from it would be choosing on the basis of a different task.

Cloud STT is the canonical path in v1, unconditionally (on-device `bn-BD` is weak-to-absent and
collapses code-switching into a single locale). On-device ASR is a cost spike only and cannot gate
release.

## Options considered

| Option | Standing | Notes |
|---|---|---|
| **ElevenLabs Scribe** | Candidate | Broadest reported low-resource coverage; no forced single-language decode, which matters for code-switching. Bangla accuracy on our workload unmeasured `<TBD-SPK-1>` |
| **Google STT v2 (Chirp, `bn-BD`, asia-south1)** | Candidate **and named failover** | A real `bn-BD` locale and a region we would plausibly pin to. Reported weaker on intra-sentence English. Chosen as failover because of operational maturity and region fit, independently of whether it wins the bake-off |
| **Gemini native audio** | Candidate, **transcriber only** | Reported strongest on code-switch. Restricted to transcription for a structural reason: the parser is the injection-exposed component, and keeping it single-vendor with one hardened request shape is worth more than a marginal transcription gain |
| **Self-hosted Whisper large-v3** | Degraded path only | Cost floor and the answer if per-second billing cannot be procured. Poor Bangla WER and a known tendency to hallucinate on short clips — the two worst properties for this workload |
| **Deepgram** | **Excluded** | No confirmed production Bangla. Excluded rather than ranked |
| **Two providers in parallel, take the better** | Rejected | Doubles cost and doubles PII egress for an accuracy gain that a single failover already approximates |

## Decision

**Deferred to SPK-1. No primary is chosen, and none is implied by the ordering above.**

What *is* decided now:

1. **The candidate set is closed**: Scribe, Google STT v2 Chirp, Gemini native audio, self-hosted
   Whisper large-v3. Deepgram is excluded.
2. **The named failover is Google STT v2**, regardless of which candidate wins the primary slot.
3. **All providers sit behind one port** with a fixed output contract (transcript, per-token
   confidences, language tags, provider, duration). Swapping providers changes configuration, not
   code. See [`../ai-pipeline.md`](../ai-pipeline.md) §3.5.
4. **The primary lives in `app_config`**, so it can be changed without an app release and A/B'd by
   cohort.
5. **The decision metric is `amount_exact_match` after the normalizer, not WER.** A transcript with
   30% WER that still yields the right numeral is a better transcript for this product.

### Ranked decision criteria for SPK-1

1. `amount_exact_match` on the GS-v1 audio slice, after N1–N7.
2. WER and CER reported **separately** for Bangla-only, code-switched, English-only, Sylheti and
   Chittagonian. A blended figure hides the failure that matters.
3. **Numeral recall** — fraction of clips yielding any numeral at all. Target ≥95%; below that the
   second path is unavailable and auto-commit is structurally impossible.
4. p95 latency for a 12 s clip.
5. Cost per capture under **both** billing regimes (per-second and one-minute-minimum).
6. **Hard gate, not a score:** zero-retention endpoint, written no-training commitment, DPA with SCCs,
   named subprocessor list with change notice. A provider without these is not ranked; it is removed.
7. Region availability consistent with ADR-0008.

## Consequences

**Positive**

- The provider port makes this decision reversible for the cost of a config change, which is the
  right posture for a market where measured evidence does not yet exist.
- The failover is named now, so the failure path is designed before the primary is known.

**Negative / accepted**

- ADR-0003 and ADR-0004 are both open into September. Neither blocks the other, but both block G3.
- Building and labelling the 240-clip audio slice of GS-v1 is a prerequisite and is on the critical
  path.
- Until SPK-1 closes, the cost model carries an unverified STT price and an unverified billing
  granularity, and the STT line is ~31% of variable COGS under the pessimistic regime.

**Neutral**

- If every candidate fails the amount-accuracy floor, that is a **product** finding, not a vendor
  finding: it says voice capture cannot be the primary modality in v1 and the image and manual paths
  carry the product. That outcome must be reported as loudly as a win.

## Evidence needed

| # | Evidence | When |
|---|---|---|
| E1 | GS-v1 audio slice: ≥240 clips, dual-annotated, κ ≥0.95 on amount, sealed 30% holdout | before SPK-1 |
| E2 | Per-provider `amount_exact_match`, WER/CER per slice, numeral recall, p95 latency | 2026-09-15 |
| E3 | Per-provider cost per capture under both billing regimes | 2026-09-15 |
| E4 | ZDR / DPA / no-training status per provider, dated, in `../../07-ops/dpa-status.md` | 2026-09-15 |
| E5 | Failover round-trip verified end to end: primary fails → Google STT v2 → transcript stored with the correct `transcript_provider` | M2 |
