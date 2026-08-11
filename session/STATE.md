# Session state

**This file is the first thing any session reads. Keep it honest and keep it current.**
If it disagrees with the repo, the repo wins — fix this file.

```yaml
updated: 2026-08-11
session: 003
phase: 2-requirements
open_gate: G1.5           # spikes — the binding gate is now EXP-02 + SPK-4, not a document review
gate_status: blocked-on-measurement

mid_way_through: >
  Nothing. Session 003 finished cleanly and committed. It recorded D-044 (documentation freeze:
  no new docs, no stub-filling, no tree-wide audits, no reviewer-gate ceremony; requirements-auditor
  runs once later, scoped to what M1 implements, right before code), applied every remaining
  seam-audit residual (1-7), and closed docs/90-process/seam-audit-2026-08-10.md at status: closed.
  trace:check exits 0 (231 requirements); docs:size OK (CLAUDE.md 5727/6000 bytes).
  One new open question was filed: Q-010 — does counterparty_ref store the raw TrxID or a peppered
  HMAC of it? data-dictionary says plaintext; sync-protocol and the dedupe_pepper secret imply a
  hash. The column is declared immutable, so this must be answered BEFORE the transaction migration
  is written in M1, not after data exists.

next_action: >
  EXP-02 — the founder runs it on a real Android device, ~1 hour: do the current bKash, Nagad and
  Rocket apps set FLAG_SECURE on their transaction-confirmation screens? Record per app, per screen
  (send-money confirmation, cash-out confirmation, transaction-history detail), with app version
  numbers, into docs/01-product/spikes/EXP-02.md. It gates 20-25% of the capture-modality mix and
  G1.5 cannot exit while it is open. Then SPK-4 (cold-launch-to-capture-armed on a 2 GB / Android 11
  device, RN+Expo vs Flutter vs native; pass bar <=2.5 s p90 cold, <=800 ms warm), which closes
  ADR-0003 and unblocks all code.

constraints_active:
  - D-043  # MAX 6 CONCURRENT AGENTS, always — encoded in CLAUDE.md never-do list
  - D-044  # docs frozen; main session does the work; only trace:check + docs:size recur

blocked_on:
  - Q-001  # mobile stack — ADR-0003 open, needs SPK-4 evidence, due 2026-08-24
  - EXP-02 # do bKash/Nagad/Rocket set FLAG_SECURE? one hour on a real device; founder to run
  - Q-010  # counterparty_ref: raw TrxID or peppered HMAC? blocks the transaction migration in M1

not_yet_done:
  - EXP-02 and SPK-1..5 all unexecuted; every <TBD-SPK-n>/<TBD-Q-nnn>/<TBD-A-029> marker awaits them.
  - ADR-0003 open — no apps/mobile/, no app code, by design.
  - Defect 30 accepted not fixed — unreferenced-but-defined FR IDs read as 0% coverage until M1
    tags them. Correct as-is; do not "fix" it by editing docs.
  - Items 20/35/36/45/46/47/52/53 claimed fixed by session-002 batch reports, never independently
    re-read. Deliberately left under D-044 — implementation exercises them. Do not re-audit.

recent_decisions:
  - D-043  # agent concurrency cap 6 (founder ruling, session 002)
  - D-044  # documentation freeze / execution cost posture (founder ruling, session 003)

do_not:
  - Never more than 6 concurrent agents (D-043).
  - Do not scaffold apps/mobile/ — ADR-0003 is open.
  - Do not modify prototypes/web-v0/.
  - Do not re-run the seam audit; it is closed. The K-01..K-20 rulings in its §0 stay binding, and
    that file must not be deleted — §0 is their only statement and other docs cite them by ID.
  - Do not run the G1/G2 reviewer wave — cancelled by D-044. docs/06-quality/reviews/ is empty by
    design, not by omission.
  - Do not write new docs or fill stubs (D-044). Docs change only when a spike or decision changes
    them.
  - Do not invent numbers; canonical markers <TBD-Q-002> / <TBD-SPK-4>.
```

## How to update this file

At the end of every session, rewrite the YAML block above. Three fields matter most:

- `mid_way_through` — what was actually in flight, in enough detail that a session with zero memory
  can pick it up. "Working on docs" is useless. Name the file and the specific unfinished part.
- `next_action` — the single next thing, concrete enough to start without deciding anything.
- `blocked_on` — `Q-nnn` / `EXP-nn` / `SPK-n` IDs, not prose.

Then append a session log at `session/log/<YYYY-MM-DD>-s<NNN>.md` with what changed and why.
