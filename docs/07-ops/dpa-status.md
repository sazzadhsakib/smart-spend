---
status: stub
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: architecture
---

# Vendor DPA / ZDR status

The per-vendor record of Data Processing Agreement, zero-data-retention posture, and written
no-training commitment. **This is a hard gate, not bookkeeping:** per
[security-privacy.md §4.1](../06-quality/security-privacy.md), `app_config.ai_providers[*].dpa_status`
must equal `signed` before **any** real user audio, image or extracted text reaches that vendor. A
vendor without ZDR plus a written no-training commitment is disqualified regardless of accuracy
(D-028; glossary "ZDR"). Changes to a vendor's retention posture re-open D-028.

## Status table (no vendor is cleared yet)

| Vendor | Role | DPA status | ZDR endpoint | No-training commitment | Subprocessor list reviewed | Data region | Evidence (doc/link, date) |
|---|---|---|---|---|---|---|---|
| STT provider (Q-008 winner) | speech-to-text | **not_started** | unverified | unverified | no | <TBD-Q-003> | — |
| STT failover (second provider) | speech-to-text | **not_started** | unverified | unverified | no | <TBD-Q-003> | — |
| LLM/vision provider | parsing | **not_started** | unverified | unverified | no | <TBD-Q-003> | — |
| SMS aggregator (Q-009) | OTP delivery | **not_started** | n/a | n/a | no | BD | — |

`dpa_status` values: `not_started → requested → in_review → signed`. Only `signed`, mirrored into
`app_config.ai_providers[*].dpa_status`, opens the pipeline for that vendor; CI/staging use
synthetic fixtures and cassettes and never require it.

## Outline (to be written)

1. Per-vendor evidence files (signed DPA PDFs live outside the repo; this table holds pointers).
2. Review cadence — re-verify each row at every gate G3+ and on any vendor terms change.
3. The `app_config` sync procedure: who flips the flag, on what evidence.

**Blocked on:** Q-008 (which ASR providers), Q-002 (procurement contact opens the DPA conversation),
Q-003 (data-residency posture constrains acceptable regions).
