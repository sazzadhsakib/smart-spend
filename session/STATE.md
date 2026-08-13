# Session state

**This file is the first thing any session reads after `PRD.md`.** Keep it honest and current.
If it disagrees with the repo, the repo wins — fix this file.

```yaml
updated: 2026-08-13
session: 004
milestone: M1          # M1 the spine · M2 the product · M3 ship it
status: building       # design done; packages/ai is the first real code

source_of_truth:
  - PRD.md                  # read this every session, first
  - features-matrix.xlsx    # Features tab (62) + Screens tab (21): priority, milestone, dependency
  - DESIGN.md               # how the app gets designed + how to drive Claude Design. UI work only.
  # docs/ is SUPERSEDED reference material (D-045). Consult for detail, never as spec.
  # docs/05-ux/design-system.md is the exception worth reading: ~80% of the visual system,
  # with WCAG ratios computed not estimated. DESIGN.md §2 lists what to lift from it.

mid_way_through: >
  Nothing. Session 004 finished cleanly and committed. CODE now exists: packages/ai (the two
  AI ports + Soniox/OpenAI/Anthropic adapters, 28 tests) and apps/mobile (Expo SDK 57, the CAP-6
  local capture path + CAP-10 sweep, 14 tests). `npm test` runs both. The design track is
  COMPLETE for M1:
  design/tokens.json (107 tokens) generates library styles.css, library theme.json and the RN
  apps/mobile/src/theme/tokens.ts. The Claude Design project "SmartSpend AI" holds 4 foundations
  (color, type, layout, icons), 9 components (transaction-row, trend, capture, states, buttons,
  forms, sheets, budget, nav) and 9 screen files covering 13 of the 21 screens: every M1 screen
  (first-run SCR-1, capture-voice SCR-2, capture-camera SCR-3, permission-primer SCR-4, ledger
  SCR-5, inline-edit SCR-10, categories SCR-21) plus everything the bottom nav reaches — budget
  SCR-12/13 with the LED-3 breakdown folded in, and settings SCR-15 carrying the export and delete
  confirms. SCR-6 is the transaction-row component, not a separate file. The matrix Screens tab's
  Design column is the map and marks SCR-18/19 partial and 8 screens deliberately pending. The
  walkable prototype is at
  https://claude.ai/code/artifact/f9fa8ea2-29b6-4106-8759-573d08caa24d
  `npm run design` rebuilds everything, runs design/check.mjs, then drives the prototype headless
  via design/prototype/verify.mjs (40 behavioural assertions). All green.
  Earlier sessions: PRD.md + features-matrix.xlsx became source of truth (D-045), docs/ superseded,
  D-044 doc freeze. PRD and matrix agree on all 62 feature IDs, verified mechanically.
  Screens the nav cannot reach — share-sheet ingest, manual entry, OTP, search, app lock — are
  deliberately NOT designed; DESIGN.md Phase 3 says design those against a running app.

next_action: >
  MEASURE CAP-6 ON A REAL PHONE FIRST. `cd apps/mobile && npx expo start`, open it on the
  cheapest Android device you can find, tap "Run the bench". It reports p95 over 50 local
  commits against the 150 ms budget. If that number is over, fix it before building any UI on
  top of the path. Record the figure in the session log either way.
  Then: the ledger screen from design/library/templates/ledger.html, then the outbox (CAP-7),
  then Supabase + RLS (OPS-6), then the parse-capture Edge Function wiring packages/ai.
  packages/ai is SERVER-SIDE ONLY and is wired up later in the parse-capture Edge Function —
  its keys must never reach the device.
  Tag code `// @impl CAP-6`. M1 exit criterion is in the matrix's Milestones tab: speak a spend on
  a real phone, kill the app, find the correct row in the ledger a minute later.
  Read a screen's HTML before building it — the notes under each frame carry the reasoning, not
  just the layout.

decided_this_session:
  - D-044  # documentation freeze
  - D-045  # PRD + matrix are source of truth; Expo; no auto-commit; no eval pipeline
  - PRD 12.11  # first launch never blocks on the network (ACC-1 amended)
  - PRD 12.12  # CFG-5 user categories in M1; category colour is personalisation, NOT an encoding
  - PRD 12.13  # Soniox (speech) + OpenAI (extraction) behind ports; Anthropic kept as 2nd impl

settled_do_not_relitigate:
  - React Native + Expo, TypeScript. ADR-0003 is closed by decision; SPK-4 cancelled.
  - No auto-commit in v1 — every AI row lands needs_review, flagged, 1-tap confirm.
  - No eval pipeline, no golden set, no calibration, no normalizer gate.
  - Managed services only: Soniox (speech) + OpenAI (extraction) behind ports, Supabase.
    Anthropic is kept as the second Extractor impl. See PRD 12.13 / D-046.
  - Money is bigint minor units + ISO currency code. Never floats.
  - Category colour is personalisation, never an encoding. The name always accompanies the dot,
    and users may reuse a hue. Measured: 12 of 28 pairs in the 8-hue palette are under the dE 15
    normal-vision floor, and the original four already failed. Do not build a colour allocator.
  - Categories are never hard-deleted. Archive, or merge (which re-files transactions) - CFG-5.

open_items:  # none of these block starting M1
  - Soniox and OpenAI RATES are both unconfirmed, so there is no unit cost. Vendors are chosen.
  - counterparty_ref stores raw TrxID or a hash? The column is immutable once data exists,
    so decide before the transaction migration is written. (was Q-010)
  - DPA with Soniox and OpenAI, including no-training, before the beta cohort.
  - CAP-6 p95 has NOT been measured on a device yet. The bench screen exists; run it.
  - expo-file-system exposes no fsync. Decide whether a native module is worth it (CAP-6).
  - Merchant gazetteer needs seeding with BD chains (M2).

do_not:
  - Do not treat docs/ as spec. Where it disagrees with PRD.md, the PRD wins.
  - Do not write new standalone docs. Changes go into PRD.md or the matrix.
  - Do not run reviewer-agent gates, spikes, or an eval harness — all cancelled.
  - Do not modify prototypes/web-v0/.
  - Do not invent a cost or accuracy number. STT pricing is "pending", never a guess.
  - Never more than 6 concurrent subagents (D-043).
  - scripts/trace.mjs is legacy (indexes superseded FR-/NFR- IDs). Not a gate.
  - Do not design screens the bottom nav cannot reach yet (DESIGN.md Phase 3).
  - Do not ship an inert control in the prototype. If a screen is out of scope it gets no button.
  - Do not put a vendor SDK, model ID, or provider-shaped type outside packages/ai/src/providers/.
  - Do not return an unguarded Extractor. registry.ts wraps every one in guard(); that is what
    makes redaction, the untrusted-content envelope and schema validation unskippable.
  - Do not quote a per-capture or per-user cost. Soniox and OpenAI rates are both unconfirmed.
  - Do not hand-edit design/library/styles.css, design/library/theme.json or
    apps/mobile/src/theme/tokens.ts. All three are generated from design/tokens.json.
  - Keep the prototype's claims true: run `npm run design:verify` after touching it.
```

## How to update this file

At the end of every session, rewrite the YAML block. Three fields matter most:

- `mid_way_through` — what was actually in flight, in enough detail that a session with zero memory
  can pick it up. Name the file and the specific unfinished part.
- `next_action` — the single next thing, concrete enough to start without deciding anything.
- `open_items` — real blockers, not prose.

Then append a session log at `session/log/<YYYY-MM-DD>-s<NNN>.md`.
