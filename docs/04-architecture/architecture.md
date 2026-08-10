---
status: draft
owner: founder
version: 0.2.0
updated: 2026-08-10
phase: 3-architecture
---

# System architecture

SmartSpend is a capture appliance with a ledger attached. The architecture exists to make one
sentence true: **a spend is durably recorded on the device before any network, auth, quota or
config check happens** — and everything expensive, slow or fallible runs afterwards, off the
device, and is allowed to fail without losing the capture.

This document owns: the component map, the three paths (capture, parse, sync), the concrete
Supabase design, and the platform limits that constrain it.

It does **not** own:

| Subject | Owner |
|---|---|
| Table and column definitions | [`../03-domain/data-dictionary.md`](../03-domain/data-dictionary.md), [`../03-domain/domain-model.md`](../03-domain/domain-model.md) |
| Latency numbers and capture requirements | [`../02-requirements/capture-spec.md`](../02-requirements/capture-spec.md) |
| STT, normalizer, parser, confidence, cost | [`ai-pipeline.md`](./ai-pipeline.md) |
| Outbox, push/pull, conflict resolution | [`sync-protocol.md`](./sync-protocol.md) |
| Edge Function / RPC request-response shapes | [`api-contracts.md`](./api-contracts.md) (stub) |
| Metrics, SLOs, alerts | [`observability.md`](./observability.md) (stub) |
| Mobile stack | [`adr/0003-mobile-stack.md`](./adr/0003-mobile-stack.md) — **open** |

Everything here is stack-neutral. Where a capability must be native (Kotlin/Swift) under every
candidate stack, that is stated as a property of the OS, not of a chosen framework.

---

## 1. Component map

```mermaid
flowchart TB
  subgraph DEV["Device — iOS 17+ / Android 10+"]
    direction TB
    UI["Capture surfaces P0<br/>in-app capture screen · share-sheet target image/* · manual entry"]
    WGT["Capture surfaces P1<br/>widget · QS tile · Siri / Assistant"]
    ENC["Media encoder<br/>Opus 24 kbps mono 16 kHz · JPEG q80 1568 px"]
    FS["App-private media store<br/>tmp part-file → fsync → atomic rename"]
    DB[("Encrypted SQLite + WAL<br/>SQLCipher · captures · transactions · outbox")]
    PRE["On-device pre-pass<br/>blur/framing gate · Latin-digit wallet template<br/>NO Bengali OCR"]
    DRAIN["Outbox drain worker<br/>background task · foreground trigger"]
    LEDGER["Ledger / review UI<br/>reads local DB only"]
  end

  subgraph EDGE["Supabase edge — short, stateless, never on the capture path"]
    FN1["capture-intake"]
    FN2["sync-push"]
    FN3["mint-signed-url"]
    FN4["push-register"]
    FN5["account-delete"]
  end

  subgraph SB["Supabase project"]
    PG[("Postgres<br/>schema app · views public · FORCE RLS")]
    Q[["pgmq queue<br/>parse_jobs + DLQ"]]
    ST[("Storage — private buckets<br/>captures-audio · captures-images")]
    CRON["pg_cron<br/>retention reaper · budget recompute · nightly eval"]
    AUTH["GoTrue<br/>anonymous → phone OTP"]
  end

  subgraph WK["Parse worker — containerized, outside Supabase"]
    POLL["pgmq consumer<br/>concurrency 8 · Supavisor txn pool"]
    RED["Redaction<br/>MSISDN · TrxID HMAC · balance · names"]
    STT["STT provider port<br/>primary TBD · failover Google STT v2"]
    NORM["Bangla amount normalizer N1–N7<br/>pre-model and post-model"]
    PARSE["Two-tier parser<br/>Haiku 4.5 → Sonnet 5"]
    CONF["Confidence + auto-commit predicate"]
  end

  subgraph VEN["Vendors — zero-retention endpoints only"]
    V1["STT provider"]
    V2["Anthropic Messages API"]
    V3["FCM / APNs"]
  end

  UI --> ENC --> FS --> DB
  WGT -.P1.-> DB
  UI --> PRE --> DB
  DB --> LEDGER
  DB --> DRAIN
  DRAIN -->|"TUS resumable, signed upload URL"| ST
  DRAIN --> FN1
  DRAIN --> FN2
  DRAIN --> FN3
  FN1 --> PG
  FN1 --> Q
  FN2 --> PG
  Q --> POLL
  POLL --> RED --> STT --> NORM --> PARSE --> CONF --> PG
  POLL --> ST
  STT --> V1
  PARSE --> V2
  POLL --> V3
  CRON --> PG
  CRON --> ST
  AUTH --> PG
```

**Reading the map.** The only arrow that crosses the device boundary starts at `DRAIN`. Nothing
between the capture gesture and `DB` touches the network — that is the property proved in §2.

---

## 2. The capture path — provably zero-network

### 2.1 The claim

> **CP-0.** From the capture gesture to the durable local commit, the process opens zero sockets.
> The commit succeeds with the radio off, with no valid JWT, with the config cache empty, and with
> the app force-stopped since last boot.

"Provably" means the claim is enforced by build-time and test-time gates, not by review. Four
obligations, all of them CI-blocking.

### 2.2 What is on the path

| # | Step | Cost class | Network |
|---|---|---|---|
| 1 | Surface opens; audio session or camera session armed | OS + framework init | none |
| 2 | Encode to Opus / JPEG into `tmp/{capture_id}.part` | CPU | none |
| 3 | `fsync(file)` → `fsync(dir)` → atomic `rename()` into place | I/O | none |
| 4 | `INSERT` capture row + outbox row in one SQLite transaction; `COMMIT` | I/O | none |
| 5 | Acknowledge to the user | — | none |
| 6 | Enqueue local drain trigger (fire-and-forget, after commit) | — | deferred |

`capture.id` is a **UUIDv7 minted on-device at step 2**, before anything can fail. It is the
idempotency key for every later step (see [`sync-protocol.md`](./sync-protocol.md) §8).

The full write-order rationale — why `fsync` before `rename`, why the DB row is last, and how
orphans are reconciled — is in [`sync-protocol.md`](./sync-protocol.md) §3.

### 2.3 What is deliberately NOT on the path

Each of these is a plausible-looking mistake. Each has a stated home elsewhere.

| Tempting to put here | Why it is not | Where it actually lives |
|---|---|---|
| Signed upload URL minting | Network round trip; fails offline | `mint-signed-url`, called by the drain |
| Quota / free-tier check | Quota is enforced on **parsing**, never on capture | Worker, at job pickup |
| `app_config` fetch (thresholds, model ids, prompts) | Config fetch must never block capture | Local cache with compiled-in defaults; refreshed on foreground |
| Auth refresh / anonymous sign-in | A capture must survive an expired or absent session | Drain, opportunistically on every foreground |
| Cloud-AI consent check | Consent gates **queueing for parse**, not persisting | Drain: if `cloud_ai` is Off the row lands as a manual-entry draft, media stays local |
| Bengali OCR | Does not exist on-device (see §4.4 of [`ai-pipeline.md`](./ai-pipeline.md)) | Cloud vision model |
| Analytics / crash-reporter flush | Any SDK that opens a socket on init is a defect on this path | Deferred queue, flushed on foreground |
| Feature-flag evaluation | Same as config | Local cache |

### 2.4 The four proof obligations

**PO-1 — Static: no network dependency reachable from the capture module.**
The capture module declares an import boundary. A CI rule walks the dependency graph from the
capture entry points and fails the build if it reaches any HTTP client, socket API, Supabase client,
analytics SDK or crash-reporter SDK. This is a lint, not a convention: adding the import breaks the
build, not the review.

**PO-2 — Static: no blocking read of remote state.**
Every value the capture path consumes (audio bitrate, image long edge, silence timeout, auto-stop
cap) resolves from a compiled-in constant, overridable only by a value already present in the local
config cache. The config fetcher has write-only access to that cache. A CI rule fails on any read of
a remote value inside the capture module.

**PO-3 — Dynamic: socket count is zero.**
Debug and CI builds install a socket-factory interceptor that counts `connect()` calls. The E2E test
`TC-FR-CAP-001-zero-network` asserts the count is exactly 0 between the `capture_started` and
`capture_committed` markers. This catches transitively-pulled network calls that PO-1 misses (for
example, an OS media framework that phones home).

**PO-4 — Dynamic: it works in the worst state.**
`TC-FR-CAP-001-airplane` runs 20 consecutive captures with the radio off, the app force-stopped
before each, the device rebooted once mid-run, and the stored JWT expired. Pass bar: 20/20 rows
present in the local DB after the run, and 20/20 appear in Postgres exactly once after reconnect.
This is an M1 exit criterion.

**Consequence for ADR-0003.** PO-1 forbids any capture-path component that cannot be dependency-
audited. Combined with the cold-launch-to-armed budget it is the strongest input to the mobile-stack
decision; see [`adr/0003-mobile-stack.md`](./adr/0003-mobile-stack.md).

### 2.5 Failure semantics on the capture path

| Failure | Behaviour |
|---|---|
| Disk full before `rename` | Capture aborts with a specific error before any DB row exists; nothing half-written |
| Process killed between `rename` and `COMMIT` | Media file orphaned; startup sweep deletes orphans older than 10 minutes |
| Process killed after `COMMIT` | Row exists, drain picks it up on next foreground |
| Media file missing at drain time | Row marked `failed` with `last_error='orphan_blob_missing'`, surfaced in review as a prefilled manual entry — never silently dropped |
| No auth session at all | Row is written anyway; drain pauses with a single non-blocking "sign in to sync" banner |

---

## 3. The parse path — upload, queue, worker, model, extraction, transaction

The parse path is everything after the local commit. It is allowed to be slow, allowed to retry, and
allowed to fail — because the capture is already safe.

```mermaid
sequenceDiagram
  autonumber
  participant D as Device drain
  participant MU as Edge mint-signed-url
  participant S as Storage private
  participant CI as Edge capture-intake
  participant PG as Postgres
  participant Q as pgmq
  participant W as Parse worker
  participant V as Vendors

  D->>MU: request upload URL {capture_id, kind, bytes, sha256}
  MU->>PG: verify ownership + quota headroom
  MU-->>D: signed upload URL (15 min TTL)
  D->>S: upload PUT — TUS resumable after one transport failure or any asset over 1 MB, 512 KB chunks (5 MB on Wi-Fi), Idempotency-Key = capture_id
  D->>CI: POST capture-intake {capture_id, storage_path, sha256, kind, captured_at, tz_offset}
  CI->>PG: BEGIN; upsert capture row; pgmq.send(parse_job); COMMIT
  CI-->>D: 202 {request_id}
  Q-->>W: read_with_poll(visibility 180 s)
  W->>S: service_role read of media
  W->>W: redact → STT / vision → normalizer pre-pass
  W->>V: STT call (audio) — zero-retention endpoint
  W->>V: Tier A parse (Haiku 4.5), escalate to Tier B (Sonnet 5) if predicate holds
  W->>W: normalizer post-pass; confidence; auto-commit predicate
  W->>PG: BEGIN; insert extraction_result; upsert transaction ON CONFLICT (dedupe_key); update capture.state; COMMIT
  W->>Q: pgmq.archive(msg_id)
  W->>V: push notification (parse_complete | needs_review)
  D->>PG: next sync_pull returns the transaction row
```

### 3.1 Stage contract

| Stage | Owner | Trigger | Timeout | On failure |
|---|---|---|---|---|
| Upload | Device | Drain, connectivity present. TUS resumable after one transport failure or for any asset over 1 MB (K-14) | 30 s per chunk — 512 KB chunks, 5 MB on Wi-Fi | Resume from `upload_offset`; unlimited transport retries |
| Intake | `capture-intake` | Upload complete | 10 s | Device retries with same `capture_id`; insert is idempotent |
| Enqueue | Postgres | Same transaction as the capture upsert | — | Cannot partially fail — `pgmq.send` is transactional with the row insert |
| Pickup | Worker | `pgmq.read_with_poll` | Visibility 180 s | Message reappears after visibility expiry; `attempt_count` increments |
| Redaction | Worker | Before any vendor call | — | Unmasked-match assertion fails the job closed, never open |
| STT / vision | Worker | Per modality | STT 60 s; Tier A 30 s; Tier B 90 s | See escalation bound in [`ai-pipeline.md`](./ai-pipeline.md) §6 |
| Persist | Worker | Extraction validated | 10 s | Transaction rolls back; message returns to queue |
| Notify | Worker | After commit | 10 s | Best-effort; a lost push never loses the row |

### 3.2 Invariants

1. **The queue entry and the capture row commit together.** `pgmq.send()` runs inside the same
   Postgres transaction as the capture upsert, so there is no window where a row exists with no job
   or a job exists with no row. This is the single strongest reason to use `pgmq` rather than an
   external broker.
2. **Delivery is at-least-once; application is idempotent.** The worker may process the same message
   twice (visibility expiry, crash after vendor call). The `ON CONFLICT (dedupe_key) DO UPDATE`
   upsert makes the second application a no-op that returns the same transaction id. See
   [`sync-protocol.md`](./sync-protocol.md) §8.
3. **Every attempt is retained.** `extraction_result` is append-only and keyed
   `(capture_id, attempt_no)`. A parse can be replayed against a new prompt version and diffed.
4. **Nothing is silently dropped.** After the escalation and retry bound is exhausted the row goes to
   `needs_review` as a prefilled draft. After 8 **server-acknowledged** failures it becomes
   `stalled` and appears in the review queue. Only an explicit user discard reaches a terminal state.
5. **Quota is enforced here, never at capture.** At pickup the worker checks the user's monthly and
   daily AI-capture counters. Over quota → the job is parked at `capture.state='queued'` with
   `defer_until` set, and the user sees a banner. Manual entry is always available and never counted.
6. **Consent is enforced before enqueue.** If `cloud_ai` consent is not granted the drain never
   creates a parse job; the capture becomes a manual-entry draft with media local-only.

### 3.3 Degradation ladder

| Condition | Response | Accuracy impact |
|---|---|---|
| No connectivity | Capture persists locally; nothing else runs | none (deferred) |
| Vendor 5xx / timeout | Retry with backoff inside the escalation bound | none |
| Vendor hard-refuses (`stop_reason: "refusal"`) | `parse_status='refused'`, no retry, straight to review | manual |
| Monthly cost cap breached | Job parked with `defer_until`; parsed later with the same models | **zero by construction** — the tradeoff is latency, not accuracy |
| User over free-tier quota | Same as above, plus in-app banner at 70% and at cutoff | zero |
| STT primary down | Named failover to Google STT v2 (ADR-0004) | measured by SPK-1 |
| Everything down | Review queue shows a prefilled manual draft with the evidence attached | manual |

---

## 4. The sync path

Full protocol in [`sync-protocol.md`](./sync-protocol.md). The architectural summary:

- **Ownership.** The device owns a capture until the server acknowledges it. Postgres owns a
  transaction's canonical state thereafter. There is no third owner and no CRDT.
- **Push.** `POST /rpc/sync_push`, a Postgres function invoked through PostgREST. PostgREST cannot
  express conditional per-field merge, which is why this is a function and not a table write.
  Per-field acceptance on `rev` + `field_rev`, with user-source beating model-source regardless of
  clock. Any rejection returns HTTP 409 with the server's values so the client can re-apply its
  remaining delta. The server never blind-clobbers.
- **Pull.** Cursor `(updated_at, id)` stored per `(user_id, device_id, table_name)` in `sync_state`,
  served by `INDEX ON <table>(user_id, updated_at, id)`, 500 rows per page, `has_more` + next cursor.
- **Tombstones.** `deleted_at` rows are returned by pull and retained 180 days, then hard-deleted by
  the retention sweep. A client whose cursor is older than 180 days is forced into a full resync.
- **Media never syncs.** Only rows sync. Media moves once, device → Storage, and is read back only
  through a ≤60 s signed URL when a review card needs it.

---

## 5. Supabase architecture

### 5.1 Schema ownership and roles

| Object | Location | Reachable by |
|---|---|---|
| Domain tables | schema `app` | `service_role`, `migrator` |
| Client-facing views | schema `public`, `WITH (security_invoker = on)` | `authenticated` |
| Reference tables (`currency`, `fx_rate`, `app_config`) | `app`, read-all view in `public` | `authenticated` read, `service_role` write |
| Append-only logs (`extraction_result`, `audit_log`) | `app` | `authenticated` read of own rows only; no client writes |
| Migrations | `supabase/migrations/`, forward-only, applied by CI | `migrator` |

Roles:

| Role | Purpose | RLS |
|---|---|---|
| `anon` | Nothing. `REVOKE ALL … FROM anon` plus `ALTER DEFAULT PRIVILEGES … REVOKE ALL` so new tables do not silently re-inherit grants | n/a |
| `authenticated` | Device sessions, including anonymous sign-in | enforced |
| `service_role` | Worker and Edge Functions only. Never in a mobile bundle; CI bundle scan blocks the build on a match | bypasses |
| `migrator` | Migrations and backfills | `BYPASSRLS` — required because `FORCE RLS` applies to the table owner and would otherwise silently zero-row every backfill |

**Anonymous sign-in is what makes RLS hold at first launch.** A real `auth.users` row exists before
the first capture, so `user_id` is never null and no row ever needs re-parenting at signup. Phone OTP
converts the anonymous user later (ADR-0009).

### 5.2 RLS policy shape

Every table: `ENABLE ROW LEVEL SECURITY` **and** `FORCE ROW LEVEL SECURITY`. One policy per verb.
`WITH CHECK` on every write — without it a user can reassign a row to another `user_id`.

**Shape A — user-owned** (`account`, `capture`, `transaction`, `transaction_split`, `budget`,
`budget_period`, `merchant_category_rule`, `device_push_token`, `sync_state`, `cost_ledger`,
`extraction_result`):

```sql
CREATE POLICY p_sel ON app.transaction FOR SELECT
  USING (user_id = (SELECT auth.uid()));
CREATE POLICY p_ins ON app.transaction FOR INSERT
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY p_upd ON app.transaction FOR UPDATE
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY p_del ON app.transaction FOR DELETE
  USING (user_id = (SELECT auth.uid()));
```

`(SELECT auth.uid())` rather than bare `auth.uid()` — the subquery form is evaluated once per
statement instead of once per row.

**Shape B — catalog with system rows** (`category`, `merchant`). **This is the trap.** System rows
carry `user_id IS NULL`. A naive `user_id = auth.uid()` read policy makes the entire system taxonomy
invisible to every user, the parser's `category_slug` resolves to nothing, and every transaction
lands uncategorised — a total product failure that no test of "can user B read user A's rows" will
ever catch.

```sql
CREATE POLICY p_sel ON app.category FOR SELECT
  USING (user_id IS NULL OR user_id = (SELECT auth.uid()));   -- system rows stay visible
CREATE POLICY p_ins ON app.category FOR INSERT
  WITH CHECK (user_id = (SELECT auth.uid()));                 -- but cannot be created
CREATE POLICY p_upd ON app.category FOR UPDATE
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY p_del ON app.category FOR DELETE
  USING (user_id = (SELECT auth.uid()));
```

**Shape C — reference, read-all** (`currency`, `fx_rate`, `app_config`): `SELECT USING (true)`;
writes `service_role` only. These carry no user data by construction — a CI assertion enforces that
no column in a Shape C table is nullable-user-scoped.

**Shape D — append-only log** (`audit_log`): `SELECT USING (user_id = (SELECT auth.uid()))`, no
client write policy at all.

Child tables carry a denormalised `user_id` so no policy needs a join. Workers use `service_role` and
pass `user_id` explicitly on every statement.

**CI gates (all merge-blocking):**

1. A **generated** pgTAP suite walks `information_schema.tables`. For every table it asserts a user-B
   JWT reads 0 of user-A's rows and fails INSERT/UPDATE/DELETE against them. A new table with no
   policy fails the build automatically — the suite is generated, so it cannot fall behind the schema.
2. A companion assertion for Shape B: user B **must** read the system rows. This is the only gate
   that catches the trap above.
3. Schema lint: 0 rows where `rowsecurity = false`; ≥1 policy per table per verb; every view
   `security_invoker`; reject any policy whose `USING`/`WITH CHECK` does not reference `auth.uid()`
   (a `USING (true)` blacklist is trivially bypassed by `1=1`), with Shape C tables on an explicit
   allowlist.
4. Bundle secret scan for `service_role` / `SUPABASE_SERVICE`.
5. Any migration touching `pg_policies` requires a second reviewer.

### 5.3 Storage layout and signed-URL policy

Six buckets — the complete inventory, kept in union with
[`../06-quality/security-privacy.md`](../06-quality/security-privacy.md) §7:

| Bucket | Contents | Public | Path |
|---|---|---|---|
| `captures-audio` | Opus voice notes | no | `{user_id}/{YYYY}/{MM}/{capture_id}.opus` |
| `captures-images` | Downscaled receipt / wallet images | no | `{user_id}/{YYYY}/{MM}/{capture_id}.jpg` |
| `captures-derived` | Derived artifacts that outlive the original — the cropped amount region (≤64 KB), so a review card survives media expiry | no | `{user_id}/{YYYY}/{MM}/{capture_id}.{ext}` |
| `exports` | Generated export ZIPs | no | `{user_id}/{export_id}.zip` |
| `corpus-golden` | Sealed golden-set media (GS-v1) for the eval pipeline | no | corpus-managed, not user-pathed |
| `corpus-improve-ai` | Per-capture "Improve AI" opt-in donations; revocable, own 365-day TTL (ADR-0008) | no | `{user_id}/{YYYY}/{MM}/{capture_id}.{ext}` |

`storage.objects` RLS: `(storage.foldername(name))[1] = auth.uid()::text`. MIME type and size caps
are enforced server-side, not trusted from the client.

| URL kind | TTL | Minted by | Notes |
|---|---|---|---|
| Upload | 15 min | `mint-signed-url` after an ownership + quota-headroom check | One per capture; the device never holds a bucket-wide credential |
| Review read | **≤60 s** | `mint-signed-url` after an ownership check | CI asserts the configured read TTL is ≤60 s |
| Export download | 24 h | `account-delete` / export job, behind step-up auth | Single-use, logged as a consent-relevant event |
| Worker read | n/a | Worker uses `service_role` directly | No URL is minted at all |

CI asserts `select count(*) from storage.buckets where public` is 0.

**Storage has no lifecycle rules.** Retention is therefore a job we own, not a bucket setting — see
§5.7. **PITR does not cover Storage objects**, so a storage delete is immediate and irreversible;
account deletion deletes Storage first, then rows, then writes a deletion receipt.

### 5.4 Edge Function boundaries

Five functions. All of them are short, stateless, and hold no media.

| Function | Does | Must not |
|---|---|---|
| `capture-intake` | Auth, validate, upsert capture row, `pgmq.send` in the same transaction, return `request_id` | Call any AI vendor; touch media bytes |
| `sync-push` | Invoke the `sync_push` Postgres function; translate rejections to HTTP 409 | Contain merge logic — that lives in the function, next to the data |
| `mint-signed-url` | Ownership check, quota-headroom check, mint upload (15 min) or read (≤60 s) URL | Mint a URL for a path it has not ownership-checked |
| `push-register` | Upsert `device_push_token` | — |
| `account-delete` | Tombstone the account, enqueue the deletion job, return the SLA | Perform the deletion inline — it is a job, not a request |

**Budget: ≤2 Edge invocations plus 1 worker job per capture.**

**Why Edge Functions are off the capture path.** Capture is local-only, so this is nearly vacuous —
but it is worth stating as a rule because the tempting mistakes in §2.3 all take the form "just call
a tiny function first". A 200–500 ms cold start on the capture path would blow the tap-to-durable-
write budget on its own, and it would make capture depend on connectivity, which is the one thing the
product may never do.

**Why Edge Functions are off the parse path.** This is the load-bearing one.

### 5.5 The queue: pgmq plus an external worker

**Decision: `pgmq` for the queue, a containerized worker for the consumer.** The consumer is
deliberately not an Edge Function.

*Why `pgmq` and not an external broker (SQS, Redis, Cloud Tasks):* transactional enqueue. The job and
the capture row commit or roll back together. Every external broker forces a two-phase problem —
either an outbox table on top of Postgres (which is what `pgmq` already is) or a window where the row
and the job disagree. `pgmq` also gives visibility timeouts, archival for post-hoc inspection, and
one fewer vendor.

*Why the consumer cannot be an Edge Function:* four independent reasons, any one of which is
sufficient.

| Constraint | Value | Why a vision parse cannot live inside it |
|---|---|---|
| CPU time per invocation | ~2 s | Image handling, hashing and JSON-Schema validation alone approach it; the wall-clock waiting for a vendor is not the binding limit, the CPU is |
| Wall clock per invocation | ~150 s request, up to ~400 s with background tasks `<TBD-Q-002>` | A Tier-B vision call is budgeted at 90 s and may be preceded by a 60 s STT call and followed by a retry. The worst legal path exceeds the ceiling |
| Request body | 10 MB | Not fatal by itself, but it forbids ever proxying media through a function — which removes the main reason one might want a function here |
| Cold start | 200–500 ms | Paid per job, on every job, for a workload that is inherently batched |

Two more, which are about semantics rather than limits and which matter more in practice:

- **Backoff and rate limiting cannot be expressed.** `pg_cron` + `pg_net` can fire a request; they
  cannot express exponential backoff with jitter, per-provider concurrency caps, a circuit breaker,
  or a dead-letter policy. Those are stateful behaviours that belong in a process that stays alive.
- **Escalation is stateful.** Tier A → Tier B with a max-one-escalation-plus-one-retry bound is a
  small state machine per job. Encoding it as a chain of function invocations means the bound lives
  in the database and every hop pays cold start, auth and connection setup again.

*Worker shape.* Container on Fly.io (or Cloud Run); pooled connection via **Supavisor transaction
mode** (a long-lived worker holding direct Postgres connections is the standard way to exhaust the
connection limit); concurrency capped at 8; owns retry, backoff, provider rate limiting and DLQ.
`pgmq` visibility timeout is 180 s — comfortably above the longest legal job — because a visibility
timeout shorter than the job duration produces silent double-processing.

*Failure containment.* The worker is stateless and horizontally scalable. If it is down, jobs
accumulate in `pgmq` and nothing is lost; the alert is `outbox_oldest_age > 6 h`. If it crashes
mid-job, the message reappears and the idempotent upsert makes reprocessing safe.

### 5.6 Push notifications

Worker → FCM (Android) + APNs (iOS) on three events: `parse_complete`, `needs_review`,
`budget_threshold`. Tokens live in `device_push_token`, one row per `(user_id, device_id)`.

Rules, from the threat model:

- **Notification previews never contain amounts, merchants or balances.** "1 spend ready to check",
  not "৳1,250 at Shwapno". A lock-screen preview is visible to anyone holding the device, and shared
  devices are common in the target market.
- Push is best-effort. A lost notification never means a lost row — the ledger is reconciled by
  `sync_pull`, not by push.
- Push registration is requested on day 7, after the first weekly summary exists, never at launch.

### 5.7 Retention, deletion and the reaper

Supabase Storage has **no lifecycle rules**, so the retention job is the only mechanism.

`pg_cron` job `retention-reaper`, hourly, 500 objects per batch, idempotent: delete the Storage
object, then the row, then write a `deletion_tombstone`. Page when `objects_past_ttl > 0` on two
consecutive runs.

TTL rules (settled by the review panel, restated here because the reaper implements them):

- The clock starts at **successful parse**, never at capture.
- The clock is **suspended** while the row is `needs_review` or provisional.
- Nothing expires sooner than **7 days after confirmation**.
- Audio: 7 d default, user-settable 30 d or Off. Images: 180 d default, settable 30/180/Off.
- **Unparsed captures are never auto-deleted**: 14-day in-app warning, 90-day user-confirmed discard.
- Derived data — transcript, cropped amount region, extraction JSON — lives for the life of the
  entry, so a review card is never evidence-less. Expired originals are labelled "original expired".

Account deletion is a **job, not a constraint**: `ON DELETE CASCADE` does not touch Storage.
`POST /account/delete` → tombstone → sweep deletes the Storage prefix `{user_id}/` → deletes rows →
writes a deletion receipt. Verified by an integration test asserting zero objects remain under the
prefix. Published numbers: Storage ≤24 h, DB ≤30 d, backup horizon 7 d.

### 5.8 How AI provider keys stay off the device

The device never holds a provider credential, and there is no code path by which it could.

| Secret | Lives in | Reaches the device? |
|---|---|---|
| STT provider key | Worker container env, injected from the platform secret store | Never |
| Anthropic API key | Worker container env | Never |
| Supabase `service_role` | Edge Function env + worker env | Never — CI bundle scan blocks the build on a match |
| Supabase anon key | Mobile bundle | Yes, by design — it is a public identifier and grants nothing without a JWT |
| FCM / APNs server credentials | Worker env | Never |
| SQLCipher DB key | Device Keychain / Keystore, hardware-backed, `AfterFirstUnlockThisDeviceOnly`, non-syncable | Device-only, never leaves |

Structural consequences:

1. **The device never calls a vendor.** Every vendor call originates in the worker. There is no
   "call the model directly to save a hop" option, and the architecture makes that impossible rather
   than discouraged.
2. **Media reaches the vendor only after redaction.** The worker is also where redaction runs, so the
   key boundary and the PII boundary are the same boundary.
3. **Key rotation is a worker redeploy.** No app release, no forced upgrade, no stranded old clients.
4. **The blast radius of a stolen device is one user's local data**, protected by app lock and a
   device-bound key — not an API budget.

Model ids, prompt versions and thresholds live in `app_config` and `prompt_versions`, never
hardcoded, so the parser can be re-pointed without shipping an app build.

---

## 6. Supabase limits that will bite us

Vendor-documented values as of 2026-08-10. Re-verified at gate G3 and recorded with dates in
[`../07-ops/pricing-snapshot.md`](../07-ops/pricing-snapshot.md).

| # | Limit | Where it bites | Mitigation |
|---|---|---|---|
| 1 | Edge Function CPU ~2 s per invocation | Any image decode, hash or re-encode in a function | No media work in functions. Downscale on device, re-encode in the worker |
| 2 | Edge Function wall clock ~150 s / ~400 s with background tasks `<TBD-Q-002>` | Cannot hold STT + Tier A + escalation + retry | Parse runs in the containerized worker off `pgmq` (§5.5) |
| 3 | Edge Function request body 10 MB | Proxying media through a function | Direct-to-Storage TUS upload with a signed URL; functions see metadata only |
| 4 | Edge Function cold start 200–500 ms | Latency budget, if a function were ever on the capture path | Capture is local-only; intake tolerates cold start because it is post-commit |
| 5 | **Storage has no lifecycle rules** | Retention promises in the permission strings are a legal commitment with no platform mechanism behind them | `retention-reaper` `pg_cron` job (§5.7), alerting on `objects_past_ttl > 0` |
| 6 | **PITR does not cover Storage objects** | "We can restore it" is false for media | Storage deletes are immediate and irreversible; publish that; delete Storage before rows so a partial failure leaves rows, not orphaned objects |
| 7 | DB backup retention 7 days on Pro (plan-dependent) | Deletion SLA and incident recovery both assume it | Publish 24 h / 30 d / 7 d explicitly; never promise instant erasure |
| 8 | Direct Postgres connection exhaustion | A long-lived worker with a pool will take the project down under load | Supavisor **transaction** mode, worker concurrency capped at 8 |
| 9 | `FORCE RLS` applies to the table owner | Migrations and backfills silently affect 0 rows | Dedicated `migrator` role with `BYPASSRLS` |
| 10 | Default privileges re-grant on new tables | Every new table is readable by `anon` until someone remembers to revoke | `ALTER DEFAULT PRIVILEGES … REVOKE ALL ON TABLES FROM anon, authenticated` |
| 11 | `auth.uid()` re-evaluated per row in policies | Sequential scans on large tables | `(SELECT auth.uid())` everywhere; enforced by the policy lint |
| 12 | PostgREST cannot express conditional per-field merge | Sync would degrade to last-write-wins and clobber user corrections | `sync_push` is a Postgres function invoked via RPC |
| 13 | pgmq visibility timeout shorter than job duration | Silent double-processing of vision calls — double cost, duplicate rows | Visibility 180 s > longest legal job; idempotent upsert as the second line of defence |
| 14 | Free-tier project pause after inactivity | A paused project during beta looks like total data loss | Paid plan before beta; uptime check independent of Supabase status |
| 15 | Egress beyond the plan allowance is billed per GB | Images dominate; every review-card read re-downloads through a signed URL | 1568 px / q80 / ≤300 KB cap; cache the cropped amount region locally so review does not re-fetch the original |
| 16 | Auth SMS/OTP rate limits and per-message cost | Phone OTP is the conversion step | BD-local SMS aggregator, per-phone throttle, OTP expiry ≤600 s |
| 17 | Realtime is not a delivery guarantee | Tempting shortcut for "transaction is ready" | Not on the critical path; `sync_pull` is the source of truth, push is a nudge |

---

## 7. Deployment topology

| Environment | Supabase | Worker | Data |
|---|---|---|---|
| `local` | CLI stack in Docker | Local container | Seeded synthetic only |
| `staging` | Separate project, same region | Separate Fly app | Synthetic seed only — **no production restore into staging** |
| `prod` | Paid project, region per ADR-0008 | Fly app, ≥2 machines | Live |

- Migrations are forward-only and deploy **ahead of** the app, staying backward-compatible for one
  release. `app_config` flags gate anything an old client cannot render.
- Rollback is flag-off for behaviour and forward-only migration for schema. Schema is never rolled
  back.
- Both stores ship from the same version code: TestFlight and Play Internal Testing in parallel,
  48-hour internal soak, staged rollout (Play 10% → 50% → 100%, iOS phased).
- Region is a config token (`ai_region`, storage region), never hardcoded, so a localization mandate
  is a migration rather than a rewrite (ADR-0008).

---

## 8. Open markers

| Marker | Question | Closed by |
|---|---|---|
| `<TBD-Q-002>` | Exact Edge Function wall-clock ceiling and background-task semantics on the current plan | Re-read of vendor docs at G3, recorded in `../07-ops/pricing-snapshot.md` |
| — | Data residency region | [`adr/0008-media-residency-retention.md`](./adr/0008-media-residency-retention.md), Q-003 |
| — | Mobile stack, which decides how much of §2 is native | [`adr/0003-mobile-stack.md`](./adr/0003-mobile-stack.md), SPK-4, Q-001 |

Every marker above has a matching entry in
[`../90-process/open-questions.md`](../90-process/open-questions.md).
