---
status: superseded
owner: founder
version: 2.0.0
updated: 2026-08-11
superseded_by: ../PRD.md
---

# Documentation index — SUPERSEDED

> # ⚠️ This tree is no longer the source of truth.
>
> **`PRD.md` and `features-matrix.xlsx` at the repo root replace it** (D-045, 2026-08-11).
> Read those first — and, for most tasks, only those.
>
> **These files are kept as reference, not as spec.** They hold detail the PRD deliberately does
> not repeat and that M1 will actually want:
>
> | Still useful | Where |
> |---|---|
> | Every table and column, with types and constraints | `03-domain/data-dictionary.md` |
> | The 16 core categories + the Bangladesh pack, slugs and Bangla names | `03-domain/taxonomy.md` |
> | Bangla number and spending lexicon (হাজার / সাড়ে / দেড়, Banglish) | `02-requirements/glossary.md` |
> | Merchant gazetteer seed roster and matching thresholds | `03-domain/taxonomy.md` §5 |
> | Design tokens carried from the v0 prototype, with contrast ratios | `05-ux/design-system.md` |
> | Wallet transaction-type economics (send_money vs payment vs cash_out) | `03-domain/taxonomy.md` §4.2 |
>
> **Everything else here is out of date by design.** In particular these are cancelled and must
> not be built from: the phase/gate process (G1–G7), the reviewer-agent gates, the golden set,
> eval gates and calibration, the Bangla amount normalizer as an auto-commit gate, the SPK-*
> spikes and EXP-02, the `FR-`/`NFR-` requirement IDs, and the open mobile-stack question
> (ADR-0003 — closed: React Native + Expo).
>
> **Where anything here disagrees with `PRD.md`, the PRD wins.** Do not edit these files to
> reconcile them; fix the PRD if the PRD is wrong.

## Historical read order

The map below describes the tree as it was authored. Kept for navigation only.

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
