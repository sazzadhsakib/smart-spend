---
status: stub
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: architecture
---

# Pricing snapshot

Dated per-line vendor prices. **Every line requires a source URL and the date it was read.** A price
without both is a fabrication and may not be cited — this rule exists because the M1 doc set carried
model and STT prices marked "verified" with no source (seam-audit defect 38).
[cost-model.md](./cost-model.md) prices exclusively from this file; ai-pipeline §10's C-series
assumptions must be replaced from here before any figure is used for a commitment.

**This file currently contains no numbers.** No price has yet been captured with a source URL and
date.

## Snapshot table (empty until sourced)

| Line | Vendor / SKU | Unit | Price | Source URL | Date read | Notes |
|---|---|---|---|---|---|---|
| LLM Tier A (input/output per MTok) | <TBD-Q-002> | per MTok | <TBD-Q-002> | required | required | prompt-cache read/write rates too |
| LLM Tier B (input/output per MTok) | <TBD-Q-002> | per MTok | <TBD-Q-002> | required | required | |
| STT | <TBD-Q-002> | per second / per minute | <TBD-Q-002> | required | required | billing unit is the Q-002 question |
| Storage | <TBD-Q-002> | per GB-month | <TBD-Q-002> | required | required | |
| Egress | <TBD-Q-002> | per GB | <TBD-Q-002> | required | required | |
| SMS OTP | <TBD-Q-009> | per delivered OTP | <TBD-Q-009> | required | required | Q-009, two or three quotes |

## Rules

- A snapshot line is immutable once written; a price change appends a new dated line.
- Introductory or negotiated rates are labelled as such, with their expiry.
- Re-verify every line that feeds a gate before G3 and before each release.

**Blocked on:** Q-002 (STT billing/procurement), Q-008 (ASR provider), Q-009 (SMS aggregator), and a
sourcing pass over vendor price pages.
