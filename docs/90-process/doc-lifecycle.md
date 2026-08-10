---
status: approved
owner: founder
version: 0.1.1
updated: 2026-08-10
phase: all
---

# Doc lifecycle, versioning and phase gates

`docs/` is the source of truth. Code, tests, reviewer prompts and the traceability report are all
derived from it, so a doc that has quietly drifted from reality is a defect with a wide blast
radius. This file is the contract that keeps the docs true.

**Sized for one founder plus agents, not for a company.** Every rule below is either (a) enforced
mechanically by `node scripts/trace.mjs --check` in CI, or (b) one line appended to one file. There
is no sign-off chain, no change-advisory board, no RACI, no template pack, no separate review
tooling. If a rule here ever costs more than about a minute inside a working session, the rule is
wrong — cut it and record the cut as a `D-nnn` in [decision-log.md](./decision-log.md). What was
deliberately left out, and why, is listed in [§8](#8-what-this-process-deliberately-does-not-do).

---

## 1. The frontmatter contract

Every `.md` file under `docs/` opens with a YAML frontmatter block delimited by `---` lines. No
exceptions, including stubs — a stub with frontmatter is a promise; a stub without one is litter.

### Required on every doc

| Field | Type | Values | Meaning |
|---|---|---|---|
| `status` | enum | `draft` \| `review` \| `approved` \| `superseded` \| `stub` | See [§2](#2-status-and-what-each-status-promises) |
| `owner` | string | `founder` | Who answers for the content. One name, never a team |
| `version` | semver | starts `0.1.0` | Doc-level semver. See [§3](#3-versioning-doc-semver-and-the-per-requirement-v) |
| `updated` | date | `YYYY-MM-DD` | Date of the last content change. Not the last file touch |
| `phase` | enum | `discovery` \| `spikes` \| `requirements` \| `architecture` \| `ux` \| `implementation` \| `qa` \| `release` \| `all` | Which SDLC phase owns this doc. `all` only for `90-process/` and `00-INDEX.md`. The gate-ordinal prefix is optional and equivalent — `qa` and `6-qa` are the same value |

### Optional, use when they carry weight

| Field | Type | Meaning |
|---|---|---|
| `reviewed_by` | list | `[requirements-auditor@2026-08-09, i18n-l10n-reviewer@2026-08-09]` — reviewer name plus the date of the run whose verdict this version cleared |
| `depends_on` | list | Version-pinned paths: `["02-requirements/capture-spec.md@1.4.0"]`. Drives doc→doc drift detection ([§5](#5-anti-drift)) |
| `supersedes` / `superseded_by` | path | Set both ends when a doc is replaced. IDs are never reused |
| `code_anchors` | list | Globs of the code that implements this doc. Empty until ADR-0003 closes |
| `verified` | date | Last date the doc was checked against running code or measured data |
| `n/a-until` | milestone | `M2` — the doc is intentionally thin until that milestone; suppresses "this is empty" findings |

### Example

```yaml
---
status: approved
owner: founder
version: 1.3.0
updated: 2026-08-12
phase: requirements
reviewed_by: [requirements-auditor@2026-08-11, ai-eval-reviewer@2026-08-11]
depends_on: ["02-requirements/capture-spec.md@1.4.0"]
code_anchors: []
verified: 2026-08-12
---
```

Rules that matter more than the field list:

- `updated` moves only when content moves. Reformatting is not a content change.
- `version` and `updated` are bumped in the **same edit** as the content. A version bump in a
  separate pass is a version bump that will be forgotten.
- Frontmatter is data, not prose. Anything that needs a sentence belongs in the body.

---

## 2. Status and what each status promises

| Status | Promise | Who may change it | May be cited as settled? |
|---|---|---|---|
| `stub` | The file exists so links resolve and the shape is agreed. Contents are not trustworthy | anyone | No |
| `draft` | Being written. Numbers may be TBD placeholders in the canonical form (`<TBD-Q-002>` / `<TBD-SPK-4>`, per `CLAUDE.md`) | anyone | No |
| `review` | Content complete, awaiting the gating reviewer(s) named for its phase | anyone | No |
| `approved` | Cleared its gate. Other docs, code and tests may depend on it | founder only, after a PASS verdict | Yes |
| `superseded` | Replaced. `superseded_by` names the replacement. Kept, never deleted | founder only | No |

Transitions: `stub → draft → review → approved`. `approved → review` happens only through
[§4](#4-changing-an-approved-requirement-or-an-approved-doc). `approved → superseded` requires the
replacement to exist first.

A `<TBD-` marker is legal in a `draft` doc and illegal in an `approved` one, with one exception: a
`<TBD-` in an NFR is legal only before the **G1.5** exit. After that gate, a `<TBD-` in
`02-requirements/non-functional.md` is a blocker. Every `<TBD-Q-nnn>` marker must have a matching
entry in [open-questions.md](./open-questions.md); a marker without a question is a fabrication
waiting to happen.

---

## 3. Versioning: doc semver and the per-requirement `v`

Two independent counters. Do not conflate them.

### 3.1 Doc semver (`version:` in frontmatter)

| Bump | When | Example |
|---|---|---|
| **patch** `1.3.0 → 1.3.1` | Wording, typo, formatting, clarification that changes no behaviour and no test | Rewriting an FR statement to read better, same meaning |
| **minor** `1.3.1 → 1.4.0` | A requirement or an acceptance criterion is **added**; a new section; a new NFR | Adding `FR-CAP-009`; adding AC `04` to an existing FR |
| **major** `1.4.0 → 2.0.0` | The **behaviour of an already-`approved` item changes**, or an item is removed or superseded | Changing the cold-launch budget from 2.5 s to 3.0 s; deleting an AC; flipping a P0 to P1 |

The test for major: *would a passing test now fail, or a shipped behaviour now be wrong?* If yes,
it is major. A major bump on a doc that other docs pin in `depends_on` drops those dependents to
`status: review` — that is the whole point of the pin.

### 3.2 Per-requirement `v` (integer, inside the YAML block)

Every requirement carries `v:` as a plain integer, starting at `1`. It increments by one on **any**
content change to that requirement — statement, priority, area, or any AC. There is no patch/minor
distinction at requirement level; the integer exists so a test can be pinned to the exact version of
the requirement it was written against:

```yaml
- id: FR-CAP-003
  v: 4
  priority: P0
  status: approved
  area: CAP
  statement: A capture persists to local storage before any network call is attempted.
  acceptance:
    - id: "01"
      gwt: "Given the device radio is off, When the user releases the record control, Then a capture row exists in local storage with state=queued within 150 ms p95"
```

A test named `TC-FR-CAP-003-01` that was written against `v: 3` is marked `@stale FR-CAP-003@v3` in
its source when the requirement moves to `v: 4`. `trace.mjs` warns during Implementation and blocks
at G6.

---

## 4. Changing an approved requirement (or an approved doc)

This is the one procedure that is not optional. Silent edits to `approved` content are how a spec
stops being a spec. Five steps, all inside one edit session:

1. **Bump `v`** on the requirement (integer, +1) and set that requirement's `status: review`.
   For a doc-level change, bump the doc `version` per [§3.1](#31-doc-semver-version-in-frontmatter)
   and set the doc `status: review`.
2. **Append one line to the doc's `## Change Log`** (every doc has one, at the bottom):

   ```
   2026-08-12 | FR-CAP-003 v3→v4 | added the offline-radio AC and tightened the write budget to 150 ms | D-021
   ```

   Format: `date | what changed | why in one clause | D-nnn or Q-nnn`. A change with no `D-nnn` and
   no `Q-nnn` behind it is a change nobody decided — write the decision first.
3. **Re-run the owning reviewer only** — the one named for that doc's phase in
   [§6](#6-phase-gates). Not the whole panel. The verdict lands in
   `docs/06-quality/reviews/<date>-<gate>.md`.
4. **Mark affected tests stale**: add `@stale FR-CAP-003@v3` above every test whose name starts with
   `TC-FR-CAP-003-`. The tag is removed when the test is re-read against the new version. Zero
   `@stale` tags is a G6 exit criterion.
5. **On PASS, set `status: approved`** on the requirement and the doc, set `updated`, and add the
   reviewer to `reviewed_by` with the run date.

If the change contradicts something already recorded in [decision-log.md](./decision-log.md), the
edit does not start until a new `D-nnn` supersedes the old one. Decisions are appended, never
rewritten.

---

## 5. Anti-drift

Drift is the failure mode this whole file exists to prevent: docs that say one thing, code that does
another, and no signal in between. Four mechanisms, all cheap:

| # | Mechanism | Catches | Enforced by |
|---|---|---|---|
| 1 | **Requirement → code → test tags.** `// @impl FR-CAP-003` above the declaration; tests named `TC-FR-CAP-003-01` | Code with no requirement; requirements with no code; tests attached to nothing | `node scripts/trace.mjs --check`, CI and pre-push |
| 2 | **Doc→doc pins.** `depends_on: ["…/capture-spec.md@1.4.0"]`. When the dependency's current `version` is above the pin, the dependent's requirement rows drop to `status: review` | A settled downstream doc quietly resting on a changed upstream one | Manual read of the pin at gate time; a `--stale` mode is deferred until M2 |
| 3 | **`@stale FR-…@vN` on tests** ([§4](#4-changing-an-approved-requirement-or-an-approved-doc) step 4) | Tests that still pass but no longer test the current requirement | `trace.mjs` warns during G5, blocks at G6 |
| 4 | **`verified:` + `code_anchors`.** When a code anchor's last commit postdates `verified:`, the doc is unverified against its own implementation | Docs that were true when written | Read at G5/G6. Inert until ADR-0003 closes and `apps/` exists |

Anti-drift is also a **negative** rule: the same fact is written in exactly one place and linked
from everywhere else. Latency numbers live only in `02-requirements/capture-spec.md`. Retention
numbers live only in `06-quality/security-privacy.md`. Costs live only in `07-ops/cost-model.md`.
A number copied into a second doc will be wrong within a month, and nothing detects it. If you catch
yourself typing a number that already exists elsewhere, link instead.

`CLAUDE.md` is under the same rule and has a hard 6000-byte budget (`npm run docs:size`). It holds
pointers and protocol only. Any line in it that would have to change when a requirement changes
belongs in a doc, not in `CLAUDE.md`.

---

## 6. Phase gates

Eight phases, nine gates — **G0 (bootstrap) precedes G1** and is mechanical: repo tooling green on
an empty doc tree (`npm run trace:check`, `npm run docs:size`), no reviewer involved. A gate is not
a ceremony: it is a named artifact set, a named reviewer
agent, and an exit condition that is either true or false. Reviewers are read-only agents in
`.claude/agents/`; the main session is the orchestrator and applies every fix. Per-gate token
ceiling: **300k input tokens across all reviewers** — over that, split the artifact.

Reviewer keys: **PC** product-critic · **RA** requirements-auditor · **AR** architecture-reviewer ·
**AE** ai-eval-reviewer · **SP** security-privacy-reviewer · **UX** ux-critic ·
**IL** i18n-l10n-reviewer · **CO** cost-reviewer · **AX** a11y-reviewer.

| Gate | Entry criteria | Artifacts under review | Gating reviewers | Exit criteria (all must hold) |
|---|---|---|---|---|
| **G0** Bootstrap | Repo exists; prototype moved to `prototypes/web-v0/` read-only | `package.json`, `scripts/trace.mjs`, `CLAUDE.md`, CI workflow, `.gitignore` | — (mechanical) | `npm run trace:check` exits 0 on an empty repo · `npm run docs:size` passes · `prototypes/web-v0/` untouched thereafter · `docs/00-INDEX.md` and `session/STATE.md` exist |
| **G1** Discovery | G0 passed; brief drafted | `01-product/`: brief, positioning, competitive-landscape, personas-jtbd, assumptions, risk-register, roadmap | **PC** | Capture-is-the-product stated explicitly, not implied · ≥3 personas each with one measurable JTBD signal · A-001 (cash-first) recorded with its falsifier · non-goals listed and matched to the deferred table in roadmap.md · every market claim carries an `A-nnn` and a confidence · zero marketing adjectives |
| **G1.5** Spikes | G1 passed; each spike has a written hypothesis, method, device and pass bar **before** it runs | `01-product/spikes/SPK-1..5.md`, `EXP-02`, and the NFR rows the results feed | **AE**, **CO** | **EXP-02 (FLAG_SECURE) resolved either way** with the consequence recorded · SPK-1 Bangla/code-switched WER measured on ≥2 providers · SPK-3 measured $/capture p50+p95 · SPK-4 cold launch → capture armed p90 on LOW · SPK-5 queue drain on 2G · every measured number written into `non-functional.md` · **zero `<TBD-` left in NFRs** — this is the last gate at which they are legal |
| **G2** Requirements | G1.5 passed; all requirement docs at `status: review` | `02-requirements/`: capture-spec, functional, non-functional, review-correction-spec, ledger-dashboard-spec, auth-onboarding, device-matrix, glossary | **RA**, **AE**, **IL** | 100% of P0 FRs have ≥1 Given/When/Then AC · every NFR has a number, a measurement method and the tool that measures it · every FR written stack-neutral, per-OS behaviour split into per-OS ACs · zero duplicate or malformed IDs · zero orphan FRs (no `screens` and no `api`) · zero `<TBD-` · `trace:check` clean · 0 blockers |
| **G3** Architecture | G2 passed; ADR-0003 spike evidence in hand | `03-domain/`, `04-architecture/` incl. `adr/0001..0010`, `api-contracts`, `observability` | **AR**, **SP**, **CO**, **AE** | **ADR-0003 CLOSED with measured evidence**, not preference · ADR-0004/0006/0007/0008/0009 closed · zero-network capture path traceable end to end on paper · RLS matrix complete, one policy per verb, system-row (`user_id IS NULL`) case explicit · idempotency + backoff specified · $/active-user/month and break-even MAU documented against `pricing-snapshot.md` · every P0 FR maps to a component |
| **G4** UX | G2 passed (G3 may run in parallel); design tokens frozen | `05-ux/`: design-system, screens.md, one `SCR-*` per P0 flow, copy-deck | **UX**, **AX**, **IL** | Every P0 screen specifies 5 states (empty, loading, error, offline, low-confidence) · correction ≤2 taps demonstrated on paper · 100% token coverage, zero raw hex · contrast ≥4.5:1 · touch targets ≥44 px · no dead CTA · category never encoded by colour alone · bn-BD strings present for every en string |
| **G5** Implementation | G3 and G4 passed; ADR-0003 closed so `apps/` may exist | Code with `@impl` tags, `06-quality/test-strategy.md`, migrations, RLS policies | **RA** spot-check, **SP** on every RLS/Edge diff | `trace:check` green · every P0 FR has ≥1 `@impl` site and ≥1 `TC-` test · the three canonical latency metrics **measured on LOW** per SPK-4 instrumentation: cold launch → capture armed ≤2.5 s p90 (warm ≤800 ms), tap → durable local write ≤150 ms p95, stop → committed ≤400 ms · pgTAP cross-tenant suite green · bundle secret scan clean · `session/STATE.md` current |
| **G6** QA | G5 passed; golden set labelled and the holdout sealed | `06-quality/`: golden-set, eval-gates, eval output, traceability, defect list | **AE**, **SP**, **CO**, **AX** | Per-stratum accuracy floors met on the sealed holdout · auto-commit ≥70% at ≤1% wrong-amount · adversarial injection corpus: **0 auto-commits** · redaction fixtures: 0 unmasked matches · measured cost ≤$0.012/capture · 0 P0 defects open · **0 `@stale` tags** · 0 unverified `code_anchors` |
| **G7** Release | G6 passed; store listings drafted for **both** iOS and Android | `07-ops/`: release-versioning checklist, store metadata, rollback plan, incident runbook | **SP**, **PC** | Account deletion and data export shipped and verified end to end (hard store gate on both platforms) · Play Data Safety and the iOS privacy manifest match the actual data inventory · permission strings match the retention reality in `security-privacy.md` · rollback rehearsed, not just written · version tagged · both platform builds submitted from the same tagged commit |

Notes that keep the table honest:

- **Gates are per-artifact, not per-calendar.** A gate re-runs on the artifact that changed, not on
  the whole phase. Re-approving an untouched doc is theatre.
- **Reviewers see the artifact, its checklist and the settled-constraints block. Nothing else** — no
  drafting rationale, no prior verdicts. Each must emit ≥1 blocker or an explicit
  `no_blocker_because:`, and cite `file#anchor` for every finding.
- **The verdict is machine-parseable YAML** at the top of `docs/06-quality/reviews/<date>-<gate>.md`:

  ```yaml
  verdict: PASS | PASS-WITH-CONDITIONS | FAIL
  scope: [docs/02-requirements/functional.md@1.3.0]
  findings:
    - {id: RA-003, sev: blocker, at: "functional.md#fr-cap-005", defect: "…", fix: "…", ids: [FR-CAP-005]}
  conditions: ["…"]
  no_blocker_because: null
  ```

- **PASS-WITH-CONDITIONS** is a PASS whose conditions are copied into `session/STATE.md` under open
  loops and must close before the *next* gate. It is not a way to carry a blocker forward.

---

## 7. The review loop, failed gates, and the two-FAIL rule

On a **FAIL** verdict the orchestrator does exactly this, in order:

1. **Copy each blocker into [open-questions.md](./open-questions.md) as a `Q-nnn`**, with a `blocks:`
   field naming the doc, gate or requirement that is stuck on it. A blocker that lives only inside a
   review file is a blocker that will be lost.
2. **Set `session/STATE.md → phase`** to the phase that *owns the defect*, which is often an earlier
   phase than the one that failed. A requirements defect found at G3 sends the loop back to G2.
3. **Fix the artifact.** Bump `v` / `version` and append the Change Log line per
   [§4](#4-changing-an-approved-requirement-or-an-approved-doc).
4. **Re-run only the failing reviewer**, on only the changed artifact. Re-running the full panel
   costs the token ceiling and produces a fresh set of unrelated opinions.
5. **On PASS, close the `Q-nnn`** with `status: answered` and a one-line resolution pointing at the
   verdict file.

### The stop rule

> **A second FAIL on the same artifact stops the loop.** The founder decides, the decision is
> recorded as a `D-nnn` in [decision-log.md](./decision-log.md), and the reviewer's objection is
> preserved **verbatim** in `docs/06-quality/reviews/<date>-<gate>.md` under a
> `## Objection preserved (unresolved)` heading.

Why this rule exists: a reviewer agent that has failed the same artifact twice is either right about
something the founder has decided to accept, or is stuck in a loop the founder cannot afford to keep
paying for. Both cases end the same way — a human decides and the disagreement stays on the record.
What is *not* allowed is quietly re-running the reviewer a third time until it says yes, or editing
the reviewer's checklist to make the finding disappear. Either of those turns the review panel into
decoration.

The `D-nnn` written by the stop rule must state, in one line each: the reviewer's position, the
founder's position, and the specific evidence that would reverse the decision. That last line is
what makes the override auditable later.

A gate that fails twice on the *same root cause* across two different artifacts is a signal about
the gate, not the artifacts — raise a `Q-nnn` against this file.

---

## 8. What this process deliberately does not do

Cut on purpose, because a solo founder who cannot follow the process does not have a process:

- **No approval workflow.** `owner: founder` on every doc. One person approves; the reviewer agents
  are the second opinion, not a committee.
- **No change-advisory board, no RFC period, no impact-assessment template.** The Change Log line
  and the `D-nnn` are the entire record.
- **No traceability spreadsheet.** `docs/06-quality/traceability.md` is generated by
  `scripts/trace.mjs` and is never hand-edited. If it is wrong, the tags in the code are wrong.
- **No per-document review schedule or recertification calendar.** Drift is detected by tags, pins
  and CI, not by a reminder to re-read everything quarterly.
- **No separate test-plan document per requirement.** The acceptance criteria *are* the test plan;
  a requirement that cannot become a passing or failing test without asking a human is a defect.
- **No status meetings, burndowns, velocity or estimates in the docs.** `session/STATE.md` carries
  the current task, what is half-done, and what is next. That is the whole project-management layer.
- **No metrics on the process itself** beyond one number: the wall-clock minutes a full change
  cycle costs (§4 steps 1–5). Measure it at the first G2 re-run and record it here. If it exceeds
  ~10 minutes, cut something in this file.

Time budget for the whole mechanism, per change: frontmatter bump ~10 s, Change Log line ~20 s,
`trace:check` ~2 s, reviewer re-run ~2 min unattended. That is the bar this file has to stay under.

---

## Change Log

```
2026-08-10 | doc created at 0.1.0 | initial lifecycle contract, gate table G0–G7, review loop and stop rule | D-041
2026-08-10 | 0.1.1 | §6 intro reconciled with the G0 bootstrap row (defect 52); TBD placeholder forms normalized to <TBD-Q-002> / <TBD-SPK-4> (K-18, defect 31) | seam-audit-2026-08-10
```
