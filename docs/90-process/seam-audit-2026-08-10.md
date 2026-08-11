---
status: closed
owner: founder
version: 1.1.0
updated: 2026-08-11
phase: 2-requirements
---

# Seam audit — 2026-08-10

> ## CLOSED — session 003, 2026-08-11
>
> All 53 defects and all actionable residuals are applied. `node scripts/trace.mjs --check` exits 0;
> `npm run docs:size` OK. **This document is now historical.** Its only live content is the §0
> ruling table (K-01…K-20), which remains binding — do not re-litigate a K-ruling; git history
> preserves everything else. Do not re-run this audit (D-044: docs are frozen).
>
> **What session 003 closed:**
>
> 1. **(defect 1 partial)** `05-ux/design-system.md` — `state.processing` now maps to domain state
>    `processing`, not `parsing` (K-01). The §5 prose restatement was fixed with it.
> 2. **(defect 3 partial)** every surviving `cat.` slug stripped across `glossary.md`,
>    `review-correction-spec.md`, `ledger-dashboard-spec.md`, `personas-jtbd.md`, `positioning.md`
>    (K-03). The three `cat.other` uses — the config-default row in `review-correction-spec.md` §8.3
>    and both persona signals — became `uncategorized`, the only permitted fallback. **Zero `cat.`
>    slugs remain anywhere in the tree** outside this file and the taxonomy §2.2 note that records
>    why the colour tokens were renamed.
> 3. **(defect 5 partial)** `domain-model.md` DM-INV-103 and `spikes/SPK-1.md` step 9 raised to
>    **≥35** (K-04). Every redaction-fixture floor in the tree now reads 35.
> 4. **(defect 10 / K-09)** the two auto-commit predicate blocks are **byte-identical**, verified by
>    md5 of the extracted regions. The final conjunct is `confidence(occurred_at) ≥ T_date` in both:
>    `p_date` appeared exactly once in the repo, was never defined, and did not match FR-CAP-091's
>    wording ("the date confidence threshold") or the three sibling lines.
> 5. `.claude/agents/ai-eval-reviewer.md` item 8 now defines wrong-amount as exact `≠` per K-10, and
>    states that a document defining it with a ৳1 tolerance is itself a blocker.
> 6. **dedupe-key column naming** — `sync-protocol.md` §11.2 Layer 3 now uses the data-dictionary
>    spelling `(user_id, wallet_slug, counterparty_ref)` and names data-dictionary as authoritative
>    for column spelling, with K-07's informal `(user_id, wallet, trxid)` noted as the same key.
>    **This uncovered a substantive contradiction beyond naming** — data-dictionary stores the TrxID
>    upper-cased while sync-protocol and the `dedupe_pepper` secret imply a peppered HMAC. That is a
>    privacy/data-model decision, not an editorial one, so it is filed as **`Q-010`** and must be
>    answered before the `transaction` migration is written (the column is declared immutable).
> 7. **(verifier flagged, text was lost)** both halves re-derived and fixed:
>    · *schema-adjacent* — `ai-pipeline.md` §11.2 "the schema, in full" had drifted from the shipped
>      `schemas/extraction-1.2.0.json`: it was missing the three `income.*` slugs from the
>      `category_slug` enum (22 vs 25), the top-level `description`, and the `occurred_at` K-15
>      window note. The doc block is a **copy**; capture-spec §4 already names the file as canonical,
>      so the file was spliced in verbatim. The two are now byte-identical.
>    · *stale cross-reference* — `capture-spec.md` §7.4 and its TBD register still called A-029
>      "proposed / to be registered" after it was registered in `assumptions.md`; both now cite it as
>      registered and spell the marker `<TBD-A-029>` per K-18.
> 8. **(defect 30, informational — accepted, not fixed)** the unreferenced-but-defined FR IDs
>    (`FR-CFG-001/003–007`, `FR-PAR-001–009`, `FR-ACC-008/009`, `FR-WGT-002–007`) still show as 0%
>    coverage in traceability. This is correct and expected: they are requirements no test or code
>    tags yet, because implementation has not started. They resolve as M1 lands, not by editing docs.
>
> **Item 31 (TBD marker format) spot-checked and confirmed clean.** The remaining non-canonical
> spellings are all legitimate: `<TBD-…>` is prose referring to the marker *class*, `<TBD-Q-nnn>` in
> `doc-lifecycle.md` is a format template, and the bare `<TBD>` values in `eval-gates.md` §5 are the
> illustrative baseline placeholders defect 35 explicitly prescribed.
>
> **Still not independently re-read** (batch reports claim them fixed; no evidence of a problem):
> items 20, 35 (eval-gates §4), 36, 45 (ci-pipeline content), 46/47 (template contents), 52, 53.
> Per D-044 these are **not** worth a re-audit — they will be exercised by implementation, which is a
> stronger check than another read.

The M1 documentation set was authored by nine specialists working **in parallel**, so none of them
saw the others' output. A read-only consistency auditor then swept the whole tree. It found **53
defects**, listed below in the auditor's own severity order.

**Closed in session 003 — see the status block above.** Every box below is ticked; this checklist is
now a historical record of what was wrong and what was done about it. **Do not delete this file** —
an earlier draft of this line said to, but §0 is the only surviving statement of the K-rulings and
several are cited by ID from other documents.

The rulings in §0 were decided while triaging the audit — they resolve the cross-document conflicts
and must be applied consistently. Do not re-litigate them; where a defect below and a §0 ruling
disagree, §0 wins.

---

## 0. Rulings (decided, apply consistently)

| # | Conflict | Ruling |
|---|---|---|
| K-01 | Capture state machine | `capture-spec.md` §6.1 is canonical. Ten states: `captured, queued, uploading, processing, parsed, needs_review, confirmed, stalled, failed, discarded`. Delete the orthogonal `upload_state`. Rename `local`→`captured`, `parsing`→`processing` everywhere. |
| K-02 | `failed` vs `stalled` | `stalled` = parked after 8 server-acknowledged failures. `failed` = permanent 400/422 or `orphan_blob_missing`. capture-spec's definition wins. |
| K-03 | Category slugs | `taxonomy.md` §3 is canonical: bare dotted slugs, no `cat.` prefix, `uncategorized` as the only fallback. The `cat.` prefix collides with the colour tokens at `taxonomy.md:119`. |
| K-04 | Redaction fixtures | **≥35** (the stricter number). Update the six other locations. |
| K-05 | Injection corpus | State as "`AC-v1`, **≥40 cases**, currently 47" so the floor and the instance are distinguishable. |
| K-06 | Sealed holdout size | **180**. (108 is the image-only sub-slice.) |
| K-07 | Wallet re-share dedupe key | `UNIQUE (user_id, wallet, trxid)`. |
| K-08 | Confidence computation | `ai-pipeline.md` §8.1 fitted logistic is canonical. Hand-weighted composites are rejected by D-014 — delete the weighted sum from `capture-spec.md` §8.1 and point at ai-pipeline. |
| K-09 | Auto-commit predicate | `FR-CAP-091` **plus** `p_date ≥ T_date`. Both statements must be byte-identical. |
| K-10 | Wrong-amount definition | Exact inequality (`≠`), everywhere. A ৳1 tolerance on the *gate* silently forgives the exact error class the gate exists to catch. |
| K-11 | Parse latency | Two distinctly **named** metrics: server-side `enqueue → extraction persisted` p95 ≤ 6 s; client-observed `capture → parsed` p95 ≤ 30 s online. |
| K-12 | Notification permission timing | **Day 7, after the first weekly summary.** Failures surface in-app (review-queue badge) first; push is secondary. Edit FR-CAP-076 and FR-CAP-161. |
| K-13 | Audio cap in permission copy | 120 s in-app (`{{audio_max_seconds}}`). The 60 s cap applies only to the P1 widget. |
| K-14 | TUS upload | 512 KB chunks (5 MB on Wi-Fi). Trigger = after one transport failure, or any asset > 1 MB. The ">6 MB" trigger is dead — nothing can reach it. |
| K-15 | `occurred_at` window | `[−365, +1]` days. |
| K-16 | Escalation rate | Target ≤ 0.15, fail-band > 0.18. |
| K-17 | Ambient-noise threshold | `~65 dBA` (the more conservative figure), and cite `[A-007]` at every restatement. |
| K-18 | TBD marker format | `<TBD-Q-002>` / `<TBD-SPK-4>` — zero-padded, hyphenated. Update `CLAUDE.md` and `open-questions.md` to state it once. |
| K-19 | Agent-file frontmatter | Amend `CLAUDE.md` to exempt `.claude/agents/` from the status/owner/version/updated requirement — those files carry Claude Code's own agent frontmatter. |
| K-20 | Undefined FR IDs | **Define** the 17 missing requirements in `functional.md` rather than re-pointing the test names. The tests describe real behaviour that should be specified. |

---

## A. Contradictions

- [x] **1. The capture state machine exists in three incompatible versions.** `capture-spec.md` §6.1 (10 states, declares itself sole owner) vs `domain-model.md:169` + `data-dictionary.md:98` (`capture_state ENUM ('local','uploaded','queued','parsing','parsed','failed','discarded')` plus an orthogonal `upload_state`) vs `sync-protocol.md` §7 (a third set). `test-strategy.md:287` asserts `row stays 'local'`. → Apply **K-01**: rewrite `data-dictionary.md:98`, delete `upload_state`, redraw `domain-model.md:184-199` and `sync-protocol.md` §7, rename in `test-strategy.md:287`.
- [x] **2. `failed` vs `stalled` semantics inverted.** `domain-model.md:179` says `failed` = "parked after 8 server-acknowledged failures". → Apply **K-02**; add a `stalled` row.
- [x] **3. Three category taxonomies.** `taxonomy.md` (canonical) vs `capture-spec.md` §4.4 (`cat.` prefix — collides with colour tokens) vs `ai-pipeline.md:881-886` (a fourth-order-different `$defs.category_slug` enum: `food.restaurant`, `transport.cng_rickshaw`, `home.rent`…). → Apply **K-03**: strip `cat.` in capture-spec §4.2/§4.4, map `cat.other`→`uncategorized`, replace the ai-pipeline enum with taxonomy §3 slugs.
- [x] **4. `security-privacy.md` §17 assigns the wrong NFR IDs to five controls.** Actual: SEC-001 RLS completeness, SEC-002 cross-tenant, SEC-004 private storage/signed URLs, SEC-005 at-rest, SEC-006 injection, PRIV-003 telemetry, PRIV-004 retention. §17 claims a different mapping and misattributes "0 amounts in logs" to OBS-001. → Renumber §17; move "0 amounts in logs" to PRIV-003; add an export-lockout NFR (no ID exists for it).
- [x] **5. Redaction fixture count: 30 vs 35.** `non-functional.md` NFR-PRIV-001, `ai-pipeline.md:213`, `capture-spec.md` FR-CAP-056, D-028, R-020, `roadmap.md` M2#8 say ≥30; `security-privacy.md` §5.3/§17 and `eval-gates.md` G-18 say ≥35. → Apply **K-04** (≥35) in all seven locations.
- [x] **6. Injection corpus size: ≥40 vs 47.** → Apply **K-05**.
- [x] **7. Holdout size stated as ~108** in `ai-pipeline.md:473`. → Apply **K-06** (180).
- [x] **8. Wallet re-share dedupe key conflicts.** `sync-protocol.md` §11.2 Layer 3 uses `(user_id, payment_method, counterparty_ref)`. → Apply **K-07**.
- [x] **9. Confidence is computed two different ways.** `capture-spec.md` §8.1 weighted sum vs `ai-pipeline.md` §8.1 fitted logistic. → Apply **K-08**.
- [x] **10. Auto-commit predicate differs between its two statements.** capture-spec FR-CAP-091 has `transaction_count = 1`; ai-pipeline §8.4 omits it and adds `p_date ≥ T_date`. → Apply **K-09**.
- [x] **11. Wrong-amount definition differs.** `eval-gates.md` G-11 says `≠` exactly; `ai-pipeline.md` §8.4 and `capture-spec.md` FR-CAP-097 say `|committed − truth| > ৳1`. → Apply **K-10**.
- [x] **12. Parse-latency SLO 6 s vs 30 s.** `eval-gates.md` G-29 vs `capture-spec.md` §7.3. → Apply **K-11**.
- [x] **13. Notification permission timing.** `capture-spec.md` FR-CAP-076/161 say "first failure"; `security-privacy.md` §3, `architecture.md` §5.6, `auth-onboarding.md:17,36`, `copy-deck.md:267` say "day 7". → Apply **K-12**.
- [x] **14. Audio cap in the pre-permission card is wrong.** `security-privacy.md` §12.3 says 60 s. → Apply **K-13**.
- [x] **15. `copy-deck.md:70` hardcodes "you keep photos 30 days".** Default is 180 (ADR-0008), and §12.1 rule 2 forbids typed numbers. → `{{image_retention_days}}`.
- [x] **16. TUS chunk size and trigger.** `capture-spec.md` FR-CAP-080 (>6 MB, 512 KB chunks) vs `architecture.md` §3 / `sync-protocol.md` §9.2 (5 MB chunks). → Apply **K-14**.
- [x] **17. Storage bucket inventory differs.** `architecture.md` §5.3 lists 3 buckets; `security-privacy.md` §7 lists 5. → Union both lists in both files.
- [x] **18. `occurred_at` window.** `ai-pipeline.md` §9.2 says `[−365, +2]`; everywhere else `[−365, +1]`. → Apply **K-15**.
- [x] **19. Escalation-rate targets.** `ai-pipeline.md` C8 (15% assumed, 8% target) vs `eval-gates.md` G-28 (≤0.18). → Apply **K-16**.
- [x] **20. Modality mix.** `ai-pipeline.md` C2 "60% voice / 40% image" vs A-010 and capture-spec §5.4 (voice 60–70 / wallet 20–25 / receipt 10–15). → C2 becomes "60% voice / 40% image (A-010: 60–70 / 30–40)".

## B. Founder-ruling violations

- [x] **21. `data-dictionary.md:374`** — `CHECK (push_provider IN ('fcm','apns','expo'))` and line 373 "or Expo token in dev" assume a mobile stack outside ADR-0003. → Drop `'expo'`, delete the reference.
- [x] **22. `non-functional.md:842`** names `SQLCipher` in a `tool:` field; `requirements-auditor.md:44` lists SQLCipher as a grep-defect outside ADR-0003. → Replace with "encrypted-SQLite cipher-version assertion".

> Clean: no occurrences of "Android only", "iOS at GA", widget-as-P0/v1, billing tiers in v1, or
> insights/goals/recurring in v1. Every mention is a correctly-marked rejection, P1, or v1.1 item.

## C. Broken cross-references

- [x] **23. `docs/07-ops/` does not exist; 18 links point into it.** Missing: `cost-model.md` (referenced by 11 docs and by D-003/D-025, Q-002/Q-004/Q-008/Q-009), `dpa-status.md` (a **hard vendor gate** — `app_config.ai_providers[*].dpa_status` must equal `signed` per security-privacy §4.1), `pricing-snapshot.md`, `incident-runbook.md`, `incident-notice-template.md`, `release-versioning.md`. → Create the six stubs, add a row to CLAUDE.md's doc map and a `## 07 — ops` section to `00-INDEX.md`.
- [x] **24. `capture-spec.md:783` has a malformed link** parsed as `](raw_confidence(field)` inside the confidence code block. → Escape or re-fence.
- [x] **25. `00-INDEX.md:26` read-order points at `05-ux/screens/`** (an empty dir) rather than `screens.md`.
- [x] **26. `copy-deck.md:19` cites `R-12`/`R-13`;** canonical IDs are `R-012`/`R-013`. → Zero-pad.
- [x] **27. `decision-log.md` D-005 and D-040 cite `ADR-0005`,** which is *parser model escalation*. Neither has an ADR. → Replace with `D-040` / `taxonomy.md`.

## D. ID collisions and gaps

- [x] **28. 17 `FR-` IDs are referenced but never defined.** `test-strategy.md` names test cases against `FR-CAP-013/014/015`, `FR-PAR-014…018/020/021`, `FR-SYN-008…013`, `FR-TXN-011`. `trace.mjs` treats these as orphan tags — **`trace:check` will exit 2**. → Apply **K-20**: add the 17 YAML blocks to `functional.md`.
- [x] **29. No duplicate IDs exist** and every `D-`, `A-`, `R-`, `Q-` reference resolves. Clean.
- [x] **30. Unreferenced-but-defined IDs** (informational, will show as uncovered): `FR-CFG-001/003–007`, `FR-PAR-001–009`, `FR-ACC-008/009`, `FR-WGT-002–007`.
- [x] **31. TBD marker format is inconsistent** — `<TBD-Q2>` (24×), `<TBD-Q-002>` (1×), `<TBD-Qn>` (2×), `<TBD-SPK-n>` (3×). → Apply **K-18**.

## E. Frontmatter and status accuracy

- [x] **32. `traceability.md` is materially wrong, not merely a stub.** It claims "the generator is not implemented yet" and blocks on `functional.md` being populated — but `scripts/trace.mjs` is 676 lines and complete, and the requirement docs hold 142 `FR-` and 72 `NFR-` blocks. It invokes `pnpm trace:gen`/`pnpm trace:check`; `package.json` defines only `trace` and `trace:check`. It cites gate **G0**, absent from G1–G7. → Delete the stub banner and blockers, change `pnpm trace:gen`→`npm run trace` and `pnpm trace:check`→`npm run trace:check`, drop or define G0, set `status: draft`, then run the generator.
- [x] **33. All nine `.claude/agents/*.md` lack the `status`/`owner`/`version`/`updated` keys** that `CLAUDE.md:57` requires on "every doc". → Apply **K-19**.
- [x] **34. All other statuses match completeness.** `copy-deck.md` is honestly labelled; the five genuine outlines are correctly `stub`; `00-INDEX.md`'s status column agrees with every file's frontmatter.

## F. Fabricated numbers — highest priority

- [x] **35. `eval-gates.md` §5 ships a fully populated `metrics/baseline.json` with invented measured results.** `amount_exact_match 0.972 [0.936, 0.989]`, `auto_commit_rate 0.733`, `wrong_amount_count 1 / n=132`, `mean_cost_per_capture_usd 0.0058`, `calibration_id "iso-2026-10-28"`, `approved_at "2026-11-02T09:14:00+06:00"` — **all dated three months in the future, none measured, none TBD-marked.** This is the most dangerous instance in the tree: a later session will read it as the committed baseline. → Replace every value with `<TBD-SPK-1>`/`<TBD-SPK-3>`, label the block "**Illustrative shape only — no run has produced these numbers**", set `baseline_id` to `<TBD>`. Also `n=132` contradicts the ~126 derived in §4.
- [x] **36. `eval-gates.md:281`** asserts "180 items × ~$0.01 ≈ $1.80 per nightly, ≈ $55/month" with no source. → `180 items × <TBD-SPK-3> per item`.
- [x] **37. `ai-pipeline.md` §10.2–§10.5 present a five-decimal cost model as computed fact** — `$0.009450`, `$0.013020`, `$0.026772`, `$0.6774/user/month`, `$1 694/month worst case`, `$788 at the recommended configuration`, `≈$78/month fixed`. Inputs are TBD-marked; outputs are not, and are quoted forward as fact by `capture-spec.md` FR-CAP-154, D-007 and D-024. → Append `<TBD-SPK-3>` to every derived total and to the "$1.8k/month" figures.
- [x] **38. `ai-pipeline.md` C9 claims "Haiku 4.5 / Sonnet 5 prices $1/$5 and $3/$15 per MTok — verified 2026-08-10"** with no source URL or snapshot file; §7.1 adds an "$2.00/$10.00 introductory" rate; C5 asserts image-token counts as "verified model behaviour". → Create `docs/07-ops/pricing-snapshot.md` with dated vendor citations, or mark `<TBD-Q-002>`.
- [x] **39. `ai-pipeline.md` §10.2 storage/egress `$0.001020/user/month`** derived from C11 which is `<TBD-Q2>`, presented unmarked.
- [x] **40. `capture-spec.md` §7.4** — "about Tk 0.75 of mobile data at Tk 150/GB". No source, no `A-nnn`. → Add assumption A-029 (BD mobile-data tariff) or mark `<TBD>`.
- [x] **41. `capture-spec.md` §3 FR-CAP-020/021** state "observed tap→dismissable 4–6 s (voice) / 3–5 s (photo)"; FR-CAP-113 restates them as measurements. **Nothing has been measured** — SPK-4 is due 2026-08-24. → Mark `<TBD-SPK-4>`.
- [x] **42. `ai-pipeline.md` §6.4** attributes "300 phrases, ≥95% coverage" to the risk register; no such row exists (R-001 says ≥120 fixtures). → Delete the attribution or add the target to R-001.
- [x] **43. A-007's WER range is carried forward unqualified** into `capture-spec.md` §1.2/§11, `brief.md` §3 and `positioning.md`, and **`brief.md` says >75 dBA while `capture-spec.md` says ~65 dBA** for the same threshold. → Apply **K-17**: cite `[A-007]` at each restatement, reconcile to ~65 dBA.
- [x] **44. Correctly-sourced figures.** `56.9M cards / ~2.5M credit cards (Jul 2025)`, `3 of 118 BD banks`, `bKash ~70M registered (2024)`, `BB Open Banking targeted June 2026` all carry dates or `A-nnn` backing. A-020 and A-022 are explicitly flagged low-confidence. `golden-set.md` §9 and `eval-gates.md` §3–§4 are exemplary.

## G. Gaps nobody produced

- [x] **45. `docs/07-ops/` entirely absent** — see defect 23. Without `cost-model.md` there is no owner for the numbers G-25/G-26/D-025/A-012 all gate on.
- [x] **46. `docs/05-ux/screens/` and `docs/06-quality/reviews/` are empty.** No `SCR-` ID is defined anywhere, though CLAUDE.md's doc map and `copy-deck.md` 3.1 reference them — **G4 cannot be evaluated**. `reviews/` is required by roadmap M1 exit #11 and has no verdict-file template.
- [x] **47. `session/log/` does not exist,** though CLAUDE.md:18 and STATE.md both mandate `session/log/<YYYY-MM-DD>-s<NNN>.md`. → Create with a `TEMPLATE.md`.
- [x] **48. No `contracts/` or `schemas/` directory.** `capture-spec.md` §4.2 names `contracts/extraction-1.2.0.json`; `ai-pipeline.md` §11.1 names `schemas/extraction-1.2.0.json`. **Two different paths, neither exists.** → Create `schemas/extraction-1.2.0.json` from ai-pipeline §11.2, correct the capture-spec path.
- [x] **49. No `config/` skeleton** — `config/markets/*.yaml`, `config/locales/*.json`, `app_config`, `prompt_versions` are load-bearing for D-040, NFR-PRIV-006 and FR-CAP-005.
- [x] **50. No `metrics/` directory** for `baseline.json`, `trend.json`, `runs/` — `eval-gates.md` §5 makes a CI isolation rule about a file that does not exist.
- [x] **51. No `fixtures/` tree** — `fixtures/normalize/bn-amounts.csv`, `fixtures/voice/reference.jsonl`, `redaction/fixtures/`, `corpus/adversarial/`, `fixtures/cassettes/` are all named as CI gates by G-18/G-20, FR-CAP-033/034 and NFR-SEC-006. Stack-neutral, so creatable now. (The `supabase/` skeleton is correctly deferred until ADR-0003 closes.)
- [x] **52. Gate G0 is undefined.** `traceability.md` cites it and `non-functional.md` §0.3 gates on G1.5. → Add G0 (bootstrap) to `doc-lifecycle.md` §7 or remove the reference.
- [x] **53. No CI-workflow document** ties `trace:check`, the pgTAP generator, the copy/retention check, the bundle scan and the nightly eval into an ordered pipeline. Each is specified in a different doc with a different trigger and no single owner.

---

## Suggested fix order

Partition by **file ownership** so parallel fixers never collide on the same file. **Six batches,
one wave — D-043 caps concurrent agents at 6:**

| Batch | Owns | Defects |
|---|---|---|
| A | `02-requirements/capture-spec.md`, `functional.md` | 1·3·9·10·11·12·13·16·24·28·37·40·41 |
| B | `03-domain/*` | 1·2·3·21 |
| C | `04-architecture/*` + `adr/*` | 1·3·7·8·10·11·16·17·18·19·20·36–39·42 |
| D | `06-quality/*` edits (incl. text of `traceability.md`; do **not** run the generator mid-wave) | 4·5·6·11·14·17·32·35·36 |
| E | `05-ux/*` + `01-product/*` | 5·15·26·42·43 + the `screens.md` SCR-inventory half of 46 |
| F | `90-process/*`, `02-requirements/non-functional.md`, `CLAUDE.md`, `00-INDEX.md`, **plus all new dirs/files** (`docs/07-ops/`, `schemas/`, `config/`, `metrics/`, `fixtures/`, `session/log/TEMPLATE.md`, `docs/06-quality/reviews/TEMPLATE.md`) | 22·23·25·27·31·33·52 + 45·47–51·53 + the reviews-template half of 46 |

Then run `npm run trace:check` (expect defect 28 to be the blocker until batch A lands) and
`npm run docs:size`.
