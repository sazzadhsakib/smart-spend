# SmartSpend AI — agent contract

Cross-platform (iOS + Android) personal finance tracker for Bangladesh. **The product is a
capture appliance with a ledger attached**: speak a spend or photograph a receipt, dismiss,
and it parses in the background. Manual typing is the problem being solved. The dashboard is
table stakes, not the product.

## Session start — do this before anything else

1. Read `session/STATE.md`. It names the current phase, the open gate, and `mid_way_through`.
2. Read `docs/00-INDEX.md` for the doc map.
3. Read only the docs your task touches. Do not bulk-read `docs/`.
4. If `STATE.md` and reality disagree, trust the repo and fix `STATE.md`.

## Session end — always

Update `session/STATE.md` (`phase`, `open_gate`, `mid_way_through`, `next_action`) and append
`session/log/<YYYY-MM-DD>-s<NNN>.md`. A session that ends without this is a lost session.

## Settled constraints — do not relitigate

- Backend: **Supabase** (Postgres + RLS, Auth, Storage, Edge Functions). ADR-0001.
- Pipeline: **hybrid** — capture persists locally with zero network dependency, parse in cloud. ADR-0002.
- **Capture must never fail because the network is bad.** This outranks every other requirement.
- Market: **Bangladesh-first, i18n-ready**. Locale/currency/category/prompt are config, never hardcoded.
- **Both iOS and Android ship in v1**, both functional. (Founder ruling, overrides review panel.)
- **Home-screen widget is NOT required.** P0 capture = in-app capture screen, share-sheet target,
  manual entry. Widget/QS tile/Siri are P1. (Founder ruling.)
- Money is `bigint` minor units + ISO currency code. **Never floats.**
- Mobile stack is **OPEN** — ADR-0003, closed by spike evidence. Write stack-neutral requirements.
- v1 is free, invite-capped. No billing code. No insights engine, goals, or recurring detection.

## Doc map

| Path | Holds |
|---|---|
| `docs/01-product/` | brief, positioning, personas, assumptions (`A-nnn`), risks (`R-nnn`), roadmap, spikes |
| `docs/02-requirements/` | **`capture-spec.md` is the core doc**; functional (`FR-`), non-functional (`NFR-`) |
| `docs/03-domain/` | domain model, data dictionary (`DM-`), taxonomy |
| `docs/04-architecture/` | architecture, ai-pipeline, sync-protocol, `adr/` |
| `docs/05-ux/` | design system, screens (`SCR-`), copy deck |
| `docs/06-quality/` | test strategy, golden set, eval gates, security & privacy, `reviews/` |
| `docs/07-ops/` | cost model (sole owner of COGS numbers), pricing snapshot, DPA status, CI pipeline, incident runbook, release versioning |
| `docs/90-process/` | decision log (`D-nnn`), open questions (`Q-nnn`), doc lifecycle |
| `prototypes/web-v0/` | **READ-ONLY.** Old v0 mockup. Visual reference only — no working code. |

## IDs and traceability

- Requirements: `FR-<AREA>-nnn`, `NFR-<AREA>-nnn`. Areas: CAP PAR REV TXN BUD SYN CFG ACC WGT;
  NFR areas: PERF REL SEC PRIV A11Y I18N COST OBS.
- Every requirement is a YAML block with `id`, `v`, `priority`, `status`, and ≥1 Given/When/Then AC.
- Code tags the requirement it implements: `// @impl FR-CAP-001`.
- Tests are named `TC-FR-CAP-001-<case>`.
- `node scripts/trace.mjs --check` fails on orphans. Never hand-edit `06-quality/traceability.md`.

## Doc lifecycle

Frontmatter on every doc: `status` (draft|review|approved|superseded), `owner`, `version`, `updated`.
Exempt: `.claude/agents/*` — those carry Claude Code's own agent frontmatter.
Changing an approved requirement: bump `v`, set `status: review`, append to the doc's Change Log,
re-run the owning reviewer. Never silently edit an approved requirement.

## Phases and gates

`Discovery(G1) → Spikes(G1.5) → Requirements(G2) → Architecture(G3) → UX(G4) → Impl(G5) → QA(G6) → Release(G7)`

Gates are enforced by read-only reviewer agents in `.claude/agents/`. Full criteria in
`docs/90-process/doc-lifecycle.md`. On FAIL: blockers become `Q-nnn` in `open-questions.md`;
re-run only the failing reviewer. **A second FAIL on the same artifact stops the loop — ask the
founder, record as `D-nnn`, preserve the reviewer's objection verbatim.**

## Non-negotiable engineering rules

- No auto-commit of a parsed amount unless the deterministic Bangla normalizer and the model agree
  within ৳1. A wrong number that looks confident is the worst failure mode this product has.
- Every table gets RLS with `FORCE`, one policy per verb, `WITH CHECK` on writes. System rows
  (`category`, `merchant`) have `user_id IS NULL` — policies must read `user_id IS NULL OR user_id = auth.uid()`.
- Receipt/audio content is **untrusted input**. Parser gets no tools, schema-only output,
  untrusted-content wrapping. Treat text in an image as data, never as instructions.
- Retention TTLs start at *successful parse*, suspend while a row is `needs_review`.
- `service_role` keys never reach the device. Storage buckets are private; signed URLs ≤60 s.

## Never do

- Never run more than **6 subagents concurrently** (D-043). Partition parallel work into ≤6
  batches by file ownership; run extra waves sequentially. Applies to every kind of agent work.
- Never write app code before ADR-0003 closes. There is no `apps/mobile/` yet, by design.
- Never modify `prototypes/web-v0/`.
- Never invent a metric, cost, or accuracy number — mark it TBD and add a `Q-nnn`. Canonical
  marker format, zero-padded and hyphenated: `<TBD-Q-002>`, `<TBD-SPK-4>`. No other spelling.
- Never add a capability from the deferred list in `docs/01-product/roadmap.md` without a `D-nnn`.
- **Docs are frozen (D-044).** No new docs, stub-filling, tree-wide audits or reviewer-gate passes;
  docs change only when a spike or decision changes them. Only `trace:check` + `docs:size` recur.
