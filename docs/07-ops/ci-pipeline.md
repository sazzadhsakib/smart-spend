---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: implementation
---

# CI pipeline

The single ordered list of every automated check, its trigger, its command, the doc that owns its
rule, and the gate it enforces. Each check is specified in a different owner doc; this file is the
one place their ordering and triggers are stated (seam-audit defect 53). A check not listed here
does not run; a check listed here that fails **blocks the merge or the release it gates**.

## 1. The pipeline, in order

Checks run in the order below; cheap and universal first, expensive and scheduled last. "planned"
means the owner doc specifies the check but the script does not exist yet.

| # | Check | Trigger | Command | Owner doc | Gate | Exists today |
|---|---|---|---|---|---|---|
| 1 | Traceability (orphan IDs, tags, `@stale`) | every PR; pre-push | `npm run trace:check` | `CLAUDE.md` §IDs; doc-lifecycle §5 | G0; blocks every merge; blocks G2/G6 | yes |
| 2 | `CLAUDE.md` byte budget | every PR | `npm run docs:size` | doc-lifecycle §5; D-041 | G0; blocks merge | yes |
| 3 | Copy lint + retention-string match | PR touching `config/locales/**` or store-listing files | `npm run copy:lint` (planned) | copy-deck §2 (banned lexicon, §2.F); security-privacy §12 (permission strings = retention reality) | G4 authoring; hard at G7 | planned |
| 4 | Normalizer fixtures (≥120, 100% pass) | every PR touching normalizer, lexicon or fixtures | `npm run test:normalize` (planned) | glossary §6.11; ai-pipeline §6.4; D-010 | G5 (eval-gates G-20) | planned (seed: `fixtures/normalize/`) |
| 5 | Redaction fixtures (≥35, 0 unmasked) | every PR touching redactor, prompts or worker | `npm run test:redaction` (planned) | NFR-PRIV-001; security-privacy §5.3; D-028 | G5 (eval-gates G-18) | planned (seed: `fixtures/redaction/`) |
| 6 | pgTAP cross-tenant suite (generated) | every PR touching migrations or RLS policies | `npm run test:pgtap` (planned) | security-privacy (RLS matrix); D-027 | G5; fails the build if any table lacks policies | planned — deferred until ADR-0003/`supabase/` exists |
| 7 | Bundle secret scan + signed-URL TTL assert | every release build | `npm run scan:bundle` (planned) | D-035; security-privacy §7 | G5/G7; blocks submission | planned |
| 8 | Nightly holdout eval + `AC-v1` injection corpus + outbound-redaction detectors | 03:00 Asia/Dhaka daily; any merge touching `prompts/`, `schemas/`, `lib/normalize/`, `lib/confidence/`, `config/`, or a model id | eval harness (planned), writes `metrics/runs/<date>-<sha>.json` | eval-gates §6; NFR-SEC-006 | G6 release gates; regression band §2.5 | planned |

## 2. Ordering rules

- 1–2 run on **every** PR unconditionally; 3–6 are path-filtered; 7 runs per release build; 8 is the
  only scheduled live-provider run in the system (eval-gates §6).
- A `metrics/baseline.json` change PR runs 1–2 only and may change nothing else (eval-gates §5
  isolation rule).
- CI never calls a live provider except in check 8; PR-time AI tests use `fixtures/cassettes/`.

**Blocked on:** ADR-0003 (checks 6–7 are stack/backend-shaped) and the eval-harness build (checks
4, 5, 8). Checks 1–2 are green today and define G0.

## Change Log

```
2026-08-10 | doc created at 0.1.0 | ordered pipeline assembled from the per-doc check specs | seam-audit defect 53
```
