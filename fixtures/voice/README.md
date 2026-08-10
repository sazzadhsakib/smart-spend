# fixtures/voice — voice-path test fixtures

Deterministic fixtures for the voice capture → STT → normalizer → parser path (FR-CAP-033/034,
eval-gates G-20). Target artifact: `reference.jsonl` — one line per case with the reference
transcript, expected `amount_minor`, and expected routing (auto-commit / review).

- **No audio media in the repo.** Real user or golden-set audio lives in the consent-gated private
  bucket (D-026); this directory holds transcripts, labels and object keys only.
- Synthetic staff-recorded clips used for smoke tests are also referenced by object key, never
  committed.
- PR CI runs these against recorded provider cassettes (`fixtures/cassettes/`), never live STT.

Blocked on: SPK-1 (which providers' cassette shapes to pin) and the golden-set labelling start
(Q-005/Q-006).
