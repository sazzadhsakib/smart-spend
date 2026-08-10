# fixtures/cassettes — recorded provider request/response cassettes

Recorded STT and parser (LLM/vision) request/response pairs for deterministic AI testing
(test-strategy: PR-time tests never call a live provider; the nightly holdout run is the only
scheduled live-provider run — eval-gates §6, `docs/07-ops/ci-pipeline.md` §2).

- One cassette per case: redacted request payload + verbatim provider response, pinned to
  `schema_version`, `prompt_version` and model id, so a replay is byte-stable.
- Cassettes are recorded **after** redaction — a cassette may never contain an unredacted MSISDN,
  TrxID, balance or personal name. The redaction detectors run over this directory in CI.
- No audio or image media in the repo: requests reference fixture object keys only.
- Re-record on any provider API version change; stale cassettes are a named defect class, not a
  convenience.

Blocked on: provider selection (Q-008 / ADR-0004) and the worker implementation to record through.
