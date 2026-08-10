---
status: draft
owner: founder
version: 0.2.0
updated: 2026-08-10
phase: 3-architecture
---

# Domain model

What the system stores, what each thing means, and the rules that must hold at all times. This
document owns **entities, states, invariants and derived-value definitions**. It does not own column
types — those are in [data-dictionary.md](./data-dictionary.md) — and it does not own the category or
merchant content — that is in [taxonomy.md](./taxonomy.md).

The single most important idea in this document: **a Capture is evidence and a Transaction is a
ledger row, and they are different objects with different owners, different lifecycles and different
mutability rules.** Everything else follows from that separation.

Money is `bigint` minor units with a `_minor` suffix, always paired with an ISO-4217
`currency_code` and a per-currency exponent. There are no floats and no `numeric` money columns
anywhere in this system. Every period boundary — daily totals, budget periods, digest windows —
uses `occurred_local_date`, never a UTC timestamp.

---

## 1. Corrections applied to the source schema

The schema in the architecture source is carried forward intact except for the following, each of
which resolves an internal contradiction or a ruling that post-dates it. Nothing else was changed,
and nothing was dropped.

| # | Source | Correction | Why |
|---|---|---|---|
| C-1 | `app_user.week_starts_on smallint DEFAULT 6` with comment `0=Mon…6=Sun` | Default **5**; comment unchanged | Saturday is 5 on a 0=Mon scale. The source comment and the default disagreed with each other. Ruling B27. |
| C-2 | `app_user.media_retention_days int DEFAULT 90` | Split into `audio_retention_days` (default **7**) and `image_retention_days` (default **180**), each with an explicit allowed-value set and `0 = off` | Ruling B7 sets different TTLs per media class and makes the permission-string copy a legal commitment. A single column cannot express it. |
| C-3 | `txn_state ENUM ('draft','needs_review','confirmed','void')` | Adds **`provisional`** → `('draft','provisional','needs_review','confirmed','void')` | The capture spec routes a row to `provisional` when amount/currency/direction clear their bars but a lower-tier field does not. Without the value the review queue cannot distinguish "the amount is uncertain" from "the category is a guess", which are treated differently by budget alerts. |
| C-4 | `CREATE UNIQUE INDEX ON transaction (capture_id) WHERE deleted_at IS NULL AND capture_id IS NOT NULL` | Unique on **`(capture_id, capture_seq)`**; `capture_seq smallint NOT NULL DEFAULT 0` added | One utterance can legitimately produce N transactions ("grocery 1200 and rickshaw 60"). A unique index on `capture_id` alone makes that illegal. `dedupe_key` incorporates `capture_seq` for the same reason. |
| C-5 | `budget_period.spent_minor` only | Adds **`spent_confirmed_minor`** | The displayed budget number must include unconfirmed rows so it is never silently low; budget threshold alerts must exclude them. Two numbers, two purposes. §9. |
| C-6 | `CHECK ((fx_rate_to_home IS NULL) = (currency_code = 'BDT' OR fx_as_of IS NULL))` | Replaced by a co-nullability CHECK plus a trigger comparing against `app_user.home_currency` | The literal `'BDT'` is wrong for any user whose home currency is not BDT, and home currency is a per-user column the CHECK cannot read. |
| C-7 | `transaction.needs_review boolean DEFAULT true` | Kept, but as `GENERATED ALWAYS AS (state IN ('needs_review','provisional')) STORED` | Two independently-writable representations of the same fact drift. Generating it makes drift impossible while keeping the column name every index and query already uses. |
| C-8 | `merchant.aliases text[]` as the only alias store | Kept as a trigger-maintained mirror; **`merchant_alias`** becomes the authoritative row-per-alias table | A text array cannot carry per-alias provenance, script, locale or confidence, and cannot express a user-scoped alias attached to a system merchant row (which RLS forbids writing to). |
| C-9 | `sync_state` | Renamed **`sync_cursor`**, same shape plus `full_resync_required` | "State" is already overloaded by three enums in this model. |
| C-10 | `device_push_token` | Folded into **`device`** | Push token, platform, OS version and app-lock status are all per-device facts with one lifecycle; two tables keyed identically is one table. |

---

## 2. Entity map

```mermaid
erDiagram
    app_user ||--o{ device : "registers"
    app_user ||--o{ consent_record : "grants"
    app_user ||--o{ account : "owns"
    app_user ||--o{ capture : "owns"
    app_user ||--o{ transaction : "owns"
    app_user ||--o{ budget : "owns"
    app_user ||--o{ category : "may own (NULL = system row)"
    app_user ||--o{ merchant : "may own (NULL = system row)"
    app_user ||--o{ merchant_category_rule : "learns"
    app_user ||--o{ cost_ledger : "accrues"
    app_user ||--o{ sync_cursor : "tracks"
    app_user ||--o{ audit_log : "is subject of"

    currency ||--o{ account : "denominates"
    currency ||--o{ transaction : "denominates"
    currency ||--o{ budget : "denominates"
    currency ||--o{ fx_rate : "quotes"

    capture ||--o{ capture_media : "has assets"
    capture ||--o{ extraction_result : "has parse attempts"
    capture ||--o{ transaction : "yields 0..N"
    extraction_result |o--o{ transaction : "sourced"

    account ||--o{ transaction : "records"
    category ||--o{ category : "parents"
    category ||--o{ transaction : "classifies"
    category ||--o{ transaction_split : "classifies"
    category ||--o{ budget_category_limit : "caps"
    category ||--o{ merchant : "defaults for"
    category ||--o{ merchant_category_rule : "targets"

    merchant ||--o{ merchant_alias : "known as"
    merchant ||--o{ transaction : "identifies"
    merchant |o--o{ merchant_category_rule : "matched by"

    transaction ||--o{ transaction_split : "divides into"
    transaction ||--o| transaction : "fee child of"

    budget ||--o{ budget_period : "instantiates"
    budget ||--o{ budget_category_limit : "caps by category"

    prompt_version ||--o{ extraction_result : "wrote"

    app_user ||--o{ recurring_expense : "owns (P2)"
    app_user ||--o{ goal : "owns (P2)"
    app_user ||--o{ insight : "receives (P2)"
```

### The three layers

**Evidence layer** — `capture`, `capture_media`, `extraction_result`. What the user did and what the
machine made of it. Append-mostly. Never the source of a displayed number on its own.

**Ledger layer** — `account`, `transaction`, `transaction_split`, `merchant`, `category`. The
canonical financial record. Every number the user sees comes from here.

**Derived layer** — `budget_period.spent_minor`, `goal.current_amount_minor`, `insight`. Computed
from the ledger, never hand-written by a client, and fully re-derivable from scratch. If the derived
layer is dropped and recomputed, no information is lost. This is the test of whether something
belongs in it.

---

## 3. The Capture / Transaction ownership boundary

```mermaid
flowchart LR
    subgraph DEV["Device owns"]
      A["capture row<br/>UUIDv7 minted pre-network"] --> B["media file<br/>fsync + atomic rename"]
    end
    subgraph SRV["Postgres owns"]
      C["capture row<br/>after intake ack"] --> D["extraction_result<br/>1..N attempts"]
      D --> E["transaction<br/>0..N ledger rows"]
    end
    B -->|"upload + intake ack"| C
    E -->|"delta pull"| F["device replica<br/>read-mostly"]
    F -->|"user edit → sync_push"| E
```

**The rule.** The device owns a capture until `capture-intake` acknowledges it. Postgres owns a
transaction's canonical state from the moment the row exists. A device holds a replica of its own
transactions and may propose field-level changes through `sync_push`; the server arbitrates and
never blind-clobbers.

**Why they are separate objects, stated plainly.**

1. A capture may yield **zero** transactions (unparseable audio, a photograph of a wall, a refused
   parse) and must still be retrievable, replayable and deletable.
2. A capture may yield **many** transactions (one utterance listing three spends).
3. A transaction may have **no** capture (manual entry) and must be a first-class ledger row with
   no evidence attached.
4. A capture's evidence is **immutable** — that is what makes re-review, re-parse against a new
   prompt version, and regression attribution possible. A transaction is **mutable** — that is what
   makes correction cheap. Putting both properties on one row is impossible.
5. Retention differs: media expires on a TTL clock (§10); the ledger row lives for the life of the
   account. A review card must survive the death of its media, which requires the derived text
   (`transcript`, `extraction_result.payload`) to outlive the blob.

**What crosses the boundary.** Exactly two things: `transaction.capture_id` +
`transaction.capture_seq` (which capture produced this row and which sibling it is), and
`transaction.source_extraction_id` (which parse attempt wrote its model-sourced fields). Nothing
else. No query for a displayed number ever reads `capture` or `extraction_result`.

**The pending row.** A capture that has not yet produced a transaction still appears at the top of
the ledger list with a "Processing" chip. That row is rendered **from the capture**, is not a
transaction, has no amount, and contributes to no total anywhere in the product. This is why
`transaction.amount_minor` can stay `NOT NULL CHECK (amount_minor > 0)`: there is never a
transaction row with an unknown amount.

---

## 4. State enums

### 4.1 `capture_state` — where the evidence is in the pipeline

The capture state machine is **owned by [capture-spec.md](../02-requirements/capture-spec.md) §6**
(FR-CAP-070); this section restates it for the schema. Ten states, one axis — there is no separate
`upload_state`.

```sql
CREATE TYPE capture_state AS ENUM
  ('captured','queued','uploading','processing','parsed','needs_review',
   'confirmed','stalled','failed','discarded');
```

| Value | Meaning | Terminal | Media present |
|---|---|---|---|
| `captured` | Media fsynced and row committed to encrypted local SQLite. Entry state for every capture on every surface, and the only state a capture is guaranteed to reach — it is reached with the network off, the app force-stopped and the user signed out. | no | device only |
| `queued` | Eligible for the next pipeline step; waiting on connectivity, the Wi-Fi-only preference, a quota window, a `defer_until` (may carry `blocked_reason`), or a requeued parse job. | no | device; also Storage after a completed upload |
| `uploading` | Bytes in flight; a resumable (TUS) session is open with a stored `upload_offset`. | no | device (partial in Storage) |
| `processing` | The server holds the media; the parse job is enqueued on `pgmq` or a worker holds the visibility lease. | no | device + Storage |
| `parsed` | Extraction JSON persisted, `parse_status ∈ {ok, partial, unparseable, refused}` — "parsed" means the pipeline finished, not that a transaction exists. The routing decision of capture-spec §8 has not yet been applied. Transient, milliseconds. | no | Storage until TTL |
| `needs_review` | Routed to the review queue. A transaction row exists (draft or committed) and the user is the next actor. | no | Storage until TTL |
| `confirmed` | User accepted, user entered manually, or the auto-commit predicate passed. The happy terminal state. | yes* | Storage until TTL |
| `stalled` | **Parked after 8 server-acknowledged failures**, or upload cannot proceed. User-visible, retryable, and surfaced in the review queue as a prefilled manual-entry draft. **Nothing is deleted.** | no | device (partial in Storage if an upload had begun) |
| `failed` | **Permanent**: 400/422 after retry, `parse_status: refused`, or `orphan_blob_missing`. Offered as a prefilled manual entry. Nothing is deleted. | no | device and/or Storage |
| `discarded` | Reached **only** by explicit user discard with confirmation. The only state from which data is deleted. | **yes** | scheduled for purge |

\* `confirmed` is re-openable: a user edit or a re-parse request moves the row back to
`needs_review` (T17).

```mermaid
stateDiagram-v2
    [*] --> captured: T1 media fsync + row insert commits
    captured --> queued: T2 enqueue in same local txn (cloud_ai consent granted) | T19 drain sweep
    captured --> needs_review: T3 commit with cloud_ai consent off (manual draft, media local-only)
    queued --> uploading: T4 connectivity + Wi-Fi pref satisfied, no defer_until
    uploading --> queued: T5 transport failure / timeout / 5xx / 429 (never accrues)
    uploading --> processing: T6 upload finalised, capture-intake acks
    processing --> queued: T7 worker visibility timeout, job requeued
    processing --> parsed: T8 extraction_result persisted
    parsed --> confirmed: T9 auto-commit predicate true
    parsed --> needs_review: T10 predicate false
    processing --> failed: T11 refused | unparseable after 1 escalation + 1 retry, or 400/422
    parsed --> failed: T11 same
    queued --> stalled: T12 8 server-acknowledged failures
    uploading --> stalled: T12 8 server-acknowledged failures
    stalled --> queued: T13 user retry, or connectivity change >= 6 h after last attempt
    queued --> queued: T14 defer_until (quota / cost cap) | T19 drain sweep
    needs_review --> confirmed: T15 user accepts or edits and saves
    failed --> confirmed: T16 user completes prefilled manual entry
    stalled --> confirmed: T16 user completes prefilled manual entry
    confirmed --> needs_review: T17 user reopens or requests re-parse
    captured --> discarded: T18 explicit user discard
    confirmed --> [*]
    discarded --> [*]
    note right of discarded
        T18 — reachable from any state,
        only by explicit, confirmed user discard.
    end note
```

Transition numbers (T1–T19), triggers and guards are normative in capture-spec §6.2; the diagram
above is a redraw, not a second definition.

**Upload progress is part of this one machine, not an orthogonal axis.** The former `upload_state`
column is deleted: its information lives in the states themselves (`queued → uploading →
processing`), in `upload_offset` (the TUS resume position) and in `upload_attempts` (the count of
**server-acknowledged** failures). Transport failures and time spent offline never accrue toward
that count; 8 server-acknowledged failures park the row at `stalled`, which deletes nothing and is
always retryable — while `failed` is reserved for the permanent outcomes (400/422 after retry,
`refused`, `orphan_blob_missing`).

### 4.2 `txn_state` — where the ledger row is in the trust pipeline

```sql
CREATE TYPE txn_state AS ENUM
  ('draft','provisional','needs_review','confirmed','void');   -- 'provisional' added, see C-3
```

| Value | Meaning | In ledger list | In `spent_minor` | Fires budget alerts | In review queue |
|---|---|---|---|---|---|
| `draft` | Incomplete. A manual entry mid-composition, or a prefilled draft generated from a failed capture. Never produced by a successful parse. | no | **no** | no | no |
| `provisional` | Amount, currency and direction all cleared their calibrated bars; a lower-tier field (category, merchant, date, payment method) did not. The number is trustworthy; the label is a guess. | yes, with a dashed/dotted treatment | **yes** | **no** | yes, category chip only |
| `needs_review` | At least one of amount, currency or direction failed its bar, or the auto-commit predicate failed for any reason (source span unverified, normalizer disagreement, injection flag, magnitude gate, refused parse). | yes, flagged | **yes** | **no** | yes, full card |
| `confirmed` | A human accepted it, or it passed the auto-commit predicate in full. Manual entries are born here. | yes | **yes** | **yes** | no |
| `void` | Reversed. Set by user delete (together with `deleted_at`), by undo of a duplicate merge, or by the sweep that voids a transaction whose capture was discarded. | no | **no** | no | no |

```mermaid
stateDiagram-v2
    [*] --> confirmed: manual entry (bypasses parse)
    [*] --> draft: prefilled draft from failed capture
    [*] --> confirmed: auto-commit predicate passes in full
    [*] --> provisional: amount/currency/direction pass, lower-tier field fails
    [*] --> needs_review: any of amount/currency/direction fails
    draft --> confirmed: user completes and saves
    provisional --> confirmed: accept (1 tap) or category chip chosen
    provisional --> needs_review: user opens and clears a top-tier field
    needs_review --> confirmed: user accepts or corrects
    needs_review --> provisional: re-parse clears amount but not category
    confirmed --> void: user delete
    provisional --> void: user delete
    needs_review --> void: user discard
    draft --> void: user discard
    void --> confirmed: 10 s undo only
    void --> provisional: 10 s undo only
    void --> needs_review: 10 s undo only
    void --> [*]
    confirmed --> [*]
```

**Re-parse does not move a `confirmed` row back into review.** A re-parse against a new prompt
version writes only into fields that are NULL or whose `prov_*.source = 'model'`. User-sourced
fields are untouched, `state` is unchanged, and the new attempt is recorded in `extraction_result`
for attribution. This is the same precedence rule as sync conflict resolution: user beats model,
regardless of clock.

### 4.3 `txn_flow` — what kind of money movement this is

```sql
CREATE TYPE txn_flow AS ENUM ('spend','income','transfer','refund');
```

| Value | `direction` | Counts toward `spent_minor` | Notes |
|---|---|---|---|
| `spend` | `debit` | **yes, positively** | The only flow that consumes a budget. |
| `income` | `credit` | no | Excluded from every spend total and every budget. Always routed to review in v1 — the magnitude gate applies to `spend` only, so income cannot be auto-committed. |
| `transfer` | either leg | no | Paired legs share a `transfer_group_id`. Moving money between own accounts, MFS send-money, cash-out, add-money. The transfer itself is never a spend. |
| `refund` | `credit` | **yes, negatively** | A separate row that subtracts inside the same aggregate. It is not an edit of the original spend and never mutates it. |

**MFS fees are their own spend row, not a modifier.** A wallet transaction with a fee produces two
rows: the parent (e.g. `flow='transfer'`, send-money) and a child with
`fee_parent_txn_id = parent.id`, `flow='spend'`, `category = bills.mfs_fee`, and
`amount_minor = the fee`. The parent's `fee_minor` column retains what the wallet screenshot
reported, **as evidence only — no aggregate anywhere sums `fee_minor`.** This keeps "fees always
count as an expense, including on transfers" true without a special case in the budget aggregate,
and it gives the fee a category so per-category limits work.

### 4.4 Supporting enums

```sql
CREATE TYPE money_direction AS ENUM ('debit','credit');
CREATE TYPE field_source    AS ENUM ('model','user','rule','import','system');
CREATE TYPE capture_kind    AS ENUM ('voice','receipt_image','manual');
CREATE TYPE period_kind     AS ENUM ('monthly','weekly','custom');
```

`capture_kind = 'manual'` means a capture with **no media** whose payload is user-supplied text (the
paste-transaction-text fallback). A pure manual entry — typed amount and category — creates **no
capture row at all**; its transaction carries `capture_id IS NULL` and keys its `dedupe_key` on its
own id. `sms` and `email` are added to `capture_kind` by migration if and when those paths are built;
they are out of scope for v1 and beyond.

---

## 5. Immutability rules

### 5.1 Capture evidence is immutable; capture pipeline state is not

"Append-only" is defined precisely rather than abandoned. A `BEFORE UPDATE` trigger on `capture`
raises on any change to the **evidence columns**:

`kind`, `captured_at`, `tz_offset_minutes`, `device_id`, `app_version`, `entry_point`,
`storage_bucket`, `storage_path`, `media_bytes`, `media_sha256`, `duration_ms`, `transcript`,
`transcript_provider`, `transcript_model`, `transcript_confidence`, `detected_document_kind`.

— once each is non-NULL. Setting a NULL evidence column for the first time is permitted (the
transcript does not exist until STT returns); overwriting a non-NULL one is not.

The **pipeline columns** are mutable by design, because that is what a queue row is:
`state`, `upload_offset`, `upload_attempts`, `attempt_count`, `defer_until`, `blocked_reason`,
`last_error`, `parsed_at`, `updated_at`, `rev`, `field_rev`, `deleted_at`.

`local_transcript` (the on-device Latin-digit preview) is mutable until `transcript` is set, then
frozen.

### 5.2 `extraction_result` and `audit_log` are append-only

No `UPDATE` policy and no `DELETE` policy exists for either table for any client role. A correction
is a new row, not an edit. `extraction_result` is unique on `(capture_id, attempt_no)`; a retried
attempt gets the next `attempt_no`, never overwrites. `audit_log` is range-partitioned monthly,
partitions created three months ahead and dropped at 24 months.

`consent_record` is append-only for the same reason: a revocation is a new row with
`granted = false`, never an update of the grant row. A consent log that can be edited is not a
consent log.

### 5.3 Never mutable on `transaction`, in any state, by anyone

`id`, `user_id`, `created_at`, `capture_id`, `capture_seq`, `dedupe_key`, `source_extraction_id`,
`tz_offset_minutes`.

`tz_offset_minutes` is the device's UTC offset at the moment of capture. It is a fact about the
world, not a preference. When the user edits the date, the picker sets `occurred_local_date`
directly and `occurred_at` is back-computed using the stored offset — the offset itself never moves.

---

## 6. What may be edited after confirmation

Confirmation is not a lock. It is a statement that a human has seen the row. Every user-facing field
stays editable for the life of the row, because the alternative — forcing a delete-and-retype to fix
a typo — is exactly the friction this product exists to remove.

| Field | Editable after `confirmed` | Effect |
|---|---|---|
| `amount_minor` | yes | `rev`++, `field_rev.amount_minor` = new rev, `prov_amount.source='user'`, `audit_log` diff, budget recompute for the affected period. |
| `currency_code` | **no** | Immutable once `confirmed`. Before confirmation it may change only together with `account_id`, and only to that account's currency. A currency change after the fact is a delete-and-recreate, because it silently invalidates every derived aggregate that has already consumed the row. |
| `merchant_id` / `merchant_raw` | yes | May write a `merchant_category_rule` (§8). |
| `category_id` | yes | May write or reinforce a `merchant_category_rule`. Budget recompute. |
| `occurred_local_date` / `occurred_at` | yes | Budget recompute for **both** the old and the new period. |
| `account_id` | yes, if the target account's currency equals `currency_code` | Otherwise rejected by `assert_currency_matches_account()`. |
| `flow`, `direction` | yes | This is the "This was an expense" one-tap on an MFS send-money row. Budget recompute. If `flow` leaves `spend`, any child fee row is unaffected — the fee was still a spend. |
| `payment_method`, `wallet_slug` | yes | No aggregate effect. |
| `counterparty_ref` (TrxID) | **no** | It participates in the `(user_id, wallet_slug, counterparty_ref)` uniqueness constraint. Editing it would let a user manufacture or destroy a dedupe collision. Wrong TrxID → void the row and re-capture. |
| `note`, `label` | yes | No aggregate effect. |
| `state` | yes, within the transitions of §4.2 | — |
| `transfer_group_id` | yes | Pairing and unpairing transfer legs. |
| `fee_minor` | yes | Evidence correction only; no aggregate reads it. Correcting the fee **amount** means editing the child fee row. |
| `amount_home_minor`, `fx_rate_to_home`, `fx_as_of`, `fx_rate_source` | **no** | Server-derived. Recomputed by the server when `amount_minor` or `occurred_local_date` changes. |
| `deleted_at` | yes | Sets `state='void'` in the same statement. |
| everything in §5.3 | **no** | — |

Every edit in this table, without exception, writes one `audit_log` row carrying the field diff,
`request_id`, `client_rev`, and a reason where the UI supplies one. The activity log the user sees
in Settings is a projection of `audit_log`, retained 30 days for undo purposes and 24 months for
attribution.

---

## 7. Soft delete and tombstones

**Nothing a user created is ever hard-deleted by a background process.** The only paths to data
disappearing are explicit user discard, the media retention sweep (which removes blobs, never
ledger rows), the tombstone sweep (which removes rows the client has already been told about), and
account deletion.

| Concept | Mechanism | Retention |
|---|---|---|
| Soft delete | `deleted_at timestamptz` on every domain table. Set, never cleared except by an undo inside the 10 s window. | — |
| Transaction delete | `deleted_at = now()` **and** `state = 'void'` in one statement. Both, always — one without the other is a corrupt row. | — |
| Tombstone visibility | Rows with `deleted_at IS NOT NULL` are returned by `sync_pull` so every replica learns of the deletion. | **180 days** |
| Tombstone sweep | After 180 days the row is hard-deleted by the nightly retention job. | — |
| Stale client | A client whose `sync_cursor.last_pull_ts` is older than 180 days cannot be brought up to date by delta pull and is forced into a full resync (`full_resync_required = true`). | — |
| Capture discard | `capture_state='discarded'`, `deleted_at` set, media queued for Storage purge. Any transaction descended from that capture is **voided, not deleted** — the user asked to discard the evidence, not to rewrite their ledger. A voided-by-discard row carries `audit_log.reason='capture_discarded'` and is restorable inside the undo window. |
| Unique-index interaction | The unique indexes on `dedupe_key`, `(capture_id, capture_seq)` and `(user_id, wallet_slug, counterparty_ref)` are all **partial: `WHERE deleted_at IS NULL`**. A soft-deleted row therefore does not block a legitimate re-capture of the same evidence. |
| Account deletion | A job, not a constraint. `ON DELETE CASCADE` does not reach Storage. Order: tombstone the user → delete Storage prefix `{user_id}/` → delete rows → write a deletion receipt. SLA 30 days; storage ≤24 h. Verified by an integration test asserting zero objects under the prefix. |
| Backup horizon | Deletion cannot be instant: PITR retains 7 days of DB state. The three numbers published to users are storage ≤24 h, DB ≤30 d, backup horizon 7 d. |

---

## 8. Provenance: which model version and which prompt version wrote each field

Three layers answer three different questions.

### 8.1 Field level — "who decided this value?"

`provenance` is a `DOMAIN` over `jsonb`, not a composite type: PostgREST serialises composites
poorly, they are unindexable, and `ALTER TYPE` is blocked once tables depend on it.

```sql
CREATE DOMAIN provenance AS jsonb CHECK (
  VALUE IS NULL OR (VALUE ? 'source' AND VALUE->>'source' IN
    ('model','user','rule','import','system')));
-- shape: {source, model_id, prompt_version, confidence, decided_at}
```

`transaction` carries `prov_amount`, `prov_merchant`, `prov_category`, `prov_date`, `prov_account`.
`transaction_split` carries `prov`. `merchant_category_rule` and `recurring_expense` carry `prov`.

Rules:

- `source='user'` → `confidence` is **NULL**, never a fabricated score. A human is not 0.94 confident.
- `source='rule'` → `model_id` NULL, `prompt_version` NULL, and the rule id in
  `prov->>'rule_id'`. Rules are applied after the model and before persist; a hit overwrites
  `category_id` and stamps `prov_category.source='rule'`.
- `source='model'` → `model_id` and `prompt_version` are **both required**. A model-sourced field
  with no prompt version is unattributable and therefore un-regressable; a trigger rejects it.
- `source='system'` → set by a server derivation (`amount_home_minor`, `occurred_local_date`).
- `decided_at` is server time at persist, not device time.

### 8.2 Row level — "replay this parse exactly"

Seven stamps must be recoverable for every AI-sourced transaction. Replay and A/B are impossible
without all seven.

| Stamp | Where it lives |
|---|---|
| `prompt_version` | `extraction_result.prompt_version` (and per-field in `prov_*`) |
| `model_id` | `extraction_result.model_id` (and per-field in `prov_*`) |
| `parser_version` | `extraction_result.parser_version` |
| `normalizer_version` | `extraction_result.normalizer_version` |
| `market_config_version` | `extraction_result.market_config_version` |
| `asr_provider` | `capture.transcript_provider` |
| `asr_model` | `capture.transcript_model` |

`transaction.source_extraction_id` is the join. Because `capture` evidence is immutable and every
attempt is retained, any transaction can be replayed against a new prompt version and diffed against
what shipped. A regression is attributable to a specific `model_id` + `prompt_version` pair, which is
what the nightly accuracy gate needs to bisect.

### 8.3 Change level — "what happened to this row afterwards?"

`audit_log` — one row per mutation, carrying `field_diffs jsonb`, `actor`, `reason`, `request_id`
and `client_rev`. `request_id` is a UUIDv7 minted by `capture-intake` and propagated through the
pgmq payload, the worker, the provider call metadata and into `audit_log`, so a single identifier
traces a capture from tap to ledger row.

### 8.4 The learning loop

Every user correction of merchant or category writes both an `audit_log` diff **and** a
`merchant_category_rule` row (or increments an existing one). Rules learn only from user-confirmed
entries — a rule derived from an unconfirmed hallucination would compound the error. Three user
overrides of the same rule (`correction_count >= 3`) deactivate it. Precedence is
`merchant_id` > `normalized_key`; ties break on `(confidence DESC, hit_count DESC, created_at ASC)`.
User-supplied regex is cut from the model entirely — it is a server-side ReDoS vector with no safe
evaluation story.

---

## 9. `budget_period.spent_minor` — the exact definition

This is the number on the budget screen. It is derived, it is never written by a client, and it has
exactly one definition.

### 9.1 The counted set

A transaction contributes to `budget_period bp` (belonging to `budget b`, owned by user `u`) if and
only if **all** of the following hold:

1. `t.user_id = bp.user_id`
2. `t.deleted_at IS NULL`
3. `t.flow IN ('spend','refund')` — `income` and `transfer` never contribute
4. `t.state IN ('provisional','needs_review','confirmed')` — `draft` and `void` never contribute
5. `t.occurred_local_date BETWEEN bp.period_start AND bp.period_end` — the **user's local date**,
   always, never a UTC timestamp
6. the category matches: if the transaction has splits, each split is attributed to its own
   `split.category_id`; otherwise the whole row is attributed to `t.category_id`
7. if `b.category_id IS NOT NULL`, only contributions whose attributed category is `b.category_id`
   or a descendant of it are counted; if `b.category_id IS NULL` the budget is the whole-wallet
   envelope and every contribution counts

Sign: `spend` contributes **positively**, `refund` contributes **negatively**. A refund is a separate
row and is subtracted by the same aggregate; it never mutates the original spend.

Currency: contributions are taken in the user's home currency — `amount_home_minor` when it is set,
`amount_minor` when the transaction is already in the home currency. In v1 every transaction is in
the home currency and a CI assertion enforces it; the FX path exists in the schema and in the
aggregate so that enabling it later is not a migration.

Split allocation in home currency: `split_home = round(t.amount_home_minor * s.amount_minor /
t.amount_minor)`, with the **last split by `(created_at, id)` absorbing the rounding residue** so the
parts sum exactly to the row. Without that rule, a three-way split of an odd amount loses or gains a
poisha and the budget stops reconciling.

### 9.2 Point 4 is the subtle one

`provisional` and `needs_review` rows **do** count toward `spent_minor`.

The reasoning is asymmetric-cost: a budget number that silently excludes ten unreviewed spends tells
the user they have money they do not have. A budget number that includes a spend later corrected
downward tells them they have less than they do. The first error causes an overdraft; the second
causes a pleasant surprise. So the displayed number counts everything with a durable amount.

But the *alert* must not fire on a number the machine is not sure about. Risk §6a is explicit:
budget alerts are suppressed for unconfirmed entries, and a `provisional` row must trigger no
"budget exceeded" push. Hence the second column:

```
spent_minor            := contributions where state IN ('provisional','needs_review','confirmed')
spent_confirmed_minor  := contributions where state = 'confirmed'
```

- The budget screen, the ring, the category breakdown and the templated weekly summary read
  **`spent_minor`**, and render the unconfirmed portion with the dashed treatment
  (`spent_minor - spent_confirmed_minor` is exactly the dashed segment).
- Every threshold evaluation — the 80% nudge, the exceeded banner, the push notification — reads
  **`spent_confirmed_minor`** against `allocated_minor + rollover_in_minor`.

That is the whole rule. One number for what is true, one number for what is certain.

### 9.3 Rollover

```
rollover_in_minor := GREATEST(0, prev.allocated_minor + prev.rollover_in_minor - prev.spent_minor)
                     when budget.rollover_enabled, else 0
```

Deficits never carry forward. Rollover reads `spent_minor`, not `spent_confirmed_minor` — the
carried surplus should reflect what was actually spent, not what was reviewed. Rollover is v1.1;
the column exists in v1 with `rollover_enabled` defaulting false.

### 9.4 Maintenance

Incrementally by an `AFTER INSERT OR UPDATE OR DELETE` row-level trigger on `transaction` and
`transaction_split`, and fully re-derived nightly by the `budget-recompute` job in the user's own
timezone. `computed_at` records the last full re-derivation. **The nightly re-derivation is
authoritative**; if the incremental value and the re-derived value differ, the re-derived value wins
and the difference is logged as a metric (`budget_drift_minor`) — a non-zero drift is a defect in the
trigger, not a rounding fact of life.

---

## 10. Media retention and the TTL clock

Retention is a property of the media blob, never of the ledger row or the derived text.

| Rule | Value |
|---|---|
| Clock starts | at **successful parse** (`capture.parsed_at`), never at capture |
| Clock suspended | while any transaction descended from the capture is in `needs_review` or `provisional` |
| Floor | never expires sooner than **7 days after confirmation**, regardless of the setting |
| Audio default | **7 days**; user-settable 7 / 30 / Off (`Off` = delete on successful parse) |
| Image default | **180 days**; user-settable 30 / 180 / Off |
| Unparsed capture (`state ∈ {captured, queued, uploading, processing, stalled, failed}`) | **never auto-deleted**; in-app warning at 14 days; user-confirmed discard offered at 90 days |
| Derived data (`transcript`, cropped amount region, `extraction_result.payload`, `prov_*`) | lives for the life of the entry — a review card is never evidence-less |
| After expiry | the review card falls back to transcript + extracted fields with an explicit "original expired" label |

`capture_media.expires_at` is computed, not stored blind: it is recomputed by the retention job on
every run from `parsed_at`, the owning user's per-class setting, the review-suspension state and the
7-day-after-confirmation floor. Storing a single fixed expiry at parse time would ignore a row that
sits in review for three weeks.

Supabase Storage has no lifecycle rules; the hourly `retention-sweep` job is the only deletion
mechanism. It deletes the Storage object first, then nulls the row's path, in batches of 500,
idempotently, and pages when `objects_past_ttl > 0` on two consecutive runs.

---

## 11. Invariants

Every rule below is checkable. "Enforced by" names the mechanism; where it is a test, the test is
required to exist. `DB` = constraint/trigger, `RLS` = policy, `APP` = application code with a unit
test, `JOB` = scheduled job with an alert, `CI` = build-blocking check.

### Identity and ownership

| ID | Invariant | Enforced by |
|---|---|---|
| DM-INV-001 | Every row in a user-owned table has `user_id` equal to an existing `app_user.id`. | DB (FK, `NOT NULL`) |
| DM-INV-002 | A client can read no row of a user-owned table whose `user_id` differs from `auth.uid()`. | RLS + CI (generated pgTAP cross-tenant suite) |
| DM-INV-003 | A client cannot write a row whose `user_id` differs from `auth.uid()`, including by `UPDATE ... SET user_id`. | RLS `WITH CHECK` on every write policy + CI |
| DM-INV-004 | `category` and `merchant` rows with `user_id IS NULL` are readable by every authenticated user and writable by none. | RLS shape B + CI |
| DM-INV-005 | Every table in the `app` schema has RLS **enabled and forced**, and at least one policy per command, or appears on the reviewed reference-table allowlist. | CI schema lint (fails the build on a new table with no policy) |
| DM-INV-006 | Child tables carry a denormalized `user_id`; no RLS policy contains a join. | CI schema lint |
| DM-INV-007 | `service_role` appears in no shipped client bundle. | CI bundle secret scan |

### Money

| ID | Invariant | Enforced by |
|---|---|---|
| DM-INV-010 | Every monetary column is `bigint`, named `*_minor`, and accompanied by a `currency_code` on the same row or reachable through exactly one FK hop. | CI schema lint (regex over `information_schema.columns`) |
| DM-INV-011 | No column of type `float4`, `float8`, `real`, `double precision` or `money` exists anywhere in the `app` schema. | CI schema lint |
| DM-INV-012 | `transaction.amount_minor > 0`. Direction is carried by `direction`/`flow`, never by the sign of the amount. | DB `CHECK` |
| DM-INV-013 | `transaction.currency_code = account.currency_code` whenever `account_id` is set. | DB trigger `assert_currency_matches_account()` |
| DM-INV-014 | `amount_home_minor`, `fx_rate_to_home`, `fx_as_of` and `fx_rate_source` are all NULL together, or all non-NULL together. | DB `CHECK` (replaces C-6) |
| DM-INV-015 | The FX columns are non-NULL exactly when `currency_code <> app_user.home_currency`. | DB trigger |
| DM-INV-016 | `SUM(transaction_split.amount_minor) = transaction.amount_minor`, or the transaction has zero splits. | DB deferred constraint trigger |
| DM-INV-017 | Home-currency split allocation sums exactly to `amount_home_minor`; the last split by `(created_at, id)` absorbs the residue. | APP + unit test |
| DM-INV-018 | No aggregate anywhere reads `transaction.fee_minor`. The ledger effect of a fee is its child row. | CI grep + code review; APP unit test asserting fee double-count is impossible |
| DM-INV-019 | A fee child row has `fee_parent_txn_id` set, `flow='spend'`, and `category_id = bills.mfs_fee`. | DB `CHECK` + APP |
| DM-INV-020 | `currency.minor_unit` is the sole authority for the decimal exponent. No code assumes 2. | APP + i18n unit tests (JPY 0, KWD 3) |

### Time

| ID | Invariant | Enforced by |
|---|---|---|
| DM-INV-025 | `occurred_local_date = (occurred_at + tz_offset_minutes * interval '1 minute')::date`. | DB trigger |
| DM-INV-026 | Every period boundary in the product is expressed on `occurred_local_date`. No query groups or filters spend by a UTC timestamp. | CI grep over SQL + code review |
| DM-INV-027 | `tz_offset_minutes` is never updated after insert. | DB trigger (§5.3) |
| DM-INV-028 | `occurred_local_date` falls within `[capture date − 365 days, capture date + 1 day]` for any model-sourced date; outside that window the parse is escalated, never persisted. | APP + parser schema validation |
| DM-INV-029 | No timestamp is ever stored as a formatted display string. | CI schema lint (no `text` column named `*_at`) |

### Capture and evidence

| ID | Invariant | Enforced by |
|---|---|---|
| DM-INV-035 | A capture reaches `captured` with the network unavailable, the app force-stopped and no valid session. Capture never blocks on auth, sync, quota or config fetch. | APP + E2E (20/20 in airplane mode with the backend DNS-blackholed) |
| DM-INV-036 | Write order is: media to `tmp/{capture_id}.part` → `fsync(file)` → `fsync(dir)` → atomic `rename()` → `INSERT` capture row in a transaction → commit → **then** any success signal to the user. Nothing lives only in memory. | APP + E2E (process kill at each step) |
| DM-INV-037 | `capture.id` is a UUIDv7 minted on-device before any network call, and is the `Idempotency-Key` for its upload. | APP + unit test |
| DM-INV-038 | An evidence column of `capture` (§5.1) never changes once non-NULL. | DB `BEFORE UPDATE` trigger |
| DM-INV-039 | `extraction_result` is unique on `(capture_id, attempt_no)` and is never updated or deleted by any client. | DB unique index + RLS (no UPDATE/DELETE policy) |
| DM-INV-040 | No capture is deleted by any automatic process. `discarded` is reachable only by an explicit user action. | APP + RLS + JOB assertion (`any C0 delete without user confirm` pages) |
| DM-INV-041 | A media file with no capture row older than 10 minutes is deleted by the startup sweep; a capture row whose `storage_path` has no file is marked `failed` with `last_error='orphan_blob_missing'`. Reconciliation runs in both directions. | APP startup sweep + integration test |
| DM-INV-042 | Every parse attempt is retained. A capture that reaches `parsed` has at least one `extraction_result` row; a capture that reaches `failed` has at least one row or a `last_error`. | JOB assertion |
| DM-INV-043 | Media objects live only in private buckets under `{user_id}/{YYYY}/{MM}/{capture_id}/{seq}.{ext}`; read URLs are signed with TTL ≤ 60 s and upload URLs ≤ 15 min. | Storage RLS + CI (`count(*) from storage.buckets where public` must be 0; TTL assertion) |

### Capture ↔ transaction

| ID | Invariant | Enforced by |
|---|---|---|
| DM-INV-050 | A transaction row always has a positive amount. A parse that produces no amount produces **no transaction**; the capture stays in the review queue. | DB `CHECK` + APP |
| DM-INV-051 | `(capture_id, capture_seq)` is unique among non-deleted rows. Sibling transactions from one utterance are numbered 0..N−1. | DB partial unique index |
| DM-INV-052 | `dedupe_key` is unique among non-deleted rows and is always non-NULL: `sha256(user_id || COALESCE(capture_id || ':' || capture_seq, 'manual:' || id))`. | DB partial unique index + DB trigger |
| DM-INV-053 | A retried upload of the same capture maps to the same transaction ids. The insert uses `ON CONFLICT (dedupe_key) DO UPDATE SET updated_at = transaction.updated_at RETURNING id` — a no-op touch, because `DO NOTHING` returns zero rows and breaks the retry path. | DB + integration test |
| DM-INV-054 | `(user_id, wallet_slug, counterparty_ref)` is unique among non-deleted rows where both are non-NULL. Re-sharing a wallet screenshot updates the existing transaction and appends a `capture_media` asset; it never creates a second row. | DB partial unique index + E2E (share one screenshot 3× → 1 transaction, 3 assets) |
| DM-INV-055 | Idempotency precedence is strict: `(wallet_slug, counterparty_ref)` → content hash of the pre-downsample original → client UUID. | APP + unit test |
| DM-INV-056 | On a dedupe hit, the later capture may overwrite only NULL fields and fields whose `prov_*.source='model'` with strictly lower confidence. `occurred_at` and any field with `prov_*.source='user'` are never overwritten. | APP + unit test |
| DM-INV-057 | Discarding a capture voids its descendant transactions; it never deletes them. | APP + integration test |
| DM-INV-058 | `transaction.capture_id IS NULL` implies the row was created by manual entry and was born `confirmed`. | APP + assertion |

### State machine

| ID | Invariant | Enforced by |
|---|---|---|
| DM-INV-060 | Only the transitions drawn in §4.1 and §4.2 are legal. Unit tests cover every legal edge and reject at least 10 illegal ones. | APP + unit tests |
| DM-INV-061 | `transaction.needs_review` is a generated column over `state`; it is never written independently. | DB `GENERATED ALWAYS ... STORED` |
| DM-INV-062 | `state='void'` and `deleted_at IS NOT NULL` are set together, always, in one statement. | DB `CHECK ((state='void') = (deleted_at IS NOT NULL))` |
| DM-INV-063 | A re-parse of a `confirmed` row changes no user-sourced field and does not change `state`. | APP + unit test |
| DM-INV-064 | Neither `failed` nor `stalled` is terminal, and neither deletes anything. Only explicit user discard reaches a terminal delete. | APP |
| DM-INV-065 | Transport failures and offline time never accrue toward the 8-failure abandonment count; only server-acknowledged failures do. | APP + unit test |
| DM-INV-066 | A `transfer` has either two legs sharing one `transfer_group_id`, or one leg and an explicit `transfer_group_id IS NULL` (a one-sided transfer out of tracked accounts). | APP + JOB assertion |

### Provenance

| ID | Invariant | Enforced by |
|---|---|---|
| DM-INV-070 | `prov_*.source='user'` implies `confidence IS NULL`. No fabricated model score is ever attached to a human decision. | DB trigger |
| DM-INV-071 | `prov_*.source='model'` implies both `model_id` and `prompt_version` are present. | DB trigger |
| DM-INV-072 | Every transaction with `source_extraction_id IS NOT NULL` can recover all seven replay stamps of §8.2. | JOB assertion |
| DM-INV-073 | In any conflict, a user-sourced field beats a model-sourced field regardless of clock. | APP (`sync_push`) + unit test |
| DM-INV-074 | Every mutation of a domain row writes exactly one `audit_log` row carrying `field_diffs` and `request_id`. | DB trigger + integration test |
| DM-INV-075 | `merchant_category_rule` rows are created only from **user-confirmed** transactions. | APP + unit test |
| DM-INV-076 | No `merchant_category_rule` has `match_kind='regex'`. | DB `CHECK` |
| DM-INV-077 | A rule hit never bypasses the amount, currency or direction confidence bars. | APP + unit test |

### Sync

| ID | Invariant | Enforced by |
|---|---|---|
| DM-INV-080 | Every write bumps the row `rev` and sets `field_rev[f]` to the new `rev` for each touched field `f`. | DB trigger |
| DM-INV-081 | `sync_push` accepts a field iff `base_field_rev >= stored field_rev` **or** incoming `source='user'` and stored `source='model'`. Otherwise the field is rejected and returned in the 409 body with the server value. No silent clobber. | APP + integration test (409 round-trip) |
| DM-INV-082 | Delta pull is ordered `(updated_at, id)` and served by `INDEX (user_id, updated_at, id)` on every synced table. | DB indexes + CI schema lint |
| DM-INV-083 | Tombstones are returned by pull and retained 180 days; a client older than that is forced into full resync. | JOB + APP |
| DM-INV-084 | The device never writes a derived column (`spent_minor`, `spent_confirmed_minor`, `amount_home_minor`, `occurred_local_date`, `current_amount_minor`, `rollover_in_minor`). | RLS shape F + `sync_push` field allowlist + unit test |

### Budget

| ID | Invariant | Enforced by |
|---|---|---|
| DM-INV-090 | `spent_minor` equals the §9.1 aggregate exactly, at every moment observable by a client. | DB trigger + nightly `budget-recompute` + `budget_drift_minor` metric alert |
| DM-INV-091 | `spent_confirmed_minor <= spent_minor` always. | DB `CHECK` |
| DM-INV-092 | Budget threshold alerts read `spent_confirmed_minor` only. A `provisional` row never triggers a budget push. | APP + E2E (a provisional row raises the total and fires no alert) |
| DM-INV-093 | `income` and `transfer` never contribute to any spend total or budget. | APP + unit test |
| DM-INV-094 | `budget_period` rows are unique on `(budget_id, period_start)` and tile their budget's active range with no gaps and no overlaps. | DB unique index + JOB assertion |
| DM-INV-095 | `SUM(budget_category_limit.limit_minor) <= budget.amount_minor` for a given budget, or the over-allocation is surfaced to the user rather than silently accepted. | APP (warning, not a hard constraint — over-allocating envelopes is a legitimate user choice) |
| DM-INV-096 | Deleting or voiding a transaction recomputes every budget period it contributed to, including periods it moved out of when its date changed. | DB trigger + integration test |

### Retention, privacy, security

| ID | Invariant | Enforced by |
|---|---|---|
| DM-INV-100 | The media TTL clock starts at `parsed_at`, is suspended while any descendant transaction is `needs_review` or `provisional`, and never expires sooner than 7 days after confirmation. | JOB + unit test over the expiry function |
| DM-INV-101 | An unparsed capture is never auto-deleted. | JOB assertion (pages on violation) |
| DM-INV-102 | Derived text (`transcript`, `extraction_result.payload`, cropped amount region) outlives the media blob and is deleted only with the entry. | JOB + integration test |
| DM-INV-103 | `counterparty_msisdn` is stored masked (last 4 digits only). The unmasked value is never persisted. | APP + CI redaction fixtures (≥30; build fails on an unmasked match) |
| DM-INV-104 | No amount, merchant string, transcript, or media byte reaches any analytics, crash-reporting or logging sink. | CI telemetry schema check + code review |
| DM-INV-105 | Every `SECURITY DEFINER` function sets `search_path = ''` and schema-qualifies every reference. | CI schema lint |
| DM-INV-106 | Every view over an RLS table is created `WITH (security_invoker = on)`. | CI schema lint |
| DM-INV-107 | Migrations and backfills run as a dedicated `migrator` role with `BYPASSRLS`; `FORCE RLS` otherwise silently zero-rows the owner. | Migration harness + CI |
| DM-INV-108 | Merchant strings re-entering a prompt through merchant memory are wrapped as untrusted data and constrained to `≤64 chars, [\p{L}\p{N} .\-]` — second-order injection is a live path. | APP + adversarial corpus (0 auto-commits to pass) |

---

## 12. Open items

| Item | Blocks | Resolution path |
|---|---|---|
| `transaction_split` ships with schema and aggregate support but no v1 UI. The aggregate must be correct from day one because enabling the UI must not be a migration. | nothing | v1.1 UI work |
| `recurring_expense`, `goal` and `insight` are defined and migrated in v1 but carry no writer and no reader. They exist so the ledger's shape does not change when they are built. | nothing | v1.1 / v2 |
| Multi-currency is schema-complete and CI-asserted off in v1 (`currency_code = home_currency`). | nothing | enable when a second market ships |
| Whether a `refund` should be linkable to its original spend by id rather than only by category and period. | reporting fidelity | decide with the ledger/dashboard spec |

## References

- [data-dictionary.md](./data-dictionary.md) — every table, column, index, constraint and RLS shape
- [taxonomy.md](./taxonomy.md) — categories, payment methods, merchant gazetteer
- [../04-architecture/sync-protocol.md](../04-architecture/sync-protocol.md) — `rev`/`field_rev`, 409 contract, tombstones
- [../04-architecture/ai-pipeline.md](../04-architecture/ai-pipeline.md) — extraction schema, confidence, escalation
- [../02-requirements/capture-spec.md](../02-requirements/capture-spec.md) — capture contract and confidence routing
- [../06-quality/security-privacy.md](../06-quality/security-privacy.md) — data classes, retention table, RLS lint
