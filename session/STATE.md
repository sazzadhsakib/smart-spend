# Session state

**This file is the first thing any session reads. Keep it honest and keep it current.**
If it disagrees with the repo, the repo wins — fix this file.

```yaml
updated: 2026-08-10
session: 002
phase: 2-requirements
open_gate: G2
gate_status: not-yet-run

mid_way_through: >
  Session 002 applied the 53-defect seam audit: six fixer batches under the new 6-agent cap
  (D-043), then one verifier. 45/53 verified FIXED. trace:check exits 0 (231 requirements),
  docs:size OK (CLAUDE.md 5529/6000 bytes). Eight small residuals remain, itemised in the
  STATUS block at the top of docs/90-process/seam-audit-2026-08-10.md — mostly stray 'cat.'
  slugs and a broken byte-identity between the two auto-commit predicate blocks.
  The reviewer wave (product-critic G1 + requirements-auditor G2) has NOT run yet.
  Session was terminated by the founder mid-wrap; nothing else was in flight.

next_action: >
  1) Apply residuals 1-6 from the STATUS block of seam-audit-2026-08-10.md — they are small,
     precisely located, and need no agents (do them in the main session).
  2) Then run the first reviewer wave, max 2 agents: product-critic over docs/01-product (gate G1)
     and requirements-auditor over docs/02-requirements (gate G2). Each adopts its
     .claude/agents/*.md definition, is read-only, and returns the YAML verdict; write verdicts to
     docs/06-quality/reviews/2026-08-XX-G1.md / -G2.md (TEMPLATE.md is in that dir) and triage
     blockers into open-questions.md as Q-nnn per the loop rule.
  3) Tick the audit checklist, set seam-audit status: closed.

constraints_active:
  - D-043  # MAX 6 CONCURRENT AGENTS, always — encoded in CLAUDE.md never-do list

blocked_on:
  - Q-001  # mobile stack — ADR-0003 open, needs SPK-4 evidence, due 2026-08-24
  - EXP-02 # do bKash/Nagad/Rocket set FLAG_SECURE? one hour on a real device; founder to run

not_yet_done:
  - Residuals 1-8 in the seam-audit STATUS block (1-6 actionable now, 7 needs re-derivation,
    8 informational).
  - Reviewer wave (G1 + G2) — never run; docs/06-quality/reviews/ has only TEMPLATE.md.
  - Items 20/31/35/36/45/46/47/52/53 claimed fixed by batch reports but not independently
    re-read — spot-check during the reviewer wave, do not re-audit.
  - EXP-02 and SPK-1..5 all unexecuted; every <TBD-SPK-n>/<TBD-Q-nnn> marker awaits them.

recent_decisions:
  - D-043  # agent concurrency cap 6 (founder ruling, session 002)

do_not:
  - Never more than 6 concurrent agents (D-043).
  - Do not scaffold apps/mobile/ — ADR-0003 is open.
  - Do not modify prototypes/web-v0/.
  - Do not re-run the full seam audit — only the residuals are open.
  - Do not invent numbers; canonical markers <TBD-Q-002> / <TBD-SPK-4>.
```

## How to update this file

At the end of every session, rewrite the YAML block above. Three fields matter most:

- `mid_way_through` — what was actually in flight, in enough detail that a session with zero memory
  can pick it up. "Working on docs" is useless. Name the file and the specific unfinished part.
- `next_action` — the single next thing, concrete enough to start without deciding anything.
- `blocked_on` — `Q-nnn` / `EXP-nn` / `SPK-n` IDs, not prose.

Then append a session log at `session/log/<YYYY-MM-DD>-s<NNN>.md` with what changed and why.
