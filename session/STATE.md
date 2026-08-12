# Session state

**This file is the first thing any session reads after `PRD.md`.** Keep it honest and current.
If it disagrees with the repo, the repo wins — fix this file.

```yaml
updated: 2026-08-11
session: 003
milestone: M1          # M1 the spine · M2 the product · M3 ship it
status: not-started    # no app code exists yet

source_of_truth:
  - PRD.md                  # read this every session, first
  - features-matrix.xlsx    # Features tab (60) + Screens tab (20): priority, milestone, dependency
  - DESIGN.md               # how the app gets designed + how to drive Claude Design. UI work only.
  # docs/ is SUPERSEDED reference material (D-045). Consult for detail, never as spec.
  # docs/05-ux/design-system.md is the exception worth reading: ~80% of the visual system,
  # with WCAG ratios computed not estimated. DESIGN.md §2 lists what to lift from it.

mid_way_through: >
  Nothing. Session 003 finished cleanly and committed. It authored PRD.md and
  features-matrix.xlsx as the new source of truth (D-045), rewrote CLAUDE.md around them, and
  marked docs/ superseded with a banner in docs/00-INDEX.md naming what is still useful there
  (data dictionary, taxonomy, Bangla lexicon, gazetteer, design tokens) and what is cancelled.
  Earlier in the same session: D-044 doc freeze, seam-audit residuals 1-7 applied, audit closed.
  Then DESIGN.md was authored — the design plan plus the operating manual for Claude Design and
  the DesignSync tool — and a Screens tab (20 screens) added to the matrix.
  PRD and matrix agree on all 60 feature IDs and every screen resolves to real features, both
  verified mechanically. No design or app code has been written yet.

next_action: >
  Two tracks, and they are independent — design does not block code.
  DESIGN track (start here if you want screens first): DESIGN.md Phase 0 — create design/tokens.json
  from docs/05-ux/design-system.md, plus the two generators that emit styles.css and tokens.ts.
  Then Phase 1 foundations, then components in the order given (transaction-row first).
  BUILD track — scaffold the Expo app. In order:
  1) `npx create-expo-app apps/mobile --template` with TypeScript; add expo-camera, expo-audio,
     expo-sqlite, expo-task-manager, @supabase/supabase-js.
  2) Local capture path first and alone: CAP-6 (local commit + fsync before acknowledgement),
     then CAP-1 (voice) and CAP-2 (camera) on top of it. Prove p95 <= 150 ms on a real device
     before any network code exists.
  3) Then Supabase project + schema + FORCE RLS (OPS-6), then the parse Edge Function (PAR-1..PAR-6).
  Tag code `// @impl CAP-6`. M1 exit criterion is in the matrix's Milestones tab: speak a spend on
  a real phone, kill the app, find the correct row in the ledger a minute later.

decided_this_session:
  - D-044  # documentation freeze
  - D-045  # PRD + matrix are source of truth; Expo; no auto-commit; no eval pipeline

settled_do_not_relitigate:
  - React Native + Expo, TypeScript. ADR-0003 is closed by decision; SPK-4 cancelled.
  - No auto-commit in v1 — every AI row lands needs_review, flagged, 1-tap confirm.
  - No eval pipeline, no golden set, no calibration, no normalizer gate.
  - Managed services only: Claude (haiku-4-5 -> sonnet-5), managed STT, Supabase.
  - Money is bigint minor units + ISO currency code. Never floats.

open_items:  # none of these block starting M1
  - STT vendor not chosen and not priced. Needed before the voice path is built.
  - counterparty_ref stores raw TrxID or a hash? The column is immutable once data exists,
    so decide before the transaction migration is written. (was Q-010)
  - DPA / data-processing terms with the STT vendor and Anthropic, before the beta cohort.
  - Merchant gazetteer needs seeding with BD chains (M2).

do_not:
  - Do not treat docs/ as spec. Where it disagrees with PRD.md, the PRD wins.
  - Do not write new standalone docs. Changes go into PRD.md or the matrix.
  - Do not run reviewer-agent gates, spikes, or an eval harness — all cancelled.
  - Do not modify prototypes/web-v0/.
  - Do not invent a cost or accuracy number. STT pricing is "pending", never a guess.
  - Never more than 6 concurrent subagents (D-043).
  - scripts/trace.mjs is legacy (indexes superseded FR-/NFR- IDs). Not a gate.
```

## How to update this file

At the end of every session, rewrite the YAML block. Three fields matter most:

- `mid_way_through` — what was actually in flight, in enough detail that a session with zero memory
  can pick it up. Name the file and the specific unfinished part.
- `next_action` — the single next thing, concrete enough to start without deciding anything.
- `open_items` — real blockers, not prose.

Then append a session log at `session/log/<YYYY-MM-DD>-s<NNN>.md`.
