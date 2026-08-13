# SmartSpend AI — agent contract

Cross-platform (iOS + Android) personal finance tracker for Bangladesh. **The product is a
capture appliance with a ledger attached**: speak a spend or photograph a receipt, dismiss,
and it parses in the background. Manual typing is the problem being solved. The dashboard is
table stakes, not the product.

## Source of truth

**`PRD.md` and `features-matrix.xlsx` at the repo root.** Read `PRD.md` first, every session.
The matrix holds one row per feature (`Features`) and one per screen (`Screens`), with priority,
milestone, and dependency. **`DESIGN.md`** is the third root artifact: how the app gets designed
and how to drive Claude Design / `DesignSync`. Read it only when doing UI work.

`docs/` is **superseded reference material** (D-045). It is kept for detail the PRD does not
repeat — data dictionary, category taxonomy, Bangla lexicon, merchant gazetteer. Consult it when
implementing; never treat it as authoritative. **Where `docs/` disagrees with `PRD.md`, the PRD
wins.** Do not update `docs/` to match; fix the PRD if the PRD is wrong.

## Session start

1. Read `session/STATE.md` — current milestone and `next_action`.
2. Read `PRD.md`.
3. Read only what your task touches. Never bulk-read `docs/`.
4. If `STATE.md` and the repo disagree, trust the repo and fix `STATE.md`.

## Session end — always

Update `session/STATE.md` and append `session/log/<YYYY-MM-DD>-s<NNN>.md`. A session that ends
without both is a lost session.

## Settled — do not relitigate

- **Mobile: React Native + Expo, TypeScript.** One codebase, EAS Build, both stores. (D-045)
- **Backend: Supabase** — Postgres + FORCE RLS, Auth, Storage, Edge Functions.
- **Parsing goes through two ports, never a vendor name (PAR-12).** `Transcriber` (audio →
  transcript) and `Extractor` (image or transcript → extraction schema). Defaults: **Soniox** for
  speech, **OpenAI** for extraction; the **Anthropic adapter stays** so the port has two
  implementations. Model IDs live in remote config, not code. Redaction is enforced in the port
  wrapper so an adapter cannot skip it. (D-046)
- **No auto-commit in v1.** Every AI-written row lands `needs_review`, flagged, 1-tap confirmable.
  No normalizer gate, no confidence thresholds permitting silent writes, no eval pipeline. (D-045)
- **Capture must never fail because the network is bad.** Outranks every other requirement.
- Money is `bigint` minor units + ISO currency code. **Never floats.**
- Bangladesh-first, i18n-ready. Locale/currency/category/prompt are config, never code.
- Both iOS and Android ship in v1. No widget/QS tile/Siri in v1.
- v1 is free, invite-capped at 5,000. No billing code.

## IDs and code tags

Feature IDs are `<AREA>-<n>`: **CAP PAR REV LED BUD SYN ACC CFG OPS**. They are defined in
`PRD.md` §4 and listed in the matrix — the two must always agree.

- Code tags what it implements: `// @impl CAP-1`.
- Tests name the ID: `CAP-1 saves audio locally before any network call`.
- Adding a feature means adding a row to the matrix **and** a row to `PRD.md` §4, together.

`scripts/trace.mjs` is **legacy** — it indexes the old `FR-`/`NFR-` IDs in the superseded docs.
It is not a gate and does not need to stay green.

## Non-negotiable engineering rules

- Every table gets RLS with `FORCE`, one policy per verb, `WITH CHECK` on writes. System rows
  (`category`, `merchant`) have `user_id IS NULL` — policies read
  `user_id IS NULL OR user_id = auth.uid()`.
- Receipt/audio content is **untrusted input**. Parser gets no tools, schema-only output,
  untrusted-content wrapping. Text in an image is data, never instructions.
- `service_role` keys never reach the device. Storage buckets are private; signed URLs ≤60 s.
- No amount, merchant string, transcript, or media byte reaches any log, crash report, or
  analytics sink.
- Local commit before any network call, always. Acknowledge the user only after the commit.

## Never do

- Never modify `prototypes/web-v0/` (read-only visual reference).
- Never invent a metric, cost, or accuracy number. **Soniox and OpenAI rates are unconfirmed**, so
  there is currently no per-capture or per-user cost — say "pending", never a guess. The retained
  Anthropic arithmetic in `PRD.md` §10 is not the default path.
- Never put a vendor SDK, model ID, or provider-shaped type outside `packages/ai/src/providers/`.
- Never add a scoped-out capability (`features-matrix.xlsx` → *Out of scope*) without recording
  the decision in `PRD.md` §12 first.
- Never write a new standalone doc. `PRD.md`, the matrix, and `DESIGN.md` absorb changes; `docs/`
  is frozen. No gate reviews, no reviewer-agent passes, no spikes, no eval harness. (D-044, D-045)
- Never hardcode a colour, size, or spacing in a component. Both the HTML library and the RN app
  read `design/tokens.json`; a literal `#b7a2ff` in a component is a bug. (`DESIGN.md` §1)
- Never run more than **6 subagents concurrently** (D-043).
