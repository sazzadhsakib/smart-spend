# Session state

**This file is the first thing any session reads. Keep it honest and keep it current.**
If it disagrees with the repo, the repo wins — fix this file.

```yaml
updated: 2026-08-10
session: 001
phase: 2-requirements
open_gate: G2
gate_status: not-yet-run

mid_way_through: >
  The full M1 documentation set has been AUTHORED but NOT YET RECONCILED. Nine specialist agents
  wrote docs/01-product through docs/90-process, the nine reviewer agents in .claude/agents/,
  scripts/trace.mjs and package.json — all in parallel, so none of them saw each other's output.
  A consistency auditor then swept the tree and found 53 defects, which are written up as a
  checklist in docs/90-process/seam-audit-2026-08-10.md. NONE of those 53 are fixed yet.
  That file also contains 20 rulings (K-01..K-20) that resolve every cross-document conflict —
  they are decided, do not re-litigate them.

next_action: >
  Work docs/90-process/seam-audit-2026-08-10.md top to bottom. Use its "Suggested fix order"
  table, which partitions the defects by file ownership (batches A-H) so parallel fixers never
  collide on the same file. Start with the section F fabricated numbers (defects 35-43) — those
  are the dangerous ones, because a later session will read the invented metrics/baseline.json in
  eval-gates.md §5 as a real committed baseline. Then defect 28 (17 undefined FR IDs), which is
  currently blocking `npm run trace:check`. After the checklist is clear, run the reviewer agents
  (product-critic and requirements-auditor first) and triage their verdicts into open-questions.md.

blocked_on:
  - SEAM-AUDIT  # 53 defects in docs/90-process/seam-audit-2026-08-10.md — the active work queue
  - Q-001  # mobile stack — ADR-0003 open, needs SPK-4 evidence, due 2026-08-24
  - EXP-02 # do bKash/Nagad/Rocket set FLAG_SECURE? one hour on a real device; gates 20-25% of modality mix

not_yet_done:
  - The 53 seam-audit defects (nothing applied).
  - docs/07-ops/ does not exist, but 18 links point into it (audit defect 23/45).
  - schemas/, config/, metrics/, fixtures/, session/log/ skeletons missing (defects 48-51).
  - No reviewer agent has been run against any document yet. docs/06-quality/reviews/ is empty.
  - scripts/trace.mjs is written and complete but has never been run successfully end to end.
  - No SCR- screen IDs are defined anywhere, so gate G4 cannot yet be evaluated.

recent_decisions:
  - D-001  # both iOS and Android in v1 (founder ruling, overrides the review panel)
  - D-002  # widget de-scoped to P1; the in-app capture screen is P0 (founder ruling)
  - D-003  # Supabase backend
  - D-004  # hybrid offline-capture / cloud-parse
  - D-005  # Bangladesh-first, i18n-ready
  - D-006  # mobile stack deferred to ADR-0003 spike evidence

do_not:
  - Do not scaffold apps/mobile/ — ADR-0003 is open.
  - Do not modify prototypes/web-v0/.
  - Do not trust any number in eval-gates.md §5 or ai-pipeline.md §10 until defects 35-39 are fixed.
  - Do not invent accuracy, latency or cost numbers. Mark <TBD-Q-002> / <TBD-SPK-4> and file a Q-nnn.
```

## How to update this file

At the end of every session, rewrite the YAML block above. Three fields matter most:

- `mid_way_through` — what was actually in flight, in enough detail that a session with zero memory
  can pick it up. "Working on docs" is useless. Name the file and the specific unfinished part.
- `next_action` — the single next thing, concrete enough to start without deciding anything.
- `blocked_on` — `Q-nnn` / `EXP-nn` / `SPK-n` IDs, not prose.

Then append a session log at `session/log/<YYYY-MM-DD>-s<NNN>.md` with what changed and why.
