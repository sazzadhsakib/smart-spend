# Session state

**This file is the first thing any session reads. Keep it honest and keep it current.**
If it disagrees with the repo, the repo wins — fix this file.

```yaml
updated: 2026-08-10
session: 001
phase: 1-discovery
open_gate: G1
gate_status: not-yet-run

mid_way_through: >
  Documentation foundation is being written from the approved plan. Repo initialised, prototype
  moved to prototypes/web-v0/, directory tree scaffolded, CLAUDE.md + 00-INDEX.md written.
  Remaining: 01-product through 90-process docs, the nine reviewer agents, then the first
  reviewer pass. No app code exists and none should be written — ADR-0003 (mobile stack) is open.

next_action: >
  Finish the M1 doc set in build order (01-product → 02-requirements → 03-domain →
  04-architecture → 05-ux → 06-quality → 90-process), write .claude/agents/*.md, then run
  product-critic and requirements-auditor and triage their blockers into open-questions.md.

blocked_on:
  - Q1  # mobile stack — ADR-0003 open, needs SPK-4 evidence
  - EXP-02  # do bKash/Nagad/Rocket set FLAG_SECURE? one hour on a real device, gates 20-25% of modality mix

recent_decisions:
  - D-001  # both iOS and Android in v1
  - D-002  # widget de-scoped to P1; in-app capture screen is P0
  - D-003  # Supabase backend
  - D-004  # hybrid offline-capture / cloud-parse
  - D-005  # Bangladesh-first, i18n-ready

do_not:
  - Do not scaffold apps/mobile/ — ADR-0003 is open.
  - Do not modify prototypes/web-v0/.
  - Do not invent accuracy, latency or cost numbers. Mark <TBD-Qnnn> and file a Q-nnn.
```

## How to update this file

At the end of every session, rewrite the YAML block above. Three fields matter most:

- `mid_way_through` — what was actually in flight, in enough detail that a session with zero memory
  can pick it up. "Working on docs" is useless. Name the file and the specific unfinished part.
- `next_action` — the single next thing, concrete enough to start without deciding anything.
- `blocked_on` — `Q-nnn` / `EXP-nn` / `SPK-n` IDs, not prose.

Then append a session log at `session/log/<YYYY-MM-DD>-s<NNN>.md` with what changed and why.
