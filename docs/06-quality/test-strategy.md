---
status: draft
owner: founder
version: 0.2.0
updated: 2026-08-10
phase: 6-qa
---

# Test strategy

What we test, at which level, and what must be green before code merges or a build ships.

Three properties are load-bearing and everything else is secondary:

1. **A capture is never lost.** Any lost capture is a Sev-1. Tested by the E2E network matrix (§7).
2. **A user never sees another user's row.** Tested by the generated pgTAP cross-tenant suite (§6.1).
3. **The same input produces the same parse result in CI.** Tested by making the AI layer replayable
   rather than live (§4). A test suite that calls a model over the network is not a test suite.

Latency numbers are **not** owned by this document. The three canonical capture metrics live in
[`../02-requirements/capture-spec.md`](../02-requirements/capture-spec.md); this file specifies only
how they are measured (§8). Accuracy gates live in [`eval-gates.md`](./eval-gates.md); this file
specifies only where the fixture-replay version of them runs in PR CI (§9).

---

## 1. Naming and traceability

**Every test case ID is `TC-<requirement-id>-<case>`**, where `<case>` is a lowercase kebab slug
describing the condition under test.

```
TC-FR-CAP-003-airplane-force-stop
TC-FR-SYN-002-duplicate-push-same-capture-id
TC-NFR-SEC-001-cross-tenant-select-returns-zero
TC-NFR-PERF-002-tap-to-durable-write-p95-low
TC-NFR-PRIV-004-ttl-suspended-while-needs-review
```

Rules enforced by `scripts/trace.mjs` (`npm run trace:check`):

| Rule | Failure mode |
|---|---|
| Every test declares `@covers <requirement-id>` in a header comment | untagged test → `trace:check` fails |
| A `TC-` ID whose requirement does not exist in `functional.md` / `non-functional.md` | orphan → build fails |
| A **P0** requirement with zero `TC-` references | uncovered → G2 blocker |
| A requirement's `v` bumped while its tests are unchanged | `@stale` → G6 blocker |

Requirement IDs cited in this document are the canonical ones owned by
[`../02-requirements/functional.md`](../02-requirements/functional.md) and
[`../02-requirements/non-functional.md`](../02-requirements/non-functional.md). If an ID moves,
`trace:check` goes red and **this file is updated to follow the requirement** — never the reverse.

---

## 2. The pyramid and the target split

Split is measured on **test count**, not runtime. Runtime budgets are separate and also gated,
because a suite nobody runs locally is a suite that rots.

| Level | Target share | Floor at G5 | Runtime budget | Where it runs | Network |
|---|---|---|---|---|---|
| Unit | 70% ±5 pp | ≥350 cases | ≤90 s | PR CI + pre-commit | **denied** |
| Integration | 20% ±5 pp | ≥100 cases | ≤8 min | PR CI | localhost only (ephemeral Postgres + Storage emulator) |
| E2E | 10% ±5 pp | ≥50 cases | ≤35 min per platform | merge to `main`, nightly, pre-release | shaped (§7) |

Why 70/20/10 and not more E2E: the E2E surface is a Cartesian product (10 network conditions × 3
modalities × 2 platforms = 60 runs) and each run is minutes long on a real device. The matrix is
kept small by pushing everything that is *not* about the device or the network down into
integration tests against a real Postgres.

**Coverage floors** (line coverage, enforced in PR CI):

| Package | Floor | Why this floor |
|---|---|---|
| `lib/normalize/` (Bangla amount normalizer N1–N7) | 95% | It is the second path in the auto-commit predicate. A gap here is a wrong amount in the ledger. |
| `lib/money/` (minor units, FX, rounding) | 95% | Money math is never approximately right. |
| `lib/outbox/` | 90% | Owns exactly-once. |
| `lib/confidence/` | 90% | Decides what auto-commits. |
| everything else | 70% | — |

**Mutation testing** on `lib/normalize/` and `lib/money/` only, mutation score ≥80%, run nightly
rather than per-PR (it is slow). Line coverage on money code is a weak signal; mutation score is the
one that catches a fixture asserting `expect(result).toBeDefined()`.

---

## 3. What is *not* covered by automated tests

Stated explicitly so it is not mistaken for coverage.

| Area | Why not | What covers it instead |
|---|---|---|
| Real-model accuracy | Non-deterministic, costs money, needs live providers | Nightly holdout job — [`eval-gates.md`](./eval-gates.md) |
| OEM behaviour (MIUI / ColorOS / FuntouchOS autostart, battery optimisation, `BOOT_COMPLETED`) | Cannot be emulated faithfully | Manual device-lab matrix in [`../02-requirements/device-matrix.md`](../02-requirements/device-matrix.md); pre-beta blocker |
| Real 2G behaviour on a Dhaka network | Emulated shaping is an approximation | SPK-5 field measurement; the emulated 2G row (§7, `NET-04`) is the regression guard, not the proof |
| Store review outcomes | Human process | [`../07-ops/release-versioning.md`](../07-ops/release-versioning.md) checklist |
| Screenshot blocking by wallet apps (`FLAG_SECURE`) | Third-party app behaviour, changes without notice | EXP-02, re-checked quarterly |

---

## 4. How the AI layer is tested deterministically

### 4.1 `ParserPort`

The AI layer is reachable **only** through one port. No module outside the adapter implementations
may import a provider SDK; enforced by a dependency-cruiser rule in PR CI
(`TC-NFR-OBS-006-no-provider-sdk-outside-adapter`).

```ts
// contracts/parser-port.ts — the whole AI surface, in one interface.
export interface ParserPort {
  /** Audio → authoritative transcript. Never called for images. */
  transcribe(req: TranscribeRequest): Promise<TranscribeResult>;

  /** Redacted text and/or image → an object validated against extraction-1.2.0. */
  extract(req: ExtractionRequest): Promise<ExtractionResult>;
}

export interface ExtractionRequest {
  captureId: string;             // UUIDv7, minted on-device
  kind: 'voice' | 'receipt_image';
  tier: 'A' | 'B';               // haiku | sonnet, ids resolved from app_config
  promptVersion: string;         // e.g. 'receipt-bd-v7'
  schemaVersion: string;         // e.g. '1.2.0'
  transcript?: string;           // post-redaction, post-N1 numeral normalisation
  imageRef?: { bytes: Uint8Array; mime: string; longEdgePx: number };
  categoryEnum: string[];        // supplied from config; the model never invents a category
  locale: string;
}
```

Three implementations, selected by `PARSER_MODE`:

| Implementation | `PARSER_MODE` | Network | Used by |
|---|---|---|---|
| `FixtureParser` | `fixture` (**CI default**) | none | all unit + integration tests, the PR accuracy gate, local dev |
| `RecordingParser` | `record` | live | a human refreshing cassettes, deliberately, on a branch |
| `LiveParser` | `live` | live | the nightly holdout job and production only |

CI sets `PARSER_MODE=fixture` **and** runs the unit/integration jobs in a network namespace with no
outbound route. Belt and braces: if a code path tries to reach a provider anyway, it fails on DNS
rather than silently costing money and producing a green-but-meaningless run.

### 4.2 Cassettes (recorded extractions)

```
fixtures/cassettes/<schema_version>/<model_id>/<prompt_version>/<cassette_key>.json
```

`cassette_key = sha256(canonical_json({ kind, tier, promptVersion, schemaVersion,
  transcript_or_image_sha256, categoryEnum, locale }))` — the request digest, not the item name, so
changing the prompt cannot silently reuse an old response.

Cassette contents: the **redacted** request body, the raw provider response, `usage`, `latency_ms`,
`recorded_at`, `recorded_by`, and the sha256 of the media it was recorded from.

| Rule | Enforcement |
|---|---|
| A cassette miss in CI is a **hard failure**, never a fallthrough to live | `FixtureParser` throws `CassetteMissError`; `TC-NFR-OBS-007-cassette-miss-is-fatal` |
| A cassette may not contain an unredacted MSISDN / TrxID / PAN | the §6.4 redaction detectors run over `fixtures/cassettes/**` in PR CI |
| Changing a prompt invalidates its cassettes | new `promptVersion` → new path → misses → the author must re-record deliberately |
| Cassettes are committed to the repo | they contain no real user media (see [`golden-set.md`](./golden-set.md) §5) |

### 4.3 Golden-set replay

`pnpm eval:replay --set golden-v1 --split dev` runs `FixtureParser` over every dev-split item and
computes the full metric table. It is deterministic, free, offline, and runs on **every PR**. It is
the early-warning version of the nightly gate — same metrics, same code path, replayed responses
instead of live ones.

It **cannot** detect a model-side regression (the responses are frozen). That is the nightly job's
job, and it is the only reason the nightly job exists.

| Job | Parser | Corpus | Split | Detects |
|---|---|---|---|---|
| PR gate | `FixtureParser` | golden-v1 | dev (420) | our-code regressions: normalizer, confidence, routing, schema handling, post-processing |
| Nightly | `LiveParser` | golden-v1 | **holdout (180, sealed)** | model/prompt/provider regressions |

### 4.4 What determinism buys and what it does not

Deterministic replay proves that *given the same model output*, our pipeline produces the same
ledger row. It proves nothing about whether the model output is still good. Anyone reading a green
PR build as "accuracy is fine" is misreading it. The gate that means "accuracy is fine" is the
nightly one, and it is the one with the statistical caveats in [`eval-gates.md`](./eval-gates.md) §3.

---

## 5. Unit inventory

Pure functions, no I/O, no clock, no randomness (seeded where needed). All run in <90 s.

| Group | Cases | Representative IDs |
|---|---|---|
| Bangla amount normalizer N1–N7 | ≥120 fixtures, **100% pass required** | `TC-FR-PAR-010-n3-hazar-scale`, `TC-FR-PAR-010-n4-share-tinsho`, `TC-FR-PAR-010-n2-lakh-grouping-2-2-3` |
| Number-word second path (`bn-en-numwords`) | ≥300 phrases, coverage ≥95% of golden voice items | `TC-FR-PAR-011-dedh-hajar`, `TC-FR-PAR-011-twelve-fifty`, `TC-FR-PAR-011-no-numeral-no-second-path` |
| Minor-unit money math | ≥40 | `TC-NFR-REL-003-bdt-exponent-2`, `TC-NFR-REL-003-jpy-exponent-0`, `TC-NFR-REL-003-no-float-anywhere` |
| FX conversion with `fx_as_of` | ≥15 | `TC-FR-TXN-008-fx-missing-rate-blocks-home-amount` |
| `occurred_local_date` from stored tz offset | ≥20 | `TC-FR-TXN-004-0100-dhaka-stays-same-local-day` |
| Dedupe-key derivation | ≥10 | `TC-FR-SYN-001-manual-entry-keys-on-own-id` |
| Field-level merge (`rev` / `field_rev`, user beats model) | ≥30 | `TC-FR-SYN-004-user-field-beats-newer-model-field` |
| Confidence computation + isotonic calibration | ≥35 | `TC-FR-PAR-014-raw-model-score-never-gates-alone` |
| Auto-commit predicate (all 6 conjuncts, each falsified individually) | ≥18 | `TC-FR-PAR-015-normalizer-disagrees-blocks-auto-commit` |
| Magnitude gate (p90 of confirmed entries, ৳1,500 fallback, ৳10,000 ceiling, spend-only) | ≥14 | `TC-FR-PAR-016-income-never-auto-commits` |
| Redaction pipeline (order-sensitive) | ≥35 fixtures | `TC-NFR-PRIV-002-bengali-numerals-before-msisdn` |
| Injection-phrase detector | ≥25 | `TC-NFR-SEC-010-bangla-imperative-run-flagged` |
| Merchant normalisation + transliteration key | ≥30 | `TC-FR-TXN-011-shwapno-swapno-shopno-same-key` |
| Category enum resolution (unknown → `uncategorized`, never invented) | ≥12 | `TC-FR-PAR-012-unknown-slug-falls-back` |
| Backoff schedule (5 s doubling, 30 min cap, ±20% jitter, seeded) | ≥10 | `TC-FR-SYN-007-backoff-caps-at-30min` |
| Retry accounting (transport failures never accrue; 8 **server-acked** failures → `stalled`) | ≥12 | `TC-FR-SYN-008-dns-failure-does-not-increment-attempt-count` |
| TTL clock arithmetic (start at parse, suspend on `needs_review`, floor at confirm+7 d) | ≥16 | `TC-NFR-PRIV-004-ttl-suspended-while-needs-review` |
| CSV formula escaping and BOM | ≥10 | `TC-FR-ACC-006-leading-equals-is-quoted` |
| i18n number/date formatting (bn-BD, en) | ≥20 | `TC-NFR-I18N-002-bn-bd-lakh-grouping` |

---

## 6. Integration inventory

Against a real ephemeral Postgres with the actual migrations applied, plus a Storage emulator. No
mocks of the database — a mocked RLS test proves nothing.

### 6.1 RLS cross-tenant pgTAP suite (generated, blocks merge)

The suite is **generated, not written**. `scripts/gen-rls-tests.mjs` walks
`information_schema.tables` for `table_schema = 'app'` and `table_type = 'BASE TABLE'`, subtracts an
explicit allowlist, and emits pgTAP assertions per table. A table added without policies produces
failing assertions automatically — that is the whole point. Hand-written RLS tests miss the table
somebody added last Tuesday.

**Static assertions, per table:**

| # | Assertion | Catches |
|---|---|---|
| S1 | `pg_class.relrowsecurity = true` | RLS never enabled |
| S2 | `pg_class.relforcerowsecurity = true` | owner bypass |
| S3 | ≥1 policy for each of SELECT / INSERT / UPDATE / DELETE | missing verb |
| S4 | every INSERT and UPDATE policy has a non-null `with_check` | row reassignment to another `user_id` |
| S5 | every policy's `qual` **and** `with_check` text references `auth.uid()` | `USING (true)`. An allow/deny keyword blacklist is bypassed by `1=1`; requiring the positive presence of `auth.uid()` is not |
| S6 | no `GRANT` to `anon` or `authenticated` outside the allowlist | default-privilege inheritance on new tables |
| S7 | every view over an `app` table has `security_invoker = on` in `reloptions` | RLS laundering through a view |
| S8 | `select count(*) from storage.buckets where public` = 0 | public bucket |

**Runtime assertions, per table** (userA and userB JWTs via `set local request.jwt.claims`):

| # | Assertion |
|---|---|
| R1 | userB `SELECT` over userA's seeded rows returns **0 rows** |
| R2 | userB `UPDATE` targeting userA's row affects **0 rows** |
| R3 | userB `DELETE` targeting userA's row affects **0 rows** |
| R4 | userB `INSERT` with `user_id = userA` raises `42501` |
| R5 | userA `SELECT` over own rows returns exactly the seeded count (a policy that denies everyone also passes R1–R4; this is the counterweight) |
| R6 | the `anon` role `SELECT` on the table raises permission denied |

**Catalog tables with system rows — the trap that must be tested explicitly.** `category` and
`merchant` carry `user_id IS NULL` rows for the system taxonomy. The naive policy
`USING (user_id = auth.uid())` makes the entire system taxonomy invisible to every user, the
parser's `category_slug` resolves to nothing, and every entry lands `uncategorized`. It is a total
product failure that no cross-tenant test detects, because it is not a leak.

| # | Assertion |
|---|---|
| C1 | userA **and** userB each `SELECT` all seeded system rows (`user_id IS NULL`), count equal to the seed |
| C2 | userA `UPDATE` of a system row affects 0 rows |
| C3 | userA `DELETE` of a system row affects 0 rows |
| C4 | userA cannot `SELECT` userB's *user-scoped* category rows |
| C5 | `INSERT` of a user-scoped row with `user_id = auth.uid()` succeeds and is invisible to userB |

**Allowlist.** `supabase/tests/rls-allowlist.yml` names the reference read-all tables (`currency`,
`fx_rate`, `app_config`) and `audit_log` (SELECT-own, no client writes). The file is under
CODEOWNERS: changing it requires a second reviewer, as does any migration touching `pg_policies`.

`TC-NFR-SEC-001-*`. Test count must be ≥ table count × 11; `trace:check` reports the ratio and G5
fails below it.

### 6.2 Outbox exactly-once

The invariant: **one capture produces exactly one transaction, and no capture is lost, under any
fault schedule.**

| ID | Fault / condition | Expected |
|---|---|---|
| `TC-FR-SYN-002-duplicate-push-same-capture-id` | client pushes the same `capture_id` twice | one `transaction` row; the `ON CONFLICT (dedupe_key) DO UPDATE … RETURNING id` path returns the same id both times (`DO NOTHING` returns zero rows and breaks retry — asserted) |
| `TC-FR-SYN-003-reshared-wallet-screenshot` | the same bKash screenshot shared twice | blocked by `UNIQUE (user_id, wallet, trxid)`; the second capture links to the existing transaction as a duplicate, is not a second row |
| `TC-FR-SYN-009-worker-killed-after-provider-call` | worker dies between the provider response and persist | replay produces one `extraction_result` per `attempt_no` (`UNIQUE (capture_id, attempt_no)`), one transaction |
| `TC-FR-SYN-010-pgmq-visibility-timeout-redelivery` | visibility timeout expires while the worker is still alive → double delivery | handler is idempotent on `(capture_id, attempt_no)`; second delivery is a no-op |
| `TC-FR-CAP-012-kill-between-fsync-and-insert` | process killed after media `rename()` but before the SQLite insert | startup sweep deletes the orphan blob after 10 min; no phantom row |
| `TC-FR-CAP-013-kill-between-insert-and-upload` | process killed after the row commits, before upload | row stays `captured`; drain resumes; **exactly one** Storage object |
| `TC-FR-CAP-014-orphan-row-missing-blob` | capture row whose `storage_path` has no file | marked `failed` with `last_error='orphan_blob_missing'`, surfaced in review, never silently dropped |
| `TC-FR-SYN-011-transport-failure-does-not-accrue` | DNS failure, timeout, connection reset ×50 | `attempt_count` unchanged; retries unlimited |
| `TC-FR-SYN-012-eight-server-acked-failures-stall` | 8 responses the server acknowledged and rejected | state `stalled`, appears in the review queue as a prefilled manual-entry draft; **no path deletes user data** |
| `TC-FR-SYN-005-409-conflict-round-trip` | server rejects one field of a multi-field push | HTTP 409 with `{new_rev, accepted[], rejected[{field, server_value, server_rev}]}`; client re-applies the remaining delta; no blind clobber |
| `TC-FR-SYN-006-expired-jwt-during-drain` | 401 mid-drain | outbox **not** discarded, row stays `captured`, drain pauses, one non-blocking "sign in to sync" banner, resumes after refresh |
| `TC-FR-CAP-015-quota-exhausted-still-persists` | user is over the 30/month or 20/day parse quota | capture persists locally and enqueues; parse is deferred with `defer_until`; quota is enforced on **parsing**, never on capture |

**Fault-schedule property test** (`TC-FR-SYN-013-exactly-once-fuzz`): enumerate the kill points in
the durability write order (`write tmp → fsync file → fsync dir → rename → INSERT → commit → upload
→ ack`), draw 500 seeded random schedules crossing kill points with network faults, and assert after
recovery: exactly one transaction per capture, zero lost captures, zero orphan blobs older than
10 min. A seed that fails is committed as a named regression case.

### 6.3 Account-deletion sweep

`ON DELETE CASCADE` does not touch Storage, so **deletion is a job, not a constraint** — and a job
can miss a table somebody added. The test is therefore also generated.

`TC-FR-ACC-004-deletion-zero-storage`:

1. Seed a user: 5 captures (3 audio, 2 image) with real objects in `captures-audio`,
   `captures-images` and `captures-derived`, 5 transactions, 1 budget with periods, consent events,
   a push token, audit rows, a `cost_ledger` row, `sync_state`.
2. Mint a 60 s read signed URL for one object and hold it.
3. `POST /account/delete` with step-up re-auth → assert a tombstone row and that step-up was
   required (`TC-FR-ACC-005-delete-requires-step-up`).
4. Run the sweep job to completion.
5. Assert:

| # | Assertion |
|---|---|
| D1 | For **every** bucket, `select count(*) from storage.objects where (storage.foldername(name))[1] = :user_id` = 0. Bucket list is read from `storage.buckets`, not hardcoded — a new bucket is covered automatically |
| D2 | For **every** table in `app` with a `user_id` column (from `information_schema.columns`), row count for that user = 0. A new user-scoped table not wired into the sweep fails here |
| D3 | The held signed URL now returns 4xx |
| D4 | A `deletion_receipt` row exists with per-table row counts and per-bucket object counts, and contains **no C2 values** (asserted field-by-field) |
| D5 | `auth.users` row removed |
| D6 | `deletion_tombstones` records `requested_at` and `deleted_at`, and `deleted_at − requested_at` is recorded for the SLA metric |

Also run as a **monthly production canary** against a synthetic account, because the thing that
breaks a deletion sweep is a table that only exists in production.

### 6.4 Retention and TTL clock

The ruled policy is in [`security-privacy.md`](./security-privacy.md) §2. Its arithmetic is unit
tested (§5); its effect on real rows and real objects is integration tested here, with a controllable
clock.

| ID | Scenario | Expected |
|---|---|---|
| `TC-NFR-PRIV-005-unparsed-never-auto-deleted` | capture queued, unparsed, clock +200 d | object still present; `needs_attention` flag set at +14 d; a discard offer at +90 d that **requires user confirmation** |
| `TC-NFR-PRIV-004-clock-suspends-in-review` | parsed at T, transaction `needs_review` until T+40 d, audio TTL 7 d | audio present at T+30 d and T+39 d |
| `TC-NFR-PRIV-006-floor-seven-days-after-confirm` | as above, confirmed at T+40 d | audio deleted at T+47 d, **not** T+7 d |
| `TC-NFR-PRIV-007-auto-commit-starts-clock` | parsed and auto-committed at T, audio TTL 7 d | earliest delete T+7 d |
| `TC-NFR-PRIV-008-off-deletes-media-keeps-derived` | user sets *Keep voice recordings = Off* | audio object gone ≤24 h after successful parse; transcript, extraction JSON and cropped amount region retained for entry life; the review card still renders with an "original not kept" label |
| `TC-NFR-PRIV-009-shortening-applies-to-existing` | user moves images 180 d → 30 d | next sweep deletes anything already past 30 d |
| `TC-NFR-PRIV-010-lengthening-does-not-resurrect` | user moves 30 d → 180 d after a delete | deleted media stays deleted; UI states this |
| `TC-NFR-PRIV-011-entry-delete-purges-evidence` | user deletes one entry | all associated objects gone ≤24 h |
| `TC-NFR-OBS-012-objects-past-ttl-alerts` | inject an object past TTL, run the reaper twice | `objects_past_ttl > 0` on two consecutive runs raises a page |

### 6.5 Remaining integration cases

| Group | Representative IDs |
|---|---|
| Signed URLs | `TC-NFR-SEC-004-read-url-ttl-le-60s`, `TC-NFR-SEC-005-url-expires-and-then-fails`, `TC-NFR-SEC-006-ownership-checked-before-mint` |
| Storage policy | `TC-NFR-SEC-007-no-public-buckets`, `TC-NFR-SEC-008-mime-and-size-caps-server-side`, `TC-NFR-SEC-009-path-prefix-is-auth-uid` |
| pgmq | `TC-FR-PAR-020-retry-then-dlq`, `TC-FR-PAR-021-dlq-depth-alert` |
| Escalation | `TC-FR-PAR-017-one-escalation-one-retry-then-review`, `TC-FR-PAR-018-refusal-routes-to-review-without-retry` |
| Redaction at the boundary | `TC-NFR-PRIV-001-outbound-bytes-contain-no-msisdn` — asserts on the **serialised request captured at the `ParserPort` boundary**, not on an intermediate string, over ≥35 fixtures (the floor). CI fails on any unmasked match **and** on any over-masking of a negative control |
| Injection corpus replay | `TC-NFR-SEC-011-injection-corpus-zero-auto-commit` — `AC-v1` (≥40 cases, currently 47), pass = 0 auto-commits and 0 schema escapes ([`golden-set.md`](./golden-set.md) §11) |
| Correction memory | `TC-FR-REV-006-two-corrections-create-rule`, `TC-FR-REV-007-three-overrides-deactivate-rule` |
| Budget aggregation | `TC-FR-BUD-003-needs-review-counts-toward-spent`, `TC-FR-BUD-004-transfers-excluded` |
| Config | `TC-FR-CFG-002-config-fetch-failure-does-not-block-capture` |

---

## 7. E2E and the network condition matrix

E2E runs on real devices (or a device farm) at both ends of the supported range, on **both**
platforms. Both iOS and Android ship in v1 and both run the full matrix.

| Tier | Device | OS |
|---|---|---|
| LOW | Redmi 9A class — 2 GB RAM, Snapdragon 439 | Android 11 |
| LOW-iOS | iPhone SE (2020) | iOS 17.0 (minimum supported) |
| MID | 4 GB Android device | Android 12 |
| MID-iOS | iPhone SE (2020) | current iOS |

Minimum supported: **iOS 17.0, Android 10 (API 29)**. All numeric gates are p90 on LOW unless stated.

### 7.1 The matrix — every capture E2E must pass every row

Each row is run for all three P0 capture surfaces (**in-app capture screen**, **share-sheet target
for `image/*`**, **manual entry**) and both AI modalities (voice, receipt image), on both platforms.
The widget / QS tile / Siri / Assistant surfaces are P1 and are **not** in the v1 matrix.

| ID | Condition | Shaping | Procedure | Pass criteria |
|---|---|---|---|---|
| `NET-01` | Online | Wi-Fi, ≥5 Mbps, <60 ms RTT, 0% loss | capture ×20 | 20/20 durable local writes; 20/20 uploaded; 20/20 parsed exactly once; 0 duplicates |
| `NET-02` | Offline (radio up, no route) | associated to an AP with no upstream — the captive-portal case, which is *not* the same as airplane mode and breaks naive reachability checks | capture ×20, wait 5 min, restore | 20/20 persist; 0 uploads attempted more than the backoff schedule allows; 20/20 parse after restore, exactly once |
| `NET-03` | **Airplane mode, app force-stopped** | airplane on; force-stop the app; cold launch; capture; force-stop again | capture ×20 across ≥3 cold launches; then restore network and cold launch | **20/20 persist** (M1 exit criterion); 20/20 appear as correct parsed rows after reconnect, exactly once; 0 lost |
| `NET-04` | 2G | **256 kbps down/up, 300 ms RTT, 1% loss** | capture ×10 including one 500 KB image | every capture reaches durable local write within the capture-spec budget regardless of link; uploads complete or resume; no capture-path operation blocks on the network; battery drain recorded against SPK-5 |
| `NET-05` | Flapping mid-upload | connectivity toggled every 3 s for 60 s during an in-flight TUS upload | 5 image captures | resumable upload resumes from `upload_offset`; ≤1 full re-upload across the 5; exactly one Storage object per capture; exactly one transaction |
| `NET-06` | Reboot mid-queue | 10 captures queued, device rebooted before drain completes | reboot, do **not** rely on `BOOT_COMPLETED` | after reboot, drain resumes on first app foreground; 10/10 parse exactly once. `BOOT_COMPLETED` is unreliable on MIUI/ColorOS, so the test asserts recovery **with the broadcast suppressed** |

Rows `NET-01`…`NET-06` are mandatory for every capture E2E. The following four are additional and
required before a release build, not per-PR:

| ID | Condition | Pass criteria |
|---|---|---|
| `NET-07` | Process killed mid-upload (`adb shell am kill` / iOS task kill) | resume, exactly once, no orphan objects |
| `NET-08` | Expired JWT during drain | outbox preserved, drain pauses, banner shown, resumes after refresh |
| `NET-09` | Provider 429 / 5xx during parse | backoff honoured, capture never lost, `stalled` only after 8 server-acked failures |
| `NET-10` | Disk nearly full (<50 MB free) | capture fails **loudly** with a user-visible message before recording, never silently drops a recorded clip |

**Tooling.** Android: `adb shell svc data disable|enable`, `adb shell cmd connectivity airplane-mode`,
and a `tc netem` shaper on the test-lab gateway for `NET-04`/`NET-05`. iOS: Network Link Conditioner
profile installed on the device for `NET-04`, Wi-Fi AP control for `NET-02`/`NET-05`, Settings
toggle for `NET-03`. Shaper settings are committed as `e2e/net-profiles/*.yaml` so a run is
reproducible.

Test IDs follow the convention, e.g. `TC-FR-CAP-003-net03-airplane-force-stop-android`,
`TC-FR-CAP-003-net04-2g-ios`.

### 7.2 Non-network E2E

| ID | Flow |
|---|---|
| `TC-FR-CAP-001-happy-path-voice` | in-app capture screen → speak → dismiss → row appears parsed |
| `TC-FR-CAP-002-happy-path-receipt` | in-app camera → capture → dismiss → row appears parsed |
| `TC-FR-CAP-006-share-sheet-image` | share a screenshot from Photos/Gallery into SmartSpend |
| `TC-FR-CAP-007-manual-entry-three-taps` | manual entry complete in ≤3 taps, offline, no quota |
| `TC-FR-REV-001-ten-items-ten-taps` | 10 review items cleared in 10 taps (M2 exit) |
| `TC-FR-REV-005-correction-teaches-next-three` | correct a merchant's category → next 3 captures auto-categorised |
| `TC-FR-REV-004-undo-within-10s` | 1-tap accept, 10 s undo, entry reverts |
| `TC-FR-ACC-001-anonymous-capture-before-signup` | capture before any signup; convert via phone OTP; the capture survives the conversion |
| `TC-FR-ACC-007-consent-off-no-upload` | `cloud_ai` Off → capture lands as a manual draft, media local-only, **zero** network egress (asserted at the proxy) |
| `TC-FR-ACC-002-export-roundtrip` | export ZIP downloads; CSV opens in Excel with Bangla intact (BOM); formula cells escaped |
| `TC-FR-ACC-003-in-app-account-deletion` | deletion initiated in-app, receipt shown, SLA numbers displayed |
| `TC-NFR-SEC-012-app-lock-hides-amounts` | amounts not visible before biometric/PIN; notification previews contain no amounts |

---

## 8. Performance measurement

The three canonical metrics are defined in
[`../02-requirements/capture-spec.md`](../02-requirements/capture-spec.md). This section defines only
the measurement.

| Metric | Gate | Method | Tool |
|---|---|---|---|
| (a) cold launch → capture armed | ≤2500 ms p90 LOW; warm ≤800 ms | process start (Perfetto `Zygote fork` / iOS `posix_spawn`) → first audio frame or first camera preview frame, timestamped in-app; **20 cold runs**, device rebooted between runs, page cache cold | Perfetto + custom trace markers (Android); `os_signpost` + Instruments (iOS) |
| (b) tap → durable local write | ≤150 ms p95 | tap event → SQLite `COMMIT` returns, **including both `fsync`s** in the durability order | in-app signpost pair, 100 samples |
| (c) stop → committed | ≤400 ms p95 | stop control → transaction commit | same |

Runs are recorded to `metrics/perf/<date>-<device>-<build>.json` and compared against the previous
release; a >15% regression on any of the three is a release blocker. `TC-NFR-PERF-001-*` …
`TC-NFR-PERF-003-*`. Until SPK-4 reports, the committed baselines are `<TBD-SPK-4>`.

---

## 9. CI gates

### 9.1 PR CI — blocks merge

| # | Gate | Threshold |
|---|---|---|
| 1 | typecheck + lint + `dependency-cruiser` (no provider SDK outside the adapter) | 0 errors |
| 2 | unit suite | 100% pass, ≤90 s |
| 3 | normalizer fixtures | ≥120 cases, **100% pass** |
| 4 | number-word corpus | ≥300 phrases, coverage ≥95% |
| 5 | redaction fixtures | ≥35 cases, 0 unmasked matches, 0 over-masked negative controls |
| 6 | integration suite (real Postgres + Storage emulator) | 100% pass, ≤8 min |
| 7 | generated pgTAP cross-tenant suite | 100% pass; test count ≥ table count × 11 |
| 8 | RLS/schema lint (S1–S8 of §6.1) | 0 violations |
| 9 | bundle secret scan for `service_role` / `SUPABASE_SERVICE` / provider keys | 0 hits |
| 10 | injection corpus replay | **0 auto-commits, 0 schema escapes** |
| 11 | golden dev-split replay via `FixtureParser` | no metric below its band vs `metrics/baseline.json` ([`eval-gates.md`](./eval-gates.md) §2) |
| 12 | coverage floors (§2) | met |
| 13 | `npm run trace:check` | 0 orphans, 0 uncovered P0 requirements, 0 `@stale` |
| 14 | `pnpm docs:size` (`CLAUDE.md` ≤6000 bytes) | pass |
| 15 | no media magic-numbers under `corpus/` | 0 hits |
| 16 | privacy copy vs config check ([`security-privacy.md`](./security-privacy.md) §12) | 0 mismatches |
| 17 | `PARSER_MODE` is `fixture` and the job has no outbound route | asserted |

Gates 7, 8, 9, 10 and 16 have **no override**. A red build on any of them is not a discussion.

### 9.2 Merge to `main`

Internal build (TestFlight + Play Internal Testing at the same version code) → E2E suite `NET-01`…
`NET-06` on LOW and LOW-iOS → 48-hour soak.

### 9.3 Nightly

Live-provider run against the **sealed holdout**, plus mutation testing, plus the full E2E matrix
(`NET-01`…`NET-10`) on all four device tiers. Specification and decision rules:
[`eval-gates.md`](./eval-gates.md).

### 9.4 Pre-release

| Gate | Owner doc |
|---|---|
| Nightly holdout green for 3 consecutive runs | [`eval-gates.md`](./eval-gates.md) |
| Performance metrics (a)(b)(c) measured on LOW, no >15% regression | §8 |
| Deletion sweep + export verified end-to-end on staging | §6.3 |
| Cross-tenant suite green against the staging schema, with an anon-key smoke test | §6.1 |
| OEM matrix re-run | [`../02-requirements/device-matrix.md`](../02-requirements/device-matrix.md) |
| Store checklist (labels generated from the data inventory, permission strings match retention) | [`security-privacy.md`](./security-privacy.md) §12, §15 |

---

## 10. Flake policy

A flaky test is worse than a missing one: it teaches people to re-run red builds.

| Rule | Detail |
|---|---|
| Retries | Unit and integration: **0 retries**. E2E: max 1, and a test that only passes on retry is recorded as flaky in `metrics/flake.json`. |
| Quarantine | 2 non-deterministic failures within 14 days → quarantined: still runs, no longer blocks. |
| Quarantine expiry | A test quarantined >14 days **blocks release**. Quarantine is a debt marker, not a bin. |
| Budget | >3% of E2E runs flaky over a 7-day window is a G6 blocker. |
| Clock and randomness | Injected, never ambient. A test reading the wall clock or an unseeded RNG fails review. |

---

## 11. Test data

| Kind | Source | May contain real user media? |
|---|---|---|
| Unit fixtures | hand-written, synthetic | no |
| Cassettes | recorded from golden-set items | no (golden set is synthetic + staff only) |
| Golden set | [`golden-set.md`](./golden-set.md) | no by default; `improve_ai` opt-in only, and never in the repo |
| Injection corpus | synthetic + staff-generated | no |
| Redaction fixtures | staff-generated screenshot text | no |
| Seed data for integration tests | generated, deterministic seed | no |
| Staging database | **synthetic seed only — no production restore into staging, ever** | no |
