---
status: draft
owner: founder
version: 0.2.1
updated: 2026-08-11
phase: 3-architecture
---

# Sync protocol — outbox, push/pull, conflict resolution

The sync layer has one job: **make it impossible to lose a capture, and impossible to silently
overwrite a correction.** Everything else — latency, bandwidth, elegance — is secondary to those two.

Money-critical sync semantics are not delegated to a library. There is no ORM sync engine and no
CRDT. The outbox, the merge rule and the cursor are hand-rolled and owned, because the failure modes
of a sync engine you did not write are discovered in production by users whose ledger is wrong.

Server table and column definitions are owned by
[`../03-domain/data-dictionary.md`](../03-domain/data-dictionary.md). This document defines the
*protocol*: the shapes on the wire, the ordering rules, and the decision procedure.

---

## 1. Ownership model

| Phase | Owner | Meaning |
|---|---|---|
| Capture created locally | **Device** | The row exists only on the device. The server does not know about it and cannot lose it |
| Capture acknowledged by `capture-intake` | Handover | The server now has a durable copy keyed by the same UUIDv7 |
| Transaction created by the parse worker | **Postgres** | Canonical state. Devices hold caches of it |
| User edits a transaction | **Shared, field by field** | The device proposes; the server arbitrates per field; the server never blind-clobbers |

There is no third owner and no "eventually somebody wins". Every write has a named arbiter.

---

## 2. The outbox

One local table, three kinds of work item, drained in dependency order.

```jsonc
// outbox row — protocol shape, local only, never leaves the device as-is
{
  "op_id":        "0192f3c1-…",     // UUIDv7, minted on-device, the retry identity
  "kind":         "media_upload | capture_intake | row_push",
  "entity_table": "capture | transaction | budget | merchant_category_rule | …",
  "entity_id":    "0192f3c1-…",     // capture.id or the domain row id
  "payload":      { … },            // kind-specific, see §5
  "depends_on":   "0192f3c1-…",     // op_id that must complete first, or null
  "attempt_count":      0,          // total attempts, including transport failures
  "server_nack_count":  0,          // server-ACKNOWLEDGED failures only — this is what stalls
  "next_attempt_at":    "…",        // backoff schedule, §9
  "state":        "pending | in_flight | done | stalled",
  "last_error":   null,
  "created_at":   "…"
}
```

Dependency order per capture: `media_upload` → `capture_intake` → any later `row_push` for the
transaction that capture produces. A `row_push` whose `depends_on` has not completed is not attempted;
this is what stops a correction from racing ahead of the row it corrects.

The outbox is drained by a background worker plus three triggers: app foreground, connectivity
regained, and completion of any other op. **Reboot recovery never depends on `BOOT_COMPLETED`** —
it is unreliable on MIUI and ColorOS, so the drain also runs on every foreground and on every capture
invocation.

---

## 3. Durability: the write order

Filesystem writes are not transactional with SQLite. Getting this order wrong produces the two worst
bugs in the system — a capture row pointing at a file that does not exist, or a media file with no
row that is never uploaded and never deleted.

```
1.  write media bytes  →  tmp/{capture_id}.part
2.  fsync(file)                       ← the bytes are on the platter, not in the page cache
3.  fsync(dir)                        ← the directory entry is durable too
4.  rename(tmp/{id}.part → media/{id}.opus)   ← atomic on both platforms
5.  BEGIN
6.    INSERT capture   (id, kind, captured_at, storage_path, media_sha256, media_bytes, tz_offset…)
7.    INSERT outbox    (media_upload), INSERT outbox (capture_intake, depends_on = previous)
8.  COMMIT
9.  acknowledge to the user
10. (post-commit, fire and forget) poke the drain
```

Why this order and not another:

- **`fsync` before `rename`.** Rename is atomic with respect to visibility, not with respect to
  durability. Renaming an unsynced file can leave a zero-length file after a power loss — a file that
  exists, has the right name, and contains nothing.
- **`fsync(dir)` as well as `fsync(file)`.** Without it, the directory entry may not survive; the
  bytes are durable but unreachable.
- **DB row last.** If the process dies before step 8 the media file is an orphan, which the sweep
  cleans up. If the row were written first, a death before step 4 would leave a row pointing at
  nothing — the same failure, but now visible to the user as a broken entry rather than invisible.
- **Acknowledge after `COMMIT`, never before.** If the device cannot make the latency budget with
  both fsyncs on a cold page cache, the UI acknowledgement may be optimistic — but the commit still
  precedes any success signal. There is no configuration in which the user is told "saved" before it
  is.
- **Nothing lives in memory.** No in-memory queue, no "flush on background". A process kill at any
  instruction either leaves a complete capture or leaves nothing that claims to be one.

`capture.id` is a **UUIDv7 minted on-device at step 1**, before any network call is possible. It is
the idempotency key for the upload, the intake and the server-side dedupe.

### 3.1 The orphan sweep

Runs on app start and on every foreground. Reconciles in both directions.

| Condition | Action |
|---|---|
| Media file with no capture row, `mtime` older than 10 minutes | Delete the file |
| Media file with no capture row, newer than 10 minutes | Leave it — a capture may be in flight |
| Capture row whose `storage_path` has no local file **and** whose state precedes `processing` (media not yet durably uploaded) | Mark `failed`, `last_error = 'orphan_blob_missing'`, surface in the review queue as a prefilled manual-entry draft |
| Outbox row referencing a missing entity | Drop the outbox row, log it as a defect signal |
| Capture uploaded but never acknowledged, older than 24 h | Re-verify with a HEAD against Storage, then re-enqueue `capture_intake` |
| Restored device with queue metadata but no media (backups exclude the queue dir) | Show "Pending captures couldn't be restored" once; do not brick, do not retry forever |

A capture row is **never deleted by the sweep**. Only an explicit user discard reaches a terminal
state.

---

## 4. Versioning: `rev` and `field_rev`

| Field | Type | Assigned by | Meaning |
|---|---|---|---|
| `rev` | `int` | **Server** | Row version. Bumped once per accepted push, regardless of how many fields it touched |
| `field_rev` | `jsonb` `{field: int}` | **Server** | Per-field version. Set to the new `rev` for each field the write actually changed |
| per-field `source` | enum `model \| user \| rule \| import \| system` | Server | Read from the provenance columns where one exists (`prov_amount`, `prov_merchant`, `prov_category`, `prov_date`, `prov_account`). Fields without a provenance column are user-source by definition, because only a client writes them |
| `updated_at` | `timestamptz` | **Server**, `now()` inside the transaction | The pull cursor. **Never** set from a client clock |
| `client_updated_at` | `timestamptz` | Client | Carried for audit and display only. Never used for ordering or arbitration |

**Client clocks are never trusted for ordering.** A device in the target market may have a clock that
is minutes or hours off, and the merge rule must not care. `rev` is a logical clock assigned by the
one component that has a consistent view.

---

## 5. Push

### 5.1 Transport

`POST /rpc/sync_push` — a Postgres function invoked through PostgREST, fronted by the `sync-push`
Edge Function for auth and error translation. It is a function rather than a table write because
**PostgREST cannot express conditional per-field merge**; expressed as table writes, sync degrades to
row-level last-write-wins, which is exactly the failure this protocol exists to prevent.

Batch limits: ≤200 ops per request, ≤1 MB body. The whole batch runs in one Postgres transaction.

### 5.2 Request

```jsonc
{
  "device_id": "d_9f2c…",
  "client_time": "2026-08-10T09:12:33+06:00",
  "ops": [
    {
      "op_id": "0192f4aa-3c11-7c02-9e18-5b7d2a44e001",   // UUIDv7, the idempotency key
      "table": "transaction",
      "id": "0192f3c1-8a7e-7b31-9f52-2c4d8e1a0b93",
      "base_rev": 4,
      "base_field_rev": { "amount_minor": 3, "category_id": 4 },
      "fields": {
        "amount_minor": { "value": 52000,  "source": "user",
                          "client_updated_at": "2026-08-10T09:11:02+06:00" },
        "category_id":  { "value": "c_71…", "source": "user",
                          "client_updated_at": "2026-08-10T09:11:07+06:00" }
      }
    }
  ]
}
```

### 5.3 The per-field acceptance rule

For each field `f` in each op:

```
accept(f) :=
       incoming.base_field_rev[f] >= stored.field_rev[f]        -- (1) the client saw the current value
    OR ( incoming.source = 'user' AND stored.source[f] = 'model' )  -- (2) a user always beats a model
```

Reject otherwise.

Clause (1) is ordinary optimistic concurrency. **Clause (2) is the one that matters.** Without it, a
background re-parse that touched a row between the user's edit and the user's reconnect would cause
the user's correction to be rejected — and the correction is the single most valuable datum the system
produces. A model may never overwrite a human. The converse also holds and is enforced on the write
path rather than the merge path:

> **A model-source write to a field whose stored source is `user` is dropped.** The re-parse job may
> update fields that are still model-source in the same row; the user-owned fields are untouched, and
> `rev` / `field_rev` for those fields are not bumped. The drop is logged for attribution, not
> surfaced to the user.

### 5.4 Response — and the 409 contract

All fields of all ops accepted → **200**:

```jsonc
{ "results": [
  { "op_id": "0192f4aa-…", "status": "applied", "new_rev": 5,
    "accepted": ["amount_minor", "category_id"], "rejected": [] } ] }
```

Any field of any op rejected → **409**, with the server's values for every rejected field:

```jsonc
{ "results": [
  { "op_id": "0192f4aa-…", "status": "conflict", "new_rev": 6,
    "accepted": ["category_id"],
    "rejected": [
      { "field": "amount_minor",
        "server_value": 53000, "server_rev": 4,
        "server_source": "user", "server_updated_at": "2026-08-10T08:55:10Z",
        "server_device_id": "d_1a0b…" } ] } ] }
```

**Contract note, because this is unusual and will be mis-implemented if left implicit:** a 409 here
does **not** mean "nothing happened". Accepted fields **are** committed. The 409 reports that at
least one field was refused and carries the information needed to resolve it. The client must read
the body on a 409 exactly as carefully as on a 200.

Client behaviour on 409:

1. Apply every `server_value` locally, verbatim. The server's view is now the base.
2. Recompute the remaining local delta on top of that base.
3. If the recomputed delta is empty, the conflict resolved itself — drop the op.
4. If it is non-empty and the rejected field was a **user** edit that lost to another **user** edit,
   raise a one-tap resolution card in the review queue (§8.2). Do not silently re-push and do not
   silently discard.
5. A 409 **never** increments `server_nack_count`. It is the protocol working, not a failure.

### 5.5 Push idempotency

`op_id` is unique per operation and recorded in `sync_op_log(user_id, op_id, result, created_at)`
with a unique index and 7-day retention. A retried push — the classic case being a response lost after
the server committed — returns the **original recorded result** rather than re-applying. Re-applying
would be value-correct (the same field values converge) but would bump `rev` a second time and
manufacture a spurious conflict on another device.

---

## 6. Pull

### 6.1 Cursor

```
GET /rpc/sync_pull?table=transaction&since_ts=2026-08-10T08:55:10Z
                  &since_id=0192f3c1-…&limit=500
```

- Ordered by `(updated_at, id)` ascending, served by `INDEX ON <table>(user_id, updated_at, id)`.
- The compound cursor is not decoration: `updated_at` alone is not unique, and a page boundary that
  lands inside a run of equal timestamps will either skip rows or repeat them forever. The `id`
  tiebreak makes the ordering total.
- Cursor state lives in `sync_state(user_id, device_id, table_name)` → `last_pull_ts`, `last_pull_id`,
  `bootstrapped_at`. Per device, so two devices never interfere.

Response:

```jsonc
{ "table": "transaction",
  "rows": [ /* full rows, including soft-deleted ones */ ],
  "has_more": true,
  "next_ts": "2026-08-10T09:01:44Z",
  "next_id": "0192f4b0-…" }
```

### 6.2 Initial sync

Same pagination, oldest-first, 500 rows per page, per table in dependency order
(`currency` → `category` → `merchant` → `account` → `budget` → `transaction` → `capture`).
`sync_state.bootstrapped_at` is set only when the last page of the last table returns
`has_more: false`. A partially bootstrapped device never renders a ledger, because a half-synced
ledger showing the wrong total is worse than a spinner.

### 6.3 Tombstones and retention

- Soft deletes set `deleted_at`. Tombstone rows **are returned by pull** — a client that never sees
  the tombstone never deletes its local copy.
- Tombstones are retained **180 days**, then hard-deleted by the retention sweep.
- A device whose `last_pull_ts` is older than 180 days may have missed a tombstone that no longer
  exists. The server detects this and returns **`410 resync_required`**; the client wipes its local
  cache of server-owned tables (never the outbox, never unsynced captures) and re-bootstraps.
- 180 days is chosen to exceed any plausible device-dormancy window that still ends in a resume
  rather than a reinstall. It is a retention cost, not a correctness knob — shortening it increases
  the frequency of forced full resyncs.

---

## 7. Lifecycle

The capture state machine is owned by
[`../02-requirements/capture-spec.md`](../02-requirements/capture-spec.md) §6.1 (ruling K-01); this
section restates it from the sync layer's perspective. The ten canonical states are `captured`,
`queued`, `uploading`, `processing`, `parsed`, `needs_review`, `confirmed`, `stalled`, `failed`,
`discarded`. There is **no separate `upload_state`** — upload progress is expressed by
`captured → queued → uploading → processing`.

```mermaid
stateDiagram-v2
  [*] --> captured: media fsynced + row committed to SQLite
  captured --> queued: enqueue, cloud_ai consent granted
  captured --> needs_review: cloud_ai consent Off — manual-entry draft
  queued --> uploading: drain picks media_upload
  uploading --> uploading: chunk retry, no accrual
  uploading --> queued: transport failure / timeout / 5xx / 429
  uploading --> processing: TUS complete + capture-intake 202
  processing --> queued: worker visibility timeout, job requeued
  queued --> queued: deferred on quota or cost cap
  processing --> parsed: extraction persisted
  parsed --> confirmed: auto-commit predicate true
  parsed --> needs_review: predicate false, or bound exhausted
  processing --> failed: refused / unparseable after the bound, or 400/422
  queued --> stalled: 8 server-acknowledged failures
  uploading --> stalled: 8 server-acknowledged failures
  stalled --> queued: user taps retry
  needs_review --> confirmed: user accepts or edits and saves
  stalled --> confirmed: user completes the prefilled manual entry
  failed --> confirmed: user completes the prefilled manual entry
  confirmed --> needs_review: user reopens or requests a re-parse
  needs_review --> discarded: explicit user discard, confirmed
  confirmed --> [*]
  discarded --> [*]
```

`discarded` is reachable from **any** state (drawn once above for legibility), and **only** from an
explicit user action. No timer, no sweep and no error path reaches it. The full transition table with
guards is capture-spec §6.2 (FR-CAP-070).

---

## 8. Conflict resolution, worked

### 8.1 A user correction races a model re-parse

The case the whole merge rule exists for. Amounts in minor units; ৳1 = 100.

| t | Actor | Event | Server state after |
|---|---|---|---|
| t0 | Worker | Tier A parse persists transaction `T`: `amount=45000 (model)`, `category=food.groceries (model)` | `rev=1`, `field_rev={amount:1, category:1}`, `source={amount:model, category:model}` |
| t1 | Phone | Pulls `T` at `rev=1` | unchanged |
| t2 | User | Opens the review card, corrects the amount to `52000` and the category to `food.dining`. **Device goes offline.** Outbox op `O1` queued with `base_rev=1`, `base_field_rev={amount:1, category:1}`, both fields `source=user` | unchanged |
| t3 | Worker | Nightly re-parse under a new `prompt_version` returns `amount=45500` with higher confidence. Stored source for `amount` is still `model`, so the write is legitimate. Category is unchanged, so its `field_rev` is not bumped | `rev=2`, `field_rev={amount:2, category:1}`, `source` unchanged |
| t4 | Phone | Reconnects, pushes `O1` | see below |

Evaluating `O1` at t4:

```
field amount_minor:
  (1) base_field_rev[amount] = 1  >=  stored.field_rev[amount] = 2   → FALSE
  (2) incoming.source = 'user'  AND  stored.source[amount] = 'model' → TRUE
  ⇒ ACCEPT.  amount := 52000, source := user, field_rev.amount := 3

field category_id:
  (1) base_field_rev[category] = 1  >=  stored.field_rev[category] = 1 → TRUE
  ⇒ ACCEPT.  category := food.dining, source := user, field_rev.category := 3

row: rev := 3.  Response: 200, status "applied", new_rev 3, rejected [].
```

**Result: the user's ৳520 wins over the model's ৳455, even though the model wrote later, and no
conflict card is shown.** A row-level `rev` check would have rejected this push. Row-level
last-write-wins would have kept the model's number. Both would have been wrong.

At t5 a third re-parse produces `amount=45900`. Stored source for `amount` is now `user`, so the
model-source write is **dropped** for that field and logged. The correction is permanent, and it
remains permanent across every future prompt version, model swap and re-parse.

### 8.2 The conflict that is genuinely a conflict

Field-level merge means non-overlapping edits from two devices never conflict at all: a merchant edit
on the phone and an amount edit on the tablet both apply cleanly, in either order. A conflict card is
only ever raised when **two user edits touch the same field**.

| t | Actor | Event |
|---|---|---|
| t0 | both | Phone and tablet both hold `T` at `rev=3`, `field_rev.amount=3`, `source.amount=user` |
| t1 | Tablet | Corrects amount to `53000`, syncs first. `(1)` holds ⇒ accepted. `rev=4`, `field_rev.amount=4` |
| t2 | Phone | Corrects amount to `52000` offline, then pushes with `base_field_rev.amount=3` |

```
field amount_minor:
  (1) 3 >= 4                                        → FALSE
  (2) incoming 'user' AND stored 'user' (not model)  → FALSE
  ⇒ REJECT.
Response: 409, rejected[0] = { field: amount_minor, server_value: 53000,
                               server_rev: 4, server_source: user, server_device_id: tablet }
```

Client behaviour:

1. Apply `53000` locally immediately — the ledger must never display a value the server does not
   hold.
2. Raise a single review-queue card: *"You changed this on another device. Keep ৳530 or ৳520?"*
   Two taps maximum, with the device and time of each edit shown.
3. **Default with no user action is the server value** — last user wins. The losing value is retained
   in `audit_log` for 30 days and is recoverable through the activity log.
4. No automatic re-push. A silent retry here would produce an edit war between two devices, each
   overwriting the other forever.

---

## 9. Retry and backoff

### 9.1 The two failure classes

The distinction is the whole policy. Getting it wrong either abandons user data (treating a flaky
network as a permanent failure) or hides a real defect forever (retrying a malformed payload until
the heat death of the universe).

| Class | Definition | Accrues `server_nack_count`? | Retries |
|---|---|---|---|
| **Transport failure** | The request did not reach an application server, or the server did not answer: DNS failure, TCP/TLS error, timeout, 502/503/504 from an intermediary, connectivity loss mid-flight | **No** | **Unlimited** |
| **Server-acknowledged failure** | The server received the request, understood it, and refused: **4xx other than 401, 409 and 429** — 400, 403, 404, 413, 415, 422 | **Yes** | Until 8, then `stalled` |
| Application 5xx | The server answered but failed internally | **No** — a retry plausibly helps | Unlimited |
| `401` | Expired or missing JWT | **No** | Pause the drain, refresh, resume (§10.1) |
| `409` | The conflict contract working as designed | **No** | Resolve per §5.4, then re-push the recomputed delta |
| `429` | Rate limited | **No** | Honour `Retry-After`; otherwise the standard schedule |

### 9.2 The schedule

One schedule, everywhere — media uploads, intake calls and row pushes alike. A per-channel ladder is
how the two halves of a system drift apart.

```
delay(n) = min(5s × 2^(n-1), 30min) × U(0.8, 1.2)
```

| Attempt | Nominal delay | With ±20% jitter |
|---|---|---|
| 1 | 5 s | 4–6 s |
| 2 | 10 s | 8–12 s |
| 3 | 20 s | 16–24 s |
| 4 | 40 s | 32–48 s |
| 5 | 1 m 20 s | 64–96 s |
| 6 | 2 m 40 s | 128–192 s |
| 7 | 5 m 20 s | 256–384 s |
| 8 | 10 m 40 s | 512–768 s |
| 9+ | 30 m (cap) | 24–36 m |

Jitter is `U(0.8, 1.2)`, applied independently per op. Without it, 5,000 devices that lost
connectivity during the same outage return in a synchronised thundering herd at exactly the same
second.

Constraints on the drain itself, from the market rather than the protocol:

- Chunked resumable upload (TUS), engaged **after one transport failure or for any asset over
  1 MB** (K-14): 512 KB chunks (5 MB on Wi-Fi), 30 s per-chunk timeout, resume from `upload_offset`.
  A 2G connection that drops at 90% must not restart from zero — mobile data is paid per MB here.
- Optional `Upload on Wi-Fi only`. The queue survives either way; the setting changes when the drain
  runs, never whether the capture persists.
- One in-flight op per kind per device. Parallel uploads on a 50 kbps link make every one of them
  slower.

### 9.3 The stalled rule

**Eight server-acknowledged failures move an item to `stalled`.**

- `stalled` is a **visible** state, not a dead-letter queue. The item appears in the review queue as a
  prefilled manual-entry draft carrying whatever evidence exists — the transcript, the cropped amount
  region, the extraction JSON.
- The user can retry (resets `server_nack_count` to 0), edit and save manually, or discard explicitly.
- **No path deletes user data automatically.** `stalled` is terminal for the *sync attempt*, never
  for the *capture*.
- Eight is deliberately generous. A number small enough to be reached by a transient server-side bug
  would convert an outage into a support incident; a number that only a genuinely malformed payload
  can reach converts it into one review card.
- The counter is reset by: an explicit user retry, a successful op for the same entity, and an app
  version upgrade (a new build may have fixed the payload defect that caused the nacks).

---

## 10. Edge cases

### 10.1 The JWT expires mid-drain

The most common real-world case, because the user who has been offline for a week is exactly the user
with the biggest outbox.

1. A `401` on any op pauses the drain immediately. It does **not** discard the outbox and does not
   accrue a nack.
2. The refresh token lives in Keychain / Keystore and is refreshed opportunistically on every app
   foreground and at the start of every drain — before the first op, not after the first failure.
3. Refresh-token TTL is 90 days with rotation and reuse detection.
4. If refresh fails, the app shows a single non-blocking "sign in to sync" banner. Capture keeps
   working; the ledger keeps rendering from local data; nothing is lost.
5. **Captures never require a valid session to be created.** See
   [`architecture.md`](./architecture.md) §2.

### 10.2 Clock skew

Client clocks are used for exactly nothing that matters. `updated_at` is server-assigned;
`client_updated_at` is display and audit only. `occurred_at` for a capture is client-supplied but
paired with a stored `tz_offset_minutes`, from which the server derives `occurred_local_date` — and
every period boundary in the product (daily totals, budget periods, digest windows) uses
`occurred_local_date`, never a UTC date. A 01:00 Dhaka purchase belongs to the day the user thinks
it does.

### 10.3 Device restore

Mobile backups exclude the queue directory and the media directory by design
(`allowBackup=false` / `dataExtractionRules` on Android, `isExcludedFromBackup` on iOS), so a restored
device has no pending captures. The app detects orphaned queue metadata and says
"Pending captures couldn't be restored" once, rather than retrying forever against files that do not
exist. Anything the server already acknowledged comes back through the normal pull.

### 10.4 Two devices, one account

Supported and unremarkable: `sync_state` is keyed by `(user_id, device_id, table_name)`, so cursors
are independent. Field-level merge means concurrent edits to different fields never conflict; §8.2
covers the same-field case.

### 10.5 A capture that arrives twice

Two paths produce this: an upload retried after a lost response, and a user re-sharing the same wallet
screenshot from the gallery. They need different defences — §11.

---

## 11. The exactly-once guarantee

### 11.1 What is actually guaranteed

Delivery is **at-least-once**. Application is **idempotent**. Together they give **effectively-once**
observable state:

> **For every real-world spend the user captured, the ledger contains exactly one transaction row.**

Stated precisely, because the phrase is routinely oversold:

- It does **not** guarantee the vendor is called once. A visibility-timeout expiry can cause a second
  parse, which costs money. That is bounded by the timeout margin and the attempt counter, and it is
  a cost problem, not a correctness problem.
- It does **not** guarantee an HTTP request happens once. It happens as many times as the network
  requires.
- It **does** guarantee the observable end state, which is the only thing the user can see.

### 11.2 The four layers

**Layer 1 — a client-minted identity, before the network.**
`capture.id` is a UUIDv7 generated on-device at write time. Every retry of every kind carries the same
id. There is no window in which the same capture could acquire two identities, because the identity
exists before anything can fail.

**Layer 2 — the server-side dedupe key.**

```sql
INSERT INTO app.transaction (…) VALUES (…)
ON CONFLICT (dedupe_key) WHERE deleted_at IS NULL
DO UPDATE SET updated_at = app.transaction.updated_at   -- deliberate no-op touch
RETURNING id;
```

The `DO UPDATE` is not a mistake and the no-op assignment is the whole point: **`ON CONFLICT DO
NOTHING` returns zero rows**, so a retried insert would report "nothing happened" and the worker could
not learn the id of the row that already exists. The no-op update makes the conflict path return the
existing id, so a retry maps cleanly onto the first attempt's row. This is a small detail that breaks
the entire retry path when it is wrong, and it is invisible in testing until a retry actually occurs.

`dedupe_key = encode(sha256(user_id || coalesce(capture_id::text, 'manual:' || id::text)), 'hex')`.
Manual entries key on their own transaction id, so the column is never null and the unique index
never degenerates.

**Layer 3 — the wallet re-share key.**
A user who shares the same bKash screenshot twice creates two captures with two different UUIDv7s —
Layer 2 cannot help, because they are genuinely different captures of the same real event. A unique
index `UNIQUE (user_id, wallet_slug, counterparty_ref)` where `counterparty_ref` is non-null catches
it at the transaction level (K-07). The column names are
[data-dictionary.md](../03-domain/data-dictionary.md) §`transaction`, which is authoritative for
spelling; K-07 states the same key informally as `(user_id, wallet, trxid)`. Whether
`counterparty_ref` stores the TrxID upper-cased or a peppered HMAC of it is **open — see `Q-010`**;
the dedupe key works either way, because both forms are deterministic per TrxID. The second capture
is retained as evidence and linked to the existing transaction rather than creating a duplicate row.

**Layer 4 — push-op deduplication.**
`sync_op_log(user_id, op_id)` with a unique index and 7-day retention, returning the recorded result
for a repeated `op_id` (§5.5).

### 11.3 The properties this composes into

| Property | Mechanism |
|---|---|
| No capture is lost | Local commit precedes every fallible step; unlimited transport retries; `stalled` is visible, not terminal |
| No duplicate transaction | Layers 1–3 |
| No duplicate push effect | Layer 4 |
| No silent overwrite of a correction | §5.3 clause (2) plus the model-write drop rule |
| No dependence on client clocks | Server-assigned `rev` and `updated_at` |
| No unbounded local growth | Tombstone GC at 180 days; orphan sweep; `stalled` items surfaced for user action |

---

## 12. Test hooks

These are protocol-level obligations. The suite lives in
[`../06-quality/test-strategy.md`](../06-quality/test-strategy.md).

| ID | Assertion |
|---|---|
| `TC-SYN-outbox-kill` | Process kill at each of the 10 write-order steps leaves either a complete capture or a cleanable orphan — never a row pointing at nothing |
| `TC-SYN-airplane-20` | 20 captures offline with the app force-stopped between each, one reboot mid-run → 20 rows locally, 20 in Postgres after reconnect, **exactly once** |
| `TC-SYN-409-roundtrip` | Same-field edits from two devices produce one 409 with the server value, the accepted sibling field is committed, and a resolution card is raised |
| `TC-SYN-user-beats-model` | The §8.1 timeline reproduces exactly, including the later re-parse being dropped |
| `TC-SYN-dedupe-retry` | An upload whose response is lost, then retried, produces one transaction row and returns the same id |
| `TC-SYN-wallet-reshare` | The same wallet screenshot shared twice produces one transaction and two captures |
| `TC-SYN-jwt-expiry` | An expired JWT mid-drain pauses without discarding, refreshes, and completes; `server_nack_count` unchanged |
| `TC-SYN-stalled-8` | Eight 422 responses produce `stalled` and a review card; the ninth attempt is not made; user retry resets the counter |
| `TC-SYN-tombstone-gc` | A device pulling after a 181-day gap receives `410 resync_required` and re-bootstraps correctly |
| `TC-SYN-cursor-ties` | 600 rows sharing one `updated_at` paginate without skips or repeats |

Network matrix for the E2E cases: offline; ~50 kbps with 800 ms RTT and 5% loss; mid-upload process
kill; mid-upload connectivity flap; expired JWT during drain.
