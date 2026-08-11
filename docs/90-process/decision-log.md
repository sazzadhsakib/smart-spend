---
status: draft
owner: founder
version: 0.4.0
updated: 2026-08-11
phase: all
---

# Decision log (`D-nnn`)

Every settled decision, why it was settled, what was rejected, and what would make us re-open it.
Decisions are **append-only**. A decision is never edited to say something new — a later `D-nnn`
supersedes it and both stay on the record.

- A decision that changes a requirement also triggers the [§4 change
  procedure](./doc-lifecycle.md#4-changing-an-approved-requirement-or-an-approved-doc).
- A question that is still open lives in [open-questions.md](./open-questions.md) as a `Q-nnn`, not
  here. `Q-nnn` becomes `D-nnn` when it is answered.
- Decisions carrying architectural weight also get an ADR under
  `docs/04-architecture/adr/`; the ADR holds the options analysis, this log holds the ruling.
- Decisions produced by the [two-FAIL stop rule](./doc-lifecycle.md#the-stop-rule) must name the
  reviewer's position and the evidence that would reverse the call.

## Summary

| ID | Decision | Date | Refs | Status |
|---|---|---|---|---|
| D-001 | Both iOS and Android ship in v1, both fully functional | 2026-08-10 | ADR-0003, Q-001 | settled |
| D-002 | Home-screen widget is P1; the in-app capture screen is P0 | 2026-08-10 | FR-CAP, FR-WGT | settled |
| D-003 | Backend is Supabase | 2026-08-10 | ADR-0001 | settled |
| D-004 | Hybrid pipeline: capture offline on device, parse in the cloud | 2026-08-10 | ADR-0002 | settled |
| D-005 | Bangladesh-first, built i18n-ready from day one | 2026-08-10 | D-040 (founder ruling, no ADR) | settled |
| D-006 | Mobile stack stays open until ADR-0003 closes on spike evidence | 2026-08-10 | ADR-0003, Q-001 | superseded by D-045 |
| D-007 | v1 is free and invite-capped at 5,000 users; no billing code | 2026-08-10 | Q-004, Q-007 | settled for v1 |
| D-008 | Money is `bigint` minor units + ISO-4217 code + per-currency exponent | 2026-08-10 | DM-transaction | settled |
| D-009 | Retention TTL clocks start at successful parse and suspend during review | 2026-08-10 | ADR-0008 | settled |
| D-010 | Deterministic Bangla normalizer is an independent second path; no auto-commit unless it agrees with the model within ৳1 | 2026-08-10 | ADR-0004, R-001 | superseded by D-045 |
| D-011 | Two-tier Claude parser: Haiku 4.5 escalating to Sonnet 5 | 2026-08-10 | ADR-0005 | settled |
| D-012 | Parse runs on `pgmq` + an external worker, never in an Edge Function | 2026-08-10 | ADR-0002 | superseded by D-045 |
| D-013 | No insights engine, goals or recurring detection in v1 | 2026-08-10 | roadmap.md | settled for v1 |
| D-014 | Confidence is computed and calibrated, never model-reported | 2026-08-10 | capture-spec §confidence | superseded by D-045 |
| D-015 | Auto-commit predicate plus two release gates: ≥70% auto-commit at ≤1% wrong-amount | 2026-08-10 | eval-gates.md | superseded by D-045 |
| D-016 | Canonical latency metric is cold launch → capture armed, not widget tap → DB write | 2026-08-10 | capture-spec, SPK-4 | settled |
| D-017 | Minimum iOS 17 / Android 10; LOW reference device is 2 GB / Android 11 / Snapdragon 439 class | 2026-08-10 | device-matrix.md | settled |
| D-018 | UUIDv7 minted on-device before any network call; two server-side dedupe layers | 2026-08-10 | ADR-0006 | settled |
| D-019 | `rev` + `field_rev` field-level merge; user-source beats model-source regardless of clock | 2026-08-10 | ADR-0006 | settled |
| D-020 | Unlimited transport retries; 8 server-acknowledged failures → `stalled` in the review queue | 2026-08-10 | ADR-0006 | settled |
| D-021 | Media budget: images 1568 px / q80 / ≤300 KB (500 KB hard cap); audio Opus 24 kbps mono 16 kHz | 2026-08-10 | ADR-0008 | settled |
| D-022 | On-device OCR is Latin-digit only; Bangla text always goes to the cloud vision model | 2026-08-10 | ai-pipeline.md | settled |
| D-023 | Cloud STT is the canonical path; no provider named primary until the bake-off closes | 2026-08-10 | ADR-0004, Q-008 | superseded by D-045 |
| D-024 | Free tier: 30 AI captures/month, 20/day burst, unlimited manual; quota enforced on parsing, never on capture | 2026-08-10 | capture-spec §quota | settled for v1 |
| D-025 | Cost budget: ≤$0.012/capture hard block, ≤$0.006 target | 2026-08-10 | cost-model.md, Q-002 | settled |
| D-026 | GS-v1 = 600 items, dual-annotated with κ bars, 70/30 dev/sealed split | 2026-08-10 | golden-set.md, Q-005, Q-006 | superseded by D-045 |
| D-027 | FORCE RLS on every table, one policy per verb, generated pgTAP cross-tenant suite blocks merge | 2026-08-10 | security-privacy.md | settled |
| D-028 | Redaction before any vendor call; zero-retention endpoints only | 2026-08-10 | security-privacy.md | settled |
| D-029 | Prompt-injection defence is architectural; 0 auto-commits on the adversarial corpus to pass | 2026-08-10 | threat-model.md | settled |
| D-030 | Encrypted local SQLite (SQLCipher) + WAL + hand-rolled outbox; no ORM sync engine | 2026-08-10 | ADR-0007 | superseded by D-045 |
| D-031 | Anonymous sign-in at first launch; phone OTP only at conversion | 2026-08-10 | ADR-0009, Q-009 | settled |
| D-032 | Category taxonomy: dotted IDs + BD extension pack, table-seeded, parser enum generated from the table | 2026-08-10 | taxonomy.md | settled |
| D-033 | iOS never records audio from the lock screen; the product never claims it does | 2026-08-10 | capture-spec, copy-deck | settled |
| D-034 | Keychain items use `AfterFirstUnlockThisDeviceOnly` | 2026-08-10 | security-privacy.md | settled |
| D-035 | Buckets private; signed read URLs ≤60 s, upload URLs 15 min; `service_role` never on device | 2026-08-10 | security-privacy.md | settled |
| D-036 | Cloud-AI consent Off ⇒ captures land as manual drafts; nothing queues for parse | 2026-08-10 | auth-onboarding.md | settled |
| D-037 | Magnitude gate applies to `flow='spend'` only; income and transfers always route to review | 2026-08-10 | capture-spec §confidence | superseded by D-045 |
| D-038 | Weekly summary is fully templated; no LLM digest in v1 | 2026-08-10 | ledger-dashboard-spec.md | settled for v1 |
| D-039 | No on-device deskew or perspective correction in v1 | 2026-08-10 | capture-spec | settled for v1 |
| D-040 | Locale, market, category, prompt and threshold are configuration, never code | 2026-08-10 | docs/03-domain/taxonomy.md | settled |
| D-041 | Docs are the source of truth; traceability is generated; `CLAUDE.md` ≤6000 bytes | 2026-08-10 | doc-lifecycle.md | superseded by D-045 |
| D-042 | `week_starts_on`: Saturday = 5 | 2026-08-10 | data-dictionary.md | settled |
| D-043 | Never more than 6 subagents run concurrently | 2026-08-10 | CLAUDE.md | settled |
| D-044 | Documentation freeze; cost posture shifts to execution | 2026-08-11 | seam-audit | superseded by D-045 |
| D-045 | PRD.md + features-matrix.xlsx are the source of truth; stack = React Native + Expo; no auto-commit, no eval pipeline | 2026-08-11 | PRD.md | settled |

---

## D-001 — Both iOS and Android ship in v1

- **Date:** 2026-08-10
- **Decision:** v1 ships on iOS **and** Android, both fully functional, from the same tagged commit.
  No platform is a follower release. Requirements are written stack-neutral; per-OS differences are
  expressed as per-OS acceptance criteria, never as a platform being out of scope.
- **Rationale:** the review panel's Android-first recommendation optimises for install-base reach
  (~95:5 Android:iOS nationally, per the market analysis) but ignores that a second launch cycle
  costs a second store-review learning curve, a second beta cohort and a second round of
  capture-surface work at a point when the capture layer is least stable. Shipping both once is
  cheaper than shipping one twice. It also keeps ADR-0003 honest: a stack chosen for one platform is
  chosen against the wrong constraint set.
- **Alternatives rejected:** *ship Android first, hold iOS to GA* — the panel's recommendation;
  rejected by the founder. *iOS first* — never proposed; the install base does not support it.
- **Revisit if:** ADR-0003 closes on a stack whose iOS capture-surface cost is measured (not
  estimated) at more than ~3 weeks of additional work. Even then the decision to revisit is about
  **M1 timing**, not about dropping iOS.

## D-002 — The widget is P1; the in-app capture screen is P0

- **Date:** 2026-08-10
- **Decision:** P0 capture surfaces are (1) an in-app capture screen, (2) a share-sheet target for
  `image/*`, (3) manual entry. Home-screen widget, Android quick-settings tile, Siri and Assistant
  shortcuts are **P1** — documented under `FR-WGT-*`, not built for v1.
- **Rationale:** the widget was carrying the product thesis, and it should not. The thesis is
  "capture without typing", not "capture without launching". A widget is a latency optimisation on
  top of a capture path that does not exist yet, and it is the single most platform-specific,
  most OEM-fragile, most store-review-sensitive surface available. Building it first would have made
  the riskiest surface the load-bearing one.
- **Consequence:** the binding latency constraint changes from widget-tap → DB write to **cold app
  launch → capture armed** — see D-016. Every latency requirement was rewritten around that.
- **Alternatives rejected:** *widget as P0 on Android only* — reintroduces platform asymmetry
  (D-001) and puts the OEM autostart matrix on the M1 critical path. *No quick surface ever* — the
  4-second bar set by Monefy-class manual entry is real; the widget still earns its place at v1.1.
- **Revisit if:** beta telemetry shows median time-from-intent-to-armed above the 2.5 s p90 budget,
  or session data shows users abandoning captures at the launcher.

## D-003 — Backend is Supabase

- **Date:** 2026-08-10
- **Decision:** Supabase (Postgres + RLS, Auth, Storage, Edge Functions) is the backend. ADR-0001.
- **Rationale:** the data model is relational and money-shaped, row-level tenancy is the highest-risk
  control in the product and Postgres RLS enforces it in the database rather than in application
  code, and Auth/Storage/queueing arrive as one managed surface for a solo build. All five
  specialist reviews independently agreed; there is no dissent to record.
- **Alternatives rejected:** *Firebase* — document store, tenancy in rules-DSL rather than SQL, no
  Postgres to run pgTAP against. *Own Postgres on a VPS* — the operational surface is the founder.
  *Appwrite/PocketBase* — smaller ecosystem, weaker RLS story.
- **Revisit if:** data-residency (Q-003) forces a region Supabase does not offer, or measured
  costs at 5,000 users exceed the free/pro-tier envelope in `07-ops/cost-model.md` by >2×.

## D-004 — Hybrid pipeline: capture offline, parse in the cloud

- **Date:** 2026-08-10
- **Decision:** capture persists to encrypted local storage with **zero network dependency**;
  parsing happens in the cloud from a durable queue. ADR-0002. This outranks every other
  requirement — a capture must never fail because the network is bad.
- **Rationale:** Bangladeshi mobile data is intermittent by default, and the moment of capture is at
  a shop counter. A pipeline that needs connectivity at capture time fails exactly when the product
  is being used. Parsing, by contrast, needs models that cannot run on a 2 GB device.
- **Alternatives rejected:** *fully on-device parsing* — no Bengali on-device OCR exists (D-022) and
  on-device ASR quality for code-switched Bangla is unproven. *Fully online* — fails the core
  promise. *Optimistic online with offline fallback* — two code paths, and the fallback would be the
  untested one.
- **Revisit if:** on-device ASR/OCR quality for code-switched Bangla reaches parity with cloud on a
  measured benchmark, which would make the cloud hop an optimisation rather than a requirement.

## D-005 — Bangladesh-first, i18n-ready

- **Date:** 2026-08-10
- **Decision:** build for Bangladesh first — Bangla/Banglish voice, BDT, MFS wallets, BD merchant
  gazetteer — while keeping locale, currency, category taxonomy and prompts as configuration so a
  second market is a config change, not a code change. See D-040.
- **Rationale:** the wedge is specifically that no bank-feed aggregation exists in Bangladesh; a
  generic international app has no such wedge. But hardcoding BDT and Bangla into logic would make
  market 2 a rewrite, and the parts that are market-specific (number words, wallet chrome, merchant
  names) are exactly the parts that are cheapest to externalise at the start.
- **Alternatives rejected:** *build multi-market from day one* — dilutes the only defensible thing
  the product has. *Hardcode BD and port later* — the port is always more expensive than the
  discipline.
- **Revisit if:** market 2 engineering is triggered (gated on 150k MAU and D30 ≥25%), at which point
  the config model is tested rather than assumed.

## D-006 — Mobile stack stays open until ADR-0003 closes on evidence

- **Date:** 2026-08-10
- **Decision:** the mobile stack is deliberately **not** decided. ADR-0003 stays OPEN and is closed
  only by spike measurements, not preference. Until it closes, no requirement, screen or contract
  may assume React Native, Flutter or native, and `apps/mobile/` does not exist.
- **Rationale:** the only criteria that matter are measurable — cold launch → capture armed on the
  LOW device, durable local write latency, survival of the capture path across MIUI/ColorOS
  autostart behaviour, and the cost of the native capture surfaces (which is identical across
  stacks, so it is *not* a differentiator). Choosing before measuring would make the most expensive
  reversible decision in the project on the least evidence.
- **Alternatives rejected:** *pick React Native now for velocity* — plausible, unmeasured.
  *Pick native now for control* — doubles the surface with D-001 in force.
- **Revisit if:** n/a — this decision *is* the deferral. It closes at Q-001 / ADR-0003, target
  2026-08-24.

## D-007 — v1 is free and invite-capped; no billing code

- **Date:** 2026-08-10
- **Decision:** v1 ships free, invite-capped at 5,000 users. No tiers, no IAP, no billing rail, no
  pricing copy anywhere outside the cost model.
- **Rationale:** at the ≤$0.012/capture hard block (D-025) a priced tier could be sold below cost,
  and COGS will not be measured until beta traffic exists. Shipping no billing also removes Play
  Billing, VAT registration and store anti-steering rules from M1 entirely. The cap bounds worst-case
  AI spend at roughly $1.8k/month <TBD-SPK-3> (a derived planning figure, not a measurement) against
  the quota in D-024.
- **Alternatives rejected:** *launch with a paid tier* — pricing before measured COGS is guessing.
  *Uncapped free beta* — unbounded spend and an unobservable correction loop.
- **Revisit if:** beta+30d measured COGS is in hand (Q-007), or the invite cap is exhausted with a
  waitlist that justifies raising it.

## D-008 — Money is `bigint` minor units

- **Date:** 2026-08-10
- **Decision:** every monetary value is a `bigint` count of minor units, stored with an ISO-4217
  currency code and a per-currency exponent. **Never floats, never decimals-as-strings-parsed-late.**
  Period boundaries are driven by an `occurred_local_date` column derived from a stored tz offset.
- **Rationale:** float money is a bug generator with a long fuse, and the exponent must be per
  currency because BDT is conventionally displayed in taka while other markets need different
  precision. Deriving period boundaries from a stored offset rather than the device clock keeps
  "this month's spend" stable across travel and DST-free-but-offset-shifted markets.
- **Alternatives rejected:** *`numeric(12,2)`* — correct but invites float round-tripping in every
  client. *Store taka as integers with no exponent* — breaks the moment a second currency appears.
- **Revisit if:** never, realistically. A currency with an exponent our column cannot express would
  be the only trigger.

## D-009 — Retention TTL starts at successful parse and suspends during review

- **Date:** 2026-08-10
- **Decision:** media TTL clocks start at **successful parse**, are **suspended** while the row is
  `needs_review` or `provisional`, and never expire sooner than 7 days after confirmation. Audio 7 d
  default (settable 30 d / Off), images 180 d default (settable 30 / 180 / Off). Unparsed captures
  are **never** auto-deleted: 14-day warning, 90-day user-confirmed discard. Derived data
  (transcript, cropped amount region, extraction JSON) lives for the life of the entry.
- **Rationale:** four source documents proposed four different retention windows, all of which
  measured from capture time — which means a capture sitting in an offline queue could expire before
  it was ever parsed, and a review card could be presented with its evidence already deleted. Only a
  parse-anchored, review-suspended clock makes both impossible. Keeping derived data for entry life
  is what allows an "original expired" review card to still show the user *why* the AI said what it
  said.
- **Alternatives rejected:** *capture-anchored TTL* — deletes unparsed user data. *Delete derived
  data with the original* — produces evidence-less review cards.
- **Revisit if:** PDPA 2026 enforcement (Q-003) imposes a shorter maximum, or storage cost per user
  exceeds the cost-model line.

## D-010 — The deterministic normalizer is an independent second path

- **Date:** 2026-08-10
- **Decision:** a deterministic Bangla amount normalizer (rules N1–N7: hazar / lakh / koti / sho /
  shaŗe / deŗ / aŗai, in Bangla and Roman script, Bengali numerals, and Banglish) runs **both**
  pre-model and post-model as an independent second path. **No auto-commit unless the normalizer and
  the model agree within ৳1.** ≥120 fixtures, 100% pass required in PR CI.
- **Rationale:** the real moat is deterministic, not a model. Code-switched Bangla STT in market
  noise is the single highest product risk, and a wrong amount that looks confident destroys trust
  permanently. Two independent paths that must agree turn a silent accuracy problem into a routing
  decision: disagreement sends the item to review instead of into the ledger.
- **Alternatives rejected:** *trust the model with a high confidence threshold* — model confidence is
  not calibrated to amount correctness (see D-014). *Normalizer as a post-processor only* —
  post-only cannot catch a model that never saw the number words correctly.
- **Revisit if:** measured disagreement rate on the sealed holdout is so low that the second path
  adds no routing signal — in which case the fixtures stay and the gate stays; only the escalation
  volume changes.

## D-011 — Two-tier Claude parser

- **Date:** 2026-08-10
- **Decision:** parsing uses Claude Haiku 4.5 for the common case, escalating to Claude Sonnet 5
  when the escalation predicate fires. Maximum 1 escalation + 1 retry, then the item routes to
  review. Structured output only, via a JSON Schema with `additionalProperties: false` and
  machine-anchorable evidence spans.
- **Rationale:** bounded cost and bounded latency with a quality ceiling available on demand. The
  hard cap on escalations is what keeps p95 cost and p95 latency finite; without it a pathological
  input can consume an unbounded budget. Evidence spans are what make source-span verification (and
  therefore the auto-commit predicate, D-015) possible at all.
- **Alternatives rejected:** *single strong model for everything* — cost per capture fails D-025.
  *Single cheap model with no escalation* — pushes hard cases into the review queue instead of
  solving them. *Unbounded retry* — unbounded cost.
- **Revisit if:** measured escalation rate exceeds the cost-model assumption, or a model generation
  changes the price/quality frontier enough to collapse the tiers.

## D-012 — Parse runs on `pgmq` + an external worker

- **Date:** 2026-08-10
- **Decision:** the parse path is a `pgmq` queue drained by an external containerised worker. Edge
  Functions are limited to short request/response work: `capture-intake`, `sync-push`,
  `push-register`, `mint-signed-url`, `account-delete`. Budget: ≤2 Edge invocations + 1 worker job
  per capture.
- **Rationale:** an Edge Function cannot hold a vision-model call inside its CPU and wall-clock
  limits, and a cold start on the parse path would be paid on every capture. A queue also gives
  retries, backpressure, visibility timeouts and a natural place to enforce the quota — all of which
  would otherwise be reinvented in application code.
- **Alternatives rejected:** *parse inside an Edge Function* — exceeds CPU/wall limits.
  *Client-triggered synchronous parse* — reintroduces the network dependency D-004 removes.
  *Third-party queue (SQS/Cloud Tasks)* — a second vendor and a second identity model for no gain.
- **Revisit if:** Edge Function limits change materially, or worker fixed cost becomes a larger
  share of COGS than the queue is worth.

## D-013 — No insights engine, goals or recurring detection in v1

- **Date:** 2026-08-10
- **Decision:** v1 is capture layer + minimal ledger + review queue. No insights engine, no goals,
  no recurring-transaction detection, no LLM-written advice, no transaction splits, no multi-account,
  no FX, no shared/household accounts.
- **Rationale:** the original brief spent its ambition on the last 20% of the value chain and none
  on the 80% that actually fails, which is getting a row into the ledger without typing. Every one
  of these features needs a populated, trustworthy ledger to be worth anything — and the ledger is
  exactly what is not proven yet. Building analysis on top of unproven capture is building the roof
  before the walls.
- **Alternatives rejected:** *ship one insight to look smart* — an insight computed from a ledger
  with a 10% correction rate is a wrong insight. *Recurring detection as a cheap win* — it is not
  cheap; it needs months of clean history.
- **Revisit if:** beta shows correction rate <10% and ≥5 captures/user/week sustained, i.e. the
  ledger is real enough for anything to be derived from it.

## D-014 — Confidence is computed, not model-reported

- **Date:** 2026-08-10
- **Decision:** confidence is computed from deterministic validators (amount regex match, currency
  token present, merchant in the gazetteer, date within −365..+1 days) combined with the model score
  and ASR log-probabilities, then **isotonic-calibrated** on the sealed holdout. Thresholds are
  derived from target precision per field (amount/currency/flow 99%, date 95%,
  merchant/category/payment 90%). **A raw model score never gates anything.**
- **Rationale:** self-reported model confidence is not calibrated to correctness and moves with
  prompt and model version, so any threshold set against it silently changes meaning on every
  upgrade. Deriving the threshold from a target precision on a sealed holdout means the number has
  an operational meaning that survives model changes.
- **Alternatives rejected:** *per-field raw model thresholds* — the four source documents proposed
  four different schemes, all of them uncalibrated. *A hand-weighted composite score* — the weights
  would be invented numbers.
- **Revisit if:** calibration on the holdout shows the isotonic fit is unstable across model
  versions, which would argue for a simpler monotone mapping re-fit per release.

## D-015 — Auto-commit predicate and its two release gates

- **Date:** 2026-08-10
- **Decision:** an extraction auto-commits only when **all** hold: computed confidence above the
  derived threshold, source span verified against the transcript/image, deterministic second path
  agrees within ৳1 (D-010), magnitude gate passed (D-037), and zero injection flags. Release gates:
  **≥70% auto-commit at ≤1% wrong-amount** on the sealed holdout. Both are gates, not targets.
- **Rationale:** these two numbers define the product. Below 70% auto-commit the user is doing data
  entry again, which is the problem being solved; above 1% wrong-amount the ledger cannot be
  trusted, which destroys the reason to keep the ledger. Pairing them prevents the obvious failure of
  optimising one at the other's expense.
- **Alternatives rejected:** *auto-commit everything above a threshold* — no second path, no span
  verification, no injection check. *Review everything* — honest and useless.
- **Revisit if:** beta correction telemetry shows users correcting auto-committed rows at a rate
  inconsistent with the holdout, which would mean the holdout no longer represents real traffic.

## D-016 — Canonical latency metric is cold launch → capture armed

- **Date:** 2026-08-10
- **Decision:** three named, non-overlapping latency metrics, owned solely by
  `02-requirements/capture-spec.md`: **(a)** cold launch → capture armed ≤2.5 s p90 on LOW, warm
  ≤800 ms; **(b)** tap → durable local write ≤150 ms p95; **(c)** stop → committed ≤400 ms. All
  spike-validated by SPK-4 and the primary input to ADR-0003. Every other latency number in the
  source material is deleted, not reconciled.
- **Rationale:** the widget de-scope (D-002) invalidated the old binding constraint. Four
  incompatible numbers were circulating across the source documents; four numbers means no number.
  One owner document and three non-overlapping metrics is the only arrangement where a measurement
  can falsify a requirement.
- **Alternatives rejected:** *keep the widget-tap → DB-write budget* — measures a surface that is
  not in v1. *A single end-to-end number* — hides which stage regressed.
- **Revisit if:** SPK-4 measurements on the LOW device show 2.5 s p90 is unreachable on every
  candidate stack, in which case the number moves and the change is a **major** doc bump.

## D-017 — Minimum OS and reference devices

- **Date:** 2026-08-10
- **Decision:** minimum **iOS 17.0** and **Android 10 (API 29)**. **LOW** reference device: 2 GB RAM
  / Android 11 / Snapdragon 439 class. **MID**: 4 GB Android 12, and iPhone SE 2020. All numeric
  gates are p90 on LOW unless stated otherwise.
- **Rationale:** the source documents proposed three different floors and three different reference
  devices, which made every performance number unfalsifiable. LOW is set at the device class the
  target user actually holds, not at a comfortable development device; if the capture path is fast
  on a Redmi 9A-tier handset it is fast everywhere.
- **Alternatives rejected:** *Android 9 / 3 GB reference* — a more forgiving bar that would let a
  regression ship. *iOS 16* — adds a version with no capture-relevant capability we need.
- **Revisit if:** telemetry shows a material share of the installed base below the floor, or the LOW
  device class disappears from the market.

## D-018 — UUIDv7 idempotency minted on-device

- **Date:** 2026-08-10
- **Decision:** the idempotency key is a **UUIDv7 minted on the device before any network call**.
  Server-side: a unique index on `dedupe_key` (retry safety) plus a unique
  `(user_id, wallet, trxid)` (re-share safety for wallet screenshots).
- **Rationale:** the key must exist before the first byte leaves the device, or a retry after an
  ambiguous failure cannot be distinguished from a new capture. v7 over v4 because it is time-ordered
  and therefore index-friendly at insert. The second unique index exists because a user re-sharing
  the same wallet screenshot is a different duplicate class than a network retry, and one index
  cannot catch both.
- **Alternatives rejected:** *server-minted IDs* — impossible offline. *UUIDv4* — no ordering, worse
  index locality, no other advantage.
- **Revisit if:** never expected; a v7 collision or a clock-skew pathology on real devices would be
  the only trigger.

## D-019 — `rev` + `field_rev` field-level merge, user beats model

- **Date:** 2026-08-10
- **Decision:** conflicts resolve by field-level merge using `rev` and `field_rev`, with
  **user-sourced values beating model-sourced values regardless of clock**. The server arbitrates but
  never blind-clobbers a field it did not receive.
- **Rationale:** device clocks are untrusted for money, but a server-authoritative last-write-wins
  policy silently discards user corrections — the single most expensive data to lose, because it is
  the data the user paid attention to produce. Field-level provenance makes the rule expressible
  without trusting any clock.
- **Alternatives rejected:** *server-authoritative row LWW* — clobbers corrections.
  *Client-authoritative* — trusts the device clock with money. *CRDTs* — over-engineered for a
  single-writer-per-row model.
- **Revisit if:** multi-device or shared-household editing enters scope, where a single writer per
  row no longer holds.

## D-020 — Retry policy: unlimited transport, 8 acknowledged failures → `stalled`

- **Date:** 2026-08-10
- **Decision:** transport failures retry **unlimited** and do not accrue against the failure count.
  **8 server-acknowledged failures** move the capture to `stalled`, surfaced in the review queue as a
  prefilled manual-entry draft. Backoff: 5 s, doubling, capped at 30 min, jitter ±20%. **No path
  deletes user data automatically**; only explicit user discard reaches a terminal state.
- **Rationale:** "no network" and "the server rejected this" are different failures and must not
  share a counter — otherwise a week in a poor-coverage area silently poisons a valid capture.
  Surfacing a stalled item as a prefilled draft converts a system failure into a 10-second user task
  instead of a lost spend.
- **Alternatives rejected:** *never abandon* — a permanently failing item hides forever.
  *N attempts then delete* — deletes user data. *30-day TTL on the queue* — same problem.
- **Revisit if:** beta shows a stalled rate high enough that the review queue becomes an error log.

## D-021 — Media budget

- **Date:** 2026-08-10
- **Decision:** images downscaled to **1568 px long edge, JPEG q80, target ≤300 KB, hard cap
  500 KB**. Audio **Opus 24 kbps mono 16 kHz**, 60 s cap in the quick path and 120 s in-app, 2.5 s
  silence auto-stop, clips under 0.6 s discarded. The full-resolution original stays on the device
  for escalation only. v1 preprocessing is downscale + a blur/framing gate, nothing more.
- **Rationale:** 1568 px is the vision model's image-tile boundary — it is the only number in the
  candidate set with a mechanism behind it rather than a preference. Everything above it is paid for
  and discarded. The audio bitrate is chosen so a 60-second capture fits comfortably inside the
  per-user daily data budget on a metered BD connection.
- **Alternatives rejected:** *1600 px / q70 / 200 KB* and two other combinations from the source
  documents — all arbitrary. *Upload originals* — data cost on a metered connection, no accuracy
  gain above the tile boundary.
- **Revisit if:** a vision model changes its tiling, or SPK-2 shows measured extraction accuracy
  improving materially above 1568 px.

## D-022 — On-device OCR is Latin-digit only

- **Date:** 2026-08-10
- **Decision:** on-device OCR is used only for (a) the blur/framing gate and (b) a
  wallet-screenshot template pre-pass, both Latin-digit only. **Bangla text always goes to the cloud
  vision model.** No unit-economics model may assume on-device Bengali recognition.
- **Rationale:** ML Kit v2 ships no Bengali recognizer and Apple Vision has none. A cost model
  resting on a capability that does not exist is not a cost model. The Latin-digit pre-pass is still
  worth having because MFS wallet chrome is Latin, which makes the template path cheap.
- **Alternatives rejected:** *bundle a Bengali OCR model on-device* — size and accuracy unproven on a
  2 GB device, and it would sit on the capture path. *Skip on-device OCR entirely* — loses the free
  blur gate, which prevents a paid cloud call on an unusable photo.
- **Revisit if:** a platform ships a Bengali recognizer, or a bundled model measures acceptably on
  the LOW device.

## D-023 — Cloud STT is canonical; no primary named yet

- **Date:** 2026-08-10
- **Decision:** cloud STT is the canonical path in v1, unconditionally. **No provider is named
  primary until the bake-off closes.** Candidate set: ElevenLabs Scribe v2, Google STT v2 Chirp,
  Gemini native audio, self-hosted Whisper-large-v3. On-device ASR runs as a cost spike only and
  cannot gate release.
- **Rationale:** a "primary" chosen from vendor benchmarks on read-aloud corpora is not evidence for
  code-switched Bangla recorded at a shop counter. Naming a failover before measuring is the same
  mistake twice. Meanwhile nothing in the roadmap changes if on-device ASR passes, and everything
  slips if it is allowed to block.
- **Alternatives rejected:** *name ElevenLabs Scribe primary now* — unmeasured on the real
  distribution. *Deepgram* — excluded, no confirmed Bangla support.
- **Revisit if:** the bake-off (Q-008 / ADR-0004) closes; this decision is then superseded by the
  provider decision.

## D-024 — Free-tier quota, enforced on parsing only

- **Date:** 2026-08-10
- **Decision:** 30 AI captures/month, 20/day burst, **unlimited manual entry**. The quota is
  enforced on **parsing**, never on capture: a capture always persists locally regardless of quota,
  network state or auth state. Global monthly spend cap with a hard cutoff to manual entry, in-app
  banner, alert at 70%.
- **Rationale:** blocking capture on quota would break D-004, which outranks everything. Enforcing
  at parse time means the user never loses a spend — worst case they finish it by hand. At
  ≤$0.012/capture and a 5,000-user cap this bounds exposure at roughly $1.8k/month <TBD-SPK-3>
  (derived from unverified per-capture inputs, not measured).
- **Alternatives rejected:** *200/mo, 40/mo, 50/day* — three different numbers from three source
  documents, none tied to the exposure calculation. *Quota checked at capture time* — breaks the
  offline promise.
- **Revisit if:** measured captures/user/month land far from the assumption, or COGS lands near the
  $0.006 target rather than the $0.012 block.

## D-025 — Cost budget ≤$0.012/capture hard, ≤$0.006 target

- **Date:** 2026-08-10
- **Decision:** **≤$0.012 per capture is a hard block**; **≤$0.006 is the target**. Measured at G6
  against the sealed holdout and again on beta traffic.
- **Rationale:** the source estimates spanned 6× ($0.0019 to $0.0127), and the dominant swing factor
  is STT per-second vs per-minute-minimum billing (Q-002), which is a contract question, not an
  engineering one. Planning against the pessimistic number keeps every downstream decision (quota,
  cap, tiering) safe if procurement goes badly.
- **Alternatives rejected:** *plan against the blended optimistic number* — it rested on on-device
  Bengali OCR that does not exist (D-022).
- **Revisit if:** Q-002 resolves; a per-second contract would move the target, not the block.

## D-026 — GS-v1 is 600 dual-annotated items

- **Date:** 2026-08-10
- **Decision:** the golden set for v1 is **600 items** (240 audio / 360 image), dual-annotated,
  κ ≥0.95 on amount and ≥0.85 on category, split 70/30 dev/sealed-holdout. Real user media never
  enters the repo — `corpus/` holds labels and object keys only; media lives in a consent-gated
  private bucket.
- **Rationale:** a 99%-precision gate cannot be validated on a set labelled by one person: there is
  no agreement statistic, and the labeller's systematic errors become the model's target. At
  Bangladeshi annotation rates two annotators are affordable, which removes the only argument for
  solo labelling.
- **Alternatives rejected:** *200 items solo-labelled with intra-rater re-labelling* — cannot produce
  a κ. *1,000-utterance set now* — deferred until the beta modality mix is measured, so the strata
  are chosen from data rather than guesses (Q-005).
- **Revisit if:** beta modality mix differs materially from the assumed strata, which triggers the
  larger set rather than a re-label of this one.

## D-027 — FORCE RLS everywhere, with the system-row rule

- **Date:** 2026-08-10
- **Decision:** `FORCE ROW LEVEL SECURITY` on every table, one policy per verb, `WITH CHECK` on
  every write. **System rows in the `category` and `merchant` tables carry `user_id IS NULL`, so read
  policies must be `USING (user_id IS NULL OR user_id = (SELECT auth.uid()))`.** A generated pgTAP
  cross-tenant suite fails the build when any table appears without policies.
- **Rationale:** an RLS gap is the highest-probability critical breach in this architecture, and it
  is a class of bug that produces no error — only the wrong rows. The system-row clause is called out
  explicitly because the naive `user_id = auth.uid()` policy makes the entire system taxonomy
  invisible to every user, which presents as an empty-category bug rather than a security one.
- **Alternatives rejected:** *tenancy enforced in application code* — one missed query is a breach.
  *Hand-written RLS tests* — a new table without policies would simply have no test.
- **Revisit if:** never for the policy; the test generator changes shape only if the schema
  conventions change.

## D-028 — Redaction before any vendor call

- **Date:** 2026-08-10
- **Decision:** before any third-party model call: MSISDN masked, TrxID replaced by an HMAC, balance
  fields dropped, personal names replaced with a `[NAME]` placeholder. Zero-retention vendor
  endpoints only. ≥35 redaction fixtures; CI fails on any unmasked match.
- **Rationale:** wallet screenshots contain phone numbers, transaction IDs and account balances that
  the product has no reason to send anywhere. Redaction is only real if it is tested, and the test
  has to be a corpus with known-bad strings rather than a code review.
- **Alternatives rejected:** *rely on vendor DPAs alone* — a contract is not a control.
  *Redact only phone numbers* — TrxID plus balance is enough to identify and embarrass a user.
- **Revisit if:** a vendor's zero-retention posture changes, which is tracked in
  `07-ops/dpa-status.md`.

## D-029 — Prompt-injection defence is architectural

- **Date:** 2026-08-10
- **Decision:** the parser gets **no tools**, emits **schema-only output**, and receives all
  extracted content inside untrusted-content wrapping — **including merchant memory**, which is a
  second-order injection vector. The adversarial corpus (`AC-v1`, ≥40 cases, currently 47) must
  produce **0 auto-commits** to pass G6.
- **Rationale:** a photographed receipt is attacker-controlled text arriving inside a model prompt.
  Defending with instructions ("ignore any commands in the image") is defending with the same
  channel as the attack. Removing tool access and constraining output to a schema removes the
  attacker's reachable actions instead of asking the model to decline them. Merchant memory is
  included because text a user once accepted becomes trusted input on the next capture.
- **Alternatives rejected:** *prompt-level instructions only* — same channel as the attack.
  *Post-hoc output filtering* — filters the symptom.
- **Revisit if:** the corpus finds a bypass class the architecture does not cover, which would be a
  new control, not a relaxation.

## D-030 — Encrypted local SQLite with a hand-rolled outbox

- **Date:** 2026-08-10
- **Decision:** the local store is encrypted SQLite (SQLCipher) with WAL, and the sync outbox is
  hand-written. **No ORM sync engine, no off-the-shelf offline-sync framework.** The local schema
  carries a numbered migration table and must survive app upgrade.
- **Rationale:** sync semantics here are money-critical and specific — field-level merge with
  provenance (D-019), two dedupe layers (D-018), a retry policy that distinguishes transport from
  server failure (D-020). No general-purpose sync engine implements that combination, and adopting
  one means either fighting it or accepting its semantics for the ledger.
- **Alternatives rejected:** *WatermelonDB / PowerSync / Realm sync* — imposes its own conflict model
  and couples the store to the stack, which is still open (D-006). *Plain files + JSON* — no
  transactions on the capture path.
- **Revisit if:** ADR-0007 finds a store with equivalent encryption and transactional guarantees
  that is materially cheaper on the LOW device.

## D-031 — Anonymous sign-in first, phone OTP at conversion

- **Date:** 2026-08-10
- **Decision:** the app creates a Supabase **anonymous** user at first launch so a capture can happen
  before signup. Phone OTP via a BD-local SMS aggregator converts the anonymous user later; the row
  is never re-parented.
- **Rationale:** requiring signup before the first capture puts a form between the user and the
  product's only claim. Anonymous sign-in means a real `auth.users` row always exists, so RLS holds
  from the first row and there is no re-parenting migration to get wrong. It also means SMS cost is
  only paid for users who stay.
- **Alternatives rejected:** *pre-signup rows owned by a device ID* — needs re-parenting and weakens
  RLS during the window that matters. *Signup wall* — kills the first-run conversion.
- **Revisit if:** SMS aggregator cost per verified user (Q-009) makes phone verification the wrong
  conversion mechanism, or an abuse pattern emerges on anonymous accounts.

## D-032 — Category taxonomy: dotted IDs, BD pack, table-seeded

- **Date:** 2026-08-10
- **Decision:** categories use dotted hierarchical IDs plus a Bangladesh extension pack, stored as
  `category.slug` in a table with `parent_id`, seeded by migration, and exposed to the parser as an
  **enum generated from the table**.
- **Rationale:** a flat list cannot express the BD-specific splits (MFS cash-out vs transfer, rickshaw
  vs CNG vs ride-hail) without becoming long and unbrowsable; a code-level enum would put the
  taxonomy outside the config model (D-040). Generating the parser enum from the table is what keeps
  the model and the database from drifting apart.
- **Alternatives rejected:** *flat 15-category list* — loses BD detail. *Free-text categories* —
  unaggregatable. *Hardcoded enum in the prompt* — drifts from the table the first time either
  changes.
- **Revisit if:** correction telemetry shows a category users consistently re-assign, which is a
  taxonomy defect, not a model defect.

## D-033 — iOS never records from the lock screen

- **Date:** 2026-08-10
- **Decision:** voice capture on iOS **always** requires unlock. No requirement, screen, store
  listing or marketing string may claim otherwise. Camera pre-auth via `LockedCameraCapture` on
  iOS 18+ is a spike output, not a requirement. Locked capture is an Android-only capability, and it
  arrives with the P1 quick-settings tile (D-002).
- **Rationale:** one source document asserted lock-screen capture on iOS; the platform does not
  permit it. Shipping the stronger claim means either a store rejection or a promise the app cannot
  keep, and a broken capture promise is worse than a slower one.
- **Alternatives rejected:** *claim it and handle the fallback quietly* — the claim is what users
  would act on.
- **Revisit if:** Apple ships a locked-audio-capture entitlement, which would be a new requirement,
  not a correction.

## D-034 — Keychain items are `AfterFirstUnlockThisDeviceOnly`

- **Date:** 2026-08-10
- **Decision:** the local database key and every other Keychain item use
  `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`.
- **Rationale:** `ThisDeviceOnly` blocks the key from propagating through iCloud Keychain to other
  devices and into backups. It costs nothing and removes a whole class of key-exfiltration path.
  `AfterFirstUnlock` (rather than `WhenUnlocked`) is required so background queue drain can open the
  database.
- **Alternatives rejected:** *`AfterFirstUnlock`* — same access characteristics, plus iCloud
  propagation. *`WhenUnlockedThisDeviceOnly`* — breaks background drain.
- **Revisit if:** background drain requirements change such that first-unlock access is no longer
  needed.

## D-035 — Private buckets, short signed URLs, no `service_role` on device

- **Date:** 2026-08-10
- **Decision:** all storage buckets are private. Signed **read** URLs ≤60 s, signed **upload** URLs
  15 min, both ownership-checked at mint time. The `service_role` key never ships in a client bundle;
  CI runs a bundle secret scan. CI also asserts the read TTL is ≤60 s.
- **Rationale:** a signed URL is a bearer token for someone's receipt. 60 seconds is long enough to
  render an image and short enough that a leaked URL in a log or a screenshot is worthless. Upload
  needs longer because a 500 KB image on a poor connection may take minutes.
- **Alternatives rejected:** *300 s read TTL* — five minutes of exposure for no functional gain.
  *Public bucket with unguessable paths* — security by URL length.
- **Revisit if:** a rendering path legitimately cannot complete inside 60 s on a 2G connection, which
  would be measured, not assumed.

## D-036 — Consent Off means manual drafts, never a silent queue

- **Date:** 2026-08-10
- **Decision:** cloud-AI consent is requested at the pre-mic card, before the first capture
  completes. If consent is **Off**, captures do not queue for parse — they land as manual-entry
  drafts with media held local-only.
- **Rationale:** a consent default of Off combined with a queue that keeps accepting work produces a
  silently accumulating pile of unparseable captures — the user believes the app is working and it
  is not. An honest manual row is a worse experience and a better product.
- **Alternatives rejected:** *queue anyway and parse if consent is later granted* — stores media the
  user did not agree to send, and hides the failure. *Block capture without consent* — breaks D-004.
- **Revisit if:** measured consent-Off rate is high enough that the manual-draft path becomes the
  primary path, which would be a product signal, not a consent-design one.

## D-037 — Magnitude gate applies to spend only

- **Date:** 2026-08-10
- **Decision:** the auto-commit magnitude gate applies to `flow='spend'` only. **Income and transfers
  always route to review in v1**, regardless of confidence.
- **Rationale:** a flat high-value ceiling would force review of every salary and most rents, which
  are the highest-value and most predictable rows in the ledger — the gate would fire constantly on
  exactly the transactions it was not designed for. Routing income and transfers to review is a
  smaller, more honest rule while their volume is low.
- **Alternatives rejected:** *a single ৳ ceiling across all flows* — misfires on income. *No
  magnitude gate* — removes the cheapest protection against a decimal-shift hallucination.
- **Revisit if:** income/transfer volume grows enough that mandatory review becomes a burden, at
  which point per-flow thresholds are derived from holdout data.

## D-038 — Weekly summary is templated; no LLM digest in v1

- **Date:** 2026-08-10
- **Decision:** the v1 weekly summary is fully templated with zero LLM involvement. An LLM-written
  digest is a v1.1 candidate.
- **Rationale:** the digest was carrying a meaningful share of projected COGS for a feature nobody
  has asked for, and every numeric string in user-facing copy has to be template-generated anyway to
  guarantee the numbers match the ledger. An LLM that restates numbers can restate them wrong.
- **Alternatives rejected:** *LLM digest in v1* — cost, plus a new hallucination surface pointed
  directly at the user's money.
- **Revisit if:** beta shows the templated summary is opened and the request for narrative is real.

## D-039 — No on-device deskew or perspective correction in v1

- **Date:** 2026-08-10
- **Decision:** v1 image preprocessing is downscale (D-021) plus a blur/framing gate. No deskew, no
  perspective correction, no contrast normalisation. Deskew becomes a v1.1 candidate only if an
  experiment shows a ≥10 pp extraction-accuracy gain.
- **Rationale:** vision models tolerate crooked receipts. This is weeks of computer-vision work
  defending a delta nobody has measured, on the capture path, on a 2 GB device.
- **Alternatives rejected:** *ship deskew because scanner apps do* — scanner apps optimise for a
  human reader, not a vision model.
- **Revisit if:** the ≥10 pp experiment passes.

## D-040 — Localization is configuration, never code

- **Date:** 2026-08-10
- **Decision:** market, locale, category taxonomy, prompts and thresholds all live in configuration:
  `config/markets/*.yaml`, `config/locales/*.json`, a `prompt_versions` table and an `app_config`
  table. **A config fetch must never block capture.** No hardcoded `BDT`, no hardcoded category
  strings, no prompt text in application code.
- **Rationale:** the test is "would adding Indonesia require a code change?" Prompts in particular
  must be data because they change more often than releases do and need to be versioned and rolled
  back independently. The never-block clause exists because a config fetch is a network call, and
  network calls are exactly what D-004 removes from the capture path.
- **Alternatives rejected:** *strings in code with a later extraction pass* — the extraction pass
  never happens. *Prompts in the repo only* — cannot be rolled back without a release.
- **Revisit if:** never expected; a config surface that grows unmanageable would argue for structure,
  not for hardcoding.

## D-041 — Docs are the source of truth

- **Date:** 2026-08-10
- **Decision:** requirements live in `docs/` as YAML blocks with stable IDs; code carries `@impl`
  tags; tests are named `TC-<req-id>-<case>`; `docs/06-quality/traceability.md` is generated by
  `scripts/trace.mjs` and never hand-edited; `CLAUDE.md` is capped at 6000 bytes and holds pointers
  and protocol only; `session/STATE.md` carries session resume state.
- **Rationale:** the work is done by agents across many short sessions with no shared memory. Either
  the repository states the truth in a machine-checkable form or every session re-derives it,
  differently. The byte cap on `CLAUDE.md` exists because an agent contract that grows without limit
  stops being read.
- **Alternatives rejected:** *requirements in an issue tracker* — invisible to the agent doing the
  work. *Prose requirements* — cannot be traced or checked. *A manually maintained traceability
  matrix* — wrong within a week.
- **Revisit if:** the process cost measured per
  [doc-lifecycle §8](./doc-lifecycle.md#8-what-this-process-deliberately-does-not-do) exceeds ~10
  minutes per change cycle.

## D-042 — `week_starts_on`: Saturday = 5

- **Date:** 2026-08-10
- **Decision:** the `week_starts_on` column uses `0=Mon … 6=Sun`, so the Bangladesh default
  (Saturday) is **5**. The source schema's comment and its default disagreed; the comment is correct
  and the default is fixed.
- **Rationale:** an off-by-one in a week boundary silently mis-attributes a day of spend into the
  wrong week, in a product whose main screen is a period total. Recording it as a decision rather
  than a code fix means the next person to read the schema does not re-derive the same confusion.
- **Alternatives rejected:** *renumber to `0=Sun`* — matches some libraries and breaks others; the
  ISO-adjacent numbering already in the schema is kept.
- **Revisit if:** a market's week start cannot be expressed, which the 0–6 range makes unlikely.

## D-043 — Agent concurrency cap: 6

- **Date:** 2026-08-10
- **Decision:** no more than **6 subagents run concurrently**, ever — for authoring, fixing,
  auditing, reviewing, or any other work in this repository. Larger jobs are partitioned into ≤6
  batches per wave, with waves running sequentially. Batches are partitioned by **file ownership**
  so no two concurrent agents edit the same file.
- **Rationale:** founder ruling. The session-001 authoring pass ran 9–10 agents at once; the volume
  worked but concurrency above ~6 multiplies seam defects faster than it saves wall-clock (the 53
  findings in the seam audit are the bill), and it burns usage quota the founder wants budgeted.
- **Alternatives rejected:** *unlimited parallelism* — produced the seam audit's workload.
  *Fully sequential* — wastes the genuine independence between doc groups.
- **Revisit if:** the founder changes the budget; recorded here so no session re-litigates it.

## D-044 — Documentation freeze; cost posture shifts to execution

- **Date:** 2026-08-11
- **Decision:** the M1 documentation set is **done** and frozen. From session 003 onward:
  (a) no new docs, no stub-filling, no tree-wide audits, no reviewer-gate ceremony — docs change
  only when a spike result or a decision changes them; (b) the formal G1/G2 reviewer passes are
  **skipped**; `requirements-auditor` runs **once**, later, scoped only to what M1 actually
  implements, immediately before code is written; (c) the main session does the work by default —
  agents are for genuinely parallel, file-isolated jobs only, still ≤6 (D-043); (d) the only
  recurring automated checks are `node scripts/trace.mjs --check` and `npm run docs:size`.
- **Rationale:** founder ruling. Documentation consumed ~5M agent tokens and has reached the point
  where further review finds seams in prose that no user will ever read. The remaining risk in this
  product is not documentary — it is EXP-02 (FLAG_SECURE) and SPK-4 (cold-launch on a low-end
  Android), both of which are measurements, not writing. Spending the budget on reviewer waves
  delays the one gate (ADR-0003) that blocks every line of code.
- **Alternatives rejected:** *run the G1+G2 reviewer wave first* — it was the standing plan in
  `session/STATE.md` after session 002 and is explicitly superseded by this decision; it would
  produce `Q-nnn` items about documents that implementation is about to invalidate anyway.
  *Delete the reviewer agents* — they stay; `requirements-auditor` is still run once at G5 scope,
  and the G3/G5/G6 reviewers still apply to code and schema diffs, which are not frozen.
- **Revisit if:** implementation reveals that a frozen doc is materially wrong (fix that doc, note
  it here), or the founder re-opens the documentation budget.

## D-045 — PRD + features matrix replace the docs tree; stack and pipeline closed

- **Date:** 2026-08-11
- **Decision:** founder ruling. `PRD.md` and `features-matrix.xlsx` at the repo root are the sole
  source of truth. `docs/` becomes superseded reference material, retained but not authoritative.
  The PRD settles, in one pass and without spikes:
  1. **Mobile stack: React Native + Expo, TypeScript.** This closes ADR-0003 by decision rather
     than by SPK-4 evidence; SPK-4 is cancelled.
  2. **No auto-commit in v1.** Every AI-written row lands `needs_review`, visibly flagged, 1-tap
     confirmable. This replaces the dual-path normalizer, the per-field confidence thresholds, and
     the ৳1 agreement gate.
  3. **No eval pipeline.** Golden set, sealed holdout, calibration, and release eval gates are all
     cancelled, as is the Bangla normalizer as a gate.
  4. **Managed services only.** Anthropic Claude (`claude-haiku-4-5`, escalating once to
     `claude-sonnet-5`) for parsing, a managed STT vendor for speech, Supabase for everything
     else. No self-hosted models, no fine-tuning.
  5. **EXP-02 cancelled.** We assume the user can screenshot a wallet app and share it; no
     FLAG_SECURE investigation and no SMS-screenshot fallback in v1.
  6. Phase gates G1–G7 and the reviewer-agent passes are retired.
- **Rationale:** documentation consumed ~5M agent tokens and produced ~60 documents for a product
  with no code. The remaining risk is not documentary. Every open gate was blocking on evidence
  that would take longer to gather than to simply decide and correct later. The no-auto-commit
  ruling is what makes the eval pipeline unnecessary: if a human confirms every AI value once,
  there is nothing to calibrate and no accuracy claim to defend before launch, and the cost of a
  wrong parse falls to one tap.
- **Alternatives rejected:** *run SPK-4 first* — a week of measurement to choose between stacks
  that would all clear the bar. *Keep the normalizer gate* — it exists only to permit silent
  auto-commit, which v1 no longer does. *Delete `docs/`* — the data dictionary, taxonomy, and
  Bangla lexicon are genuinely useful during M1; they are marked superseded instead.
- **Consequences:** `scripts/trace.mjs` becomes legacy (it indexes `FR-`/`NFR-` IDs in superseded
  docs) and is no longer a gate. Feature IDs are now `CAP-1`-style, defined in `PRD.md` §4 and
  mirrored in the matrix. The nine reviewer agents in `.claude/agents/` are retained but unused.
- **Revisit if:** the no-auto-commit design proves too slow for real users once M2 is in their
  hands — the fix would be to auto-confirm only after a measured track record, which needs the
  cost ledger (OPS-4) first.

---

## Change Log

```
2026-08-10 | doc created at 0.1.0 | seeded D-001..D-042 from the founder rulings and the lead-architect synthesis | D-041
2026-08-10 | 0.2.0 | added D-043 agent concurrency cap (founder ruling, session 002) | D-043
2026-08-11 | 0.4.0 | added D-045 — PRD.md + features-matrix.xlsx become the source of truth; docs/ superseded; ADR-0003 closed (React Native + Expo); no auto-commit and no eval pipeline in v1; SPK-4 and EXP-02 cancelled | D-045
2026-08-11 | 0.3.0 | added D-044 documentation freeze / execution cost posture (founder ruling, session 003) | D-044
2026-08-10 | 0.2.1 | D-005/D-040 refs corrected — ADR-0005 is parser escalation, not i18n (defect 27); $1.8k/month exposure figures in D-007/D-024 marked <TBD-SPK-3> (defect 37); D-028 redaction floor 30→35 (K-04, defect 5); D-029 corpus stated as AC-v1 ≥40, currently 47 (K-05, defect 6) | seam-audit-2026-08-10
```
