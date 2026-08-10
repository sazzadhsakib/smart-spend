---
status: approved
owner: founder
version: 1.1.0
updated: 2026-08-10
---

# Documentation index

Source of truth for SmartSpend AI. `CLAUDE.md` at the repo root is the agent contract and is read
first; this file is the map.

**Current phase:** Discovery → Requirements. **Open gate:** G1 (Discovery). See `session/STATE.md`.

## Read order

Do not bulk-read this tree. Read `session/STATE.md`, then this index, then only what your task needs.

| # | If you are… | Read |
|---|---|---|
| 1 | picking up any session | `session/STATE.md` → this file |
| 2 | working on product scope | `01-product/brief.md` → `roadmap.md` |
| 3 | writing or changing requirements | `02-requirements/capture-spec.md` → `functional.md` → `non-functional.md` |
| 4 | building or reviewing architecture | `04-architecture/architecture.md` → `ai-pipeline.md` → `adr/` |
| 5 | touching the data model | `03-domain/domain-model.md` → `data-dictionary.md` |
| 6 | doing UI work | `05-ux/design-system.md` → `05-ux/screens.md` |
| 7 | doing anything security-adjacent | `06-quality/security-privacy.md` |

## 01 — product

| File | Purpose | Status |
|---|---|---|
| `01-product/brief.md` | The corrected product definition and core loop | approved |
| `01-product/positioning.md` | Wedge, audience, claims we will not make | approved |
| `01-product/competitive-landscape.md` | Who we beat, how, and how fast they could copy | approved |
| `01-product/personas-jtbd.md` | 3 personas with measurable job signals | approved |
| `01-product/assumptions.md` | `A-nnn` register: claim, confidence, falsifier, decide-by | draft |
| `01-product/risk-register.md` | `R-nnn`: likelihood, impact, mitigation, early warning | draft |
| `01-product/roadmap.md` | M1/M2/M3, v1.1, and the deferred list | approved |
| `01-product/spikes/SPK-*.md` | One file per spike; result written back into NFRs | draft |

## 02 — requirements

| File | Purpose | Status |
|---|---|---|
| `02-requirements/capture-spec.md` | **Core document.** The capture contract end to end | draft |
| `02-requirements/functional.md` | All `FR-` as YAML blocks with Given/When/Then ACs | draft |
| `02-requirements/non-functional.md` | Numeric `NFR-` with measurement method and tool | draft |
| `02-requirements/review-correction-spec.md` | The correction loop that makes AI error cheap | draft |
| `02-requirements/ledger-dashboard-spec.md` | The table-stakes half: list, totals, one budget | draft |
| `02-requirements/device-matrix.md` | Supported OS versions, reference devices, OEM behaviours | draft |
| `02-requirements/glossary.md` | Domain terms + the Bangla number lexicon | draft |
| `02-requirements/auth-onboarding.md` | Identity and the first 60 seconds | stub |

## 03 — domain

| File | Purpose | Status |
|---|---|---|
| `03-domain/domain-model.md` | Entities, states, invariants | draft |
| `03-domain/data-dictionary.md` | Every table and column, `DM-` IDs | draft |
| `03-domain/taxonomy.md` | Categories, merchant gazetteer, payment methods | draft |

## 04 — architecture

| File | Purpose | Status |
|---|---|---|
| `04-architecture/architecture.md` | System overview: capture, parse and sync paths | draft |
| `04-architecture/ai-pipeline.md` | STT → normalizer → parser → confidence | draft |
| `04-architecture/sync-protocol.md` | Outbox, push/pull, conflict resolution | draft |
| `04-architecture/adr/` | ADR-0001…0010. **ADR-0003 (mobile stack) is OPEN** | mixed |
| `04-architecture/api-contracts.md` | Edge Functions and RPCs, `API-` IDs | stub |
| `04-architecture/observability.md` | Metrics, SLOs, alerts, PII-free telemetry | stub |

## 05 — ux

| File | Purpose | Status |
|---|---|---|
| `05-ux/design-system.md` | Tokens carried forward from the v0 prototype | draft |
| `05-ux/screens.md` + `screens/SCR-*.md` | One file per P0 flow, five states each | stub |
| `05-ux/copy-deck.md` | Every user-facing string, en + bn-BD | stub |

## 06 — quality

| File | Purpose | Status |
|---|---|---|
| `06-quality/test-strategy.md` | Pyramid, network matrix, deterministic AI testing | draft |
| `06-quality/golden-set.md` | Golden-set construction, strata, labelling, sealed split | draft |
| `06-quality/eval-gates.md` | The numeric release gates | draft |
| `06-quality/security-privacy.md` | Data classes, retention, RLS rules, user rights | draft |
| `06-quality/threat-model.md` | Attacker view | stub |
| `06-quality/traceability.md` | AUTOGEN by `scripts/trace.mjs`. Never hand-edit | stub |
| `06-quality/reviews/` | One file per reviewer run, YAML verdict header | — |

## 07 — ops

| File | Purpose | Status |
|---|---|---|
| `07-ops/cost-model.md` | **Sole owner of every COGS number.** Per-capture and per-user cost, exposure ceiling | stub |
| `07-ops/pricing-snapshot.md` | Dated per-line vendor prices; every line needs a source URL + date | stub |
| `07-ops/dpa-status.md` | Vendor DPA/ZDR/no-training table — the hard gate before real user audio reaches a vendor | stub |
| `07-ops/ci-pipeline.md` | The ordered CI pipeline: every automated check, its trigger, command, owner doc and gate | draft |
| `07-ops/incident-runbook.md` | Sev levels, first hour, user notice, postmortem | stub |
| `07-ops/incident-notice-template.md` | The pre-written user-facing incident notice | stub |
| `07-ops/release-versioning.md` | Version scheme, tagging, store submission, rollback | stub |

## 90 — process

| File | Purpose | Status |
|---|---|---|
| `90-process/decision-log.md` | `D-nnn` — every settled decision and why | draft |
| `90-process/open-questions.md` | `Q-nnn` — with `blocks:` pointing at what is stuck | draft |
| `90-process/doc-lifecycle.md` | Frontmatter, versioning, phase gates, the review loop | approved |

## Not documentation

`prototypes/web-v0/` — the original v0.app Next.js mockup. **Read-only.** One screen, no data layer,
no AI code. Kept for its visual language only, which is captured in `05-ux/design-system.md`.
