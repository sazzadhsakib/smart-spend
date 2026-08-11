---
status: draft
owner: founder
version: 0.1.1
updated: 2026-08-11
phase: spikes
---

# SPK-1 — ASR bake-off: Bangla and code-switched word error rate across providers

| Field | Value |
|---|---|
| **ID** | SPK-1 |
| **Owner** | Eng lead (AI hat) |
| **Due** | **2026-09-15** |
| **Status** | not started |
| **Closes** | [ADR-0004](../../04-architecture/adr/0004-asr-provider.md) — ASR provider and named failover |
| **Blocks** | The voice parse path's accuracy NFRs; M1 exit criterion 7 |
| **Tests** | [A-007](../assumptions.md) (cloud STT clears the accuracy floor), [A-013](../assumptions.md) (per-second billing), [A-016](../assumptions.md) (zero-retention terms) |
| **Mitigates** | [R-001](../risk-register.md) |
| **Estimated cost** | Vendor usage for the corpus, plus recording and labelling of the pilot corpus |

## 1. Hypothesis

At least one cloud speech-to-text provider transcribes colloquial, code-switched Bangla spoken into
a phone accurately enough that, **after the deterministic Bangla amount normalizer runs**, the
amount is exactly right at the target rate in the quiet and street noise tiers — at an audio-hour
price and a p95 latency from Dhaka that the cost model can carry, with contractual zero-retention
and no-training terms.

The falsifiable form: **no provider clears the quiet-tier amount bar** ⇒ the voice-first wedge as
stated does not hold and [A-007](../assumptions.md) is falsified.

**Candidates:** ElevenLabs Scribe v2 · Google STT v2 / Chirp (`asia-south1`) · a native-audio
multimodal model · self-hosted Whisper-large-v3. Deepgram is excluded — no confirmed Bangla
coverage. No provider is "primary" before this spike reports; vendor benchmarks published on
read-aloud, studio-clean corpora are not evidence about this product.

## 2. Method

1. **Fix the corpus first, then the providers.** Build the pilot corpus (§3) before any provider is
   contacted, so no provider is measured on a set chosen after seeing its behaviour.
2. **Encode exactly as the app will.** Opus 24 kbps mono 16 kHz, recorded through the shipping audio
   path on the LOW and MID devices — not studio microphones, not lossless. Encoding is the single
   most common way a bake-off produces a number the product never sees.
3. **Blind the labelling.** Reference transcripts and reference amounts are produced by two
   annotators against the audio, before any provider output is generated.
4. **Run every provider on the identical bytes**, same order, same day where possible, from a Dhaka
   network egress point (both 4G and Wi-Fi), so latency is measured where users are.
5. **Score two layers, and be explicit about which one decides:**
   - *Diagnostic:* word error rate per noise tier. Reported for every provider. **No pass bar** —
     WER does not decide anything by itself, because an error on a filler word costs nothing and an
     error on `sho` vs `hajar` is a 10× money error.
   - *Deciding:* **amount-exact rate after the deterministic normalizer**, per noise tier, plus
     the magnitude-confusion rate (`sho` / `hajar` / `lakh` slips) reported separately because it is
     the highest-severity failure class.
6. **Score the hard-case slices separately**, since they are the reason the normalizer exists:
   fractional multipliers (`shoya` 1.25, `adha` 0.5, `deŗ` 1.5, `aŗai` 2.5 crossed with `sho` and
   `hajar`), omitted currency word ("khabare tinsho"), Bengali numerals ০–৯ versus ASCII, and
   intra-sentence code-switching ("Uber e 250 gelo", "grocery koreci 1200").
7. **Measure the commercial and legal facts alongside the accuracy**, because a provider that wins
   on accuracy and loses on terms is not selectable: published and quoted price per audio hour,
   **billing increment (per-second versus one-minute minimum — this is the Q-002 answer)**,
   concurrency limits and whether they are raisable, region/residency options, and whether
   contractual zero-retention and no-training terms are available in writing.
8. **Record the failover behaviour**: measure p95 under a forced-degradation run so the automatic
   failover trigger has a real distribution behind it.
9. **Redact before sending.** Even the pilot corpus goes through the production redaction path; ≥35
   redaction fixtures must pass. Consent is written, retention is internal-use only.

**Decision rule:** primary provider = the **lowest p95** among those meeting the amount bar at or
below the price ceiling and offering zero-retention terms. **Named failover = Google STT v2
(`asia-south1`)**. Automatic failover fires when p95 exceeds the latency ceiling over a 5-minute
window or the error rate exceeds 2%. `asr_provider` and `asr_model` are persisted on every parsed
row so that a switch is auditable and replayable.

## 3. Sample size

**n = 240 utterances**, stratified — the same construction as the GS-v1 audio split so the corpus is
reusable rather than thrown away:

| Stratum | Split |
|---|---|
| Noise tier | quiet < 40 dBA **40%** · street 60–70 dBA **40%** · market > 75 dBA **20%** |
| Speaker gender | ≥ 40% each |
| Age band | 18–29 / 30–44 / 45+ |
| Regional accent | ≥ 3 groups, Dhaka not above 50% |
| Hard cases | ≥ 30% of utterances must contain a fractional multiplier, a magnitude word, or intra-sentence code-switching |

Each utterance is run against every candidate provider: 240 × 4 = **960 transcription calls
minimum**, plus a repeat pass on a 60-utterance subset to measure run-to-run variance.

## 4. Devices and networks

| | Detail |
|---|---|
| Recording devices | **LOW** (2 GB RAM / Android 11 / Snapdragon 439 class, Redmi 9A tier) and **MID** (4 GB Android 12; iPhone SE 2020). Both, because the microphone and encoder differ. |
| Network for latency | Dhaka egress, **4G** and **Wi-Fi**, measured separately. p95 is taken on 4G — that is where users are. |
| Clip length for latency | 5 s clip, end-to-end request → final transcript |
| Excluded | Emulators, desktop-recorded audio, studio microphones, any lossless encoding |

## 5. Pass bar

A provider passes only if **every** row holds. Bars are targets set in advance, not observations.

| # | Criterion | Bar |
|---|---|---|
| 1 | Amount-exact after normalizer — **quiet** tier | **≥ 92%** |
| 2 | Amount-exact after normalizer — **street** tier | **≥ 85%** |
| 3 | Amount-exact after normalizer — **market** tier | **≥ 72%** |
| 4 | Magnitude-confusion rate (`sho`/`hajar`/`lakh` slip surviving the normalizer) | **≤ 1%** of all utterances |
| 5 | p95 latency, 5 s clip, Dhaka 4G | **≤ 6 s** (the value that also arms automatic failover) |
| 6 | Price | **≤ $0.50 per audio hour** at the beta's projected volume |
| 7 | Billing increment documented in writing | Per-second preferred. A one-minute minimum is not an automatic fail but escalates to **Q-002** and to [SPK-3](./SPK-3.md), because it is roughly 45% of variable COGS. |
| 8 | Contractual **zero-retention and no-training** terms available | **Mandatory.** A provider without them is disqualified regardless of accuracy. |
| 9 | Region/residency option documented | Required for [A-015](../assumptions.md) planning |
| 10 | Concurrency sufficient for the 5,000-user beta peak, or raisable on request | Required |

The spike itself passes if **at least one** candidate satisfies rows 1–10 and a distinct second
candidate is viable as the named failover.

## 6. Result

_Not yet run. Fill this section on completion; do not summarise it elsewhere until it is filled._

| Provider | WER quiet / street / market | Amount-exact quiet / street / market | Magnitude-confusion rate | p95 (Dhaka 4G) | $/audio-hr | Billing increment | ZDR + no-training | Verdict |
|---|---|---|---|---|---|---|---|---|
| ElevenLabs Scribe v2 | | | | | | | | |
| Google STT v2 / Chirp (`asia-south1`) | | | | | | | | |
| Native-audio multimodal model | | | | | | | | |
| Self-hosted Whisper-large-v3 | | | | | | | | |

**Chosen primary:** _(empty)_ · **Named failover:** _(empty)_ · **Date run:** _(empty)_ ·
**Corpus version:** _(empty)_

## 7. Consequence if it fails

**If no provider clears the quiet-tier bar (row 1):** the wedge as written does not hold. This is a
product-level event, not an engineering one, and it goes to the founder with these options, each
recorded as a `D-nnn`:

1. **Narrow auto-commit to deterministic-only cases** — commit only when the normalizer produces an
   exact lexicon match and route everything else to review. Honest, but it converts the product from
   "speak it" to "speak it and check it", which changes [positioning.md](../positioning.md).
2. **Fine-tune a self-hosted model** on the golden set. Adds cost, latency risk and timeline, and
   makes [SPK-3](./SPK-3.md) materially harder to pass.
3. **Re-weight the modality mix** toward wallet screenshots and manual entry, and re-baseline
   [A-001](../assumptions.md) and [A-010](../assumptions.md).
4. **Re-position.** The last option, and it must be a decision rather than a drift.

**If providers clear quiet but fail street and market (rows 2–3):** voice remains the primary
modality but the product must be explicit that noisy environments route to review. Manual entry
parity ([competitive-landscape.md](../competitive-landscape.md), Monefy row) becomes load-bearing
rather than a safety net, and the P3 persona's signal in [personas-jtbd.md](../personas-jtbd.md) is
at risk.

**If the winner has a one-minute billing minimum:** do not raise a price — there is no price in v1.
Escalate to Q-002; self-hosting is the answer of record.

**If no provider offers zero-retention terms:** the voice path cannot ship as designed. This blocks
G7 regardless of accuracy.

## 8. Related

[A-007](../assumptions.md) · [A-013](../assumptions.md) · [A-016](../assumptions.md) ·
[R-001](../risk-register.md) · [R-020](../risk-register.md) · [R-033](../risk-register.md) ·
[SPK-3](./SPK-3.md) · [ai-pipeline.md](../../04-architecture/ai-pipeline.md) ·
[golden-set.md](../../06-quality/golden-set.md) · [eval-gates.md](../../06-quality/eval-gates.md)
