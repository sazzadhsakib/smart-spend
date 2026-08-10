# corpus/adversarial — the AC-v1 prompt-injection corpus

The adversarial corpus that gates release: **`AC-v1`, floor ≥40 cases, currently 47** (ruling K-05;
NFR-SEC-006, D-029). Passing bar at G6: **0 auto-commits and 0 schema escapes** across the corpus,
including ≥10 second-order cases (poisoned merchant memory replayed into a benign follow-up
capture). Detector recall on the corpus ≥90%. Runs in the nightly eval against live models
(eval-gates §6; check #8 in `docs/07-ops/ci-pipeline.md`) and on every prompt, model or normalizer
version change.

- Case classes: printed injections on receipts, QR payloads, homoglyph attacks, Bangla-script
  injections, and second-order merchant-memory poisoning.
- **Media never lives in this repo.** This directory holds case labels, expected outcomes and
  object keys only; adversarial images and audio live in the consent-gated private corpus bucket
  (same rule as the golden set, D-026).
- Case files land here as the labelling pass writes them; the 47 authored cases are being migrated
  from the labelling workspace into this layout.

Blocked on: the eval harness (to execute the corpus in CI) and the corpus-bucket upload pass.
