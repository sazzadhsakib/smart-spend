---
status: draft
owner: founder
version: 0.2.0
updated: 2026-08-10
phase: 3-architecture
---

# Data dictionary

Every table, every column, every constraint. Downstream migrations and client models are generated
from this document, so a missing column here becomes a migration later.

Read [domain-model.md](./domain-model.md) first — it owns the entity semantics, the state machines
and the invariants (`DM-INV-nnn`) that the constraints below implement. This document owns the
shapes.

**ID scheme.** One `DM-nnn` per dictionary entry. `DM-001`–`DM-009` are conventions, types and
policy shapes; `DM-010`+ are tables. A column is referenced as `DM-025.amount_minor`.

**Schema layout.** All domain tables live in schema `app` and are exposed through `public` views
created `WITH (security_invoker = on)`. Migrations are forward-only in `supabase/migrations/`,
applied by CI. Nothing in either schema is reachable by the `anon` role.

---

## Conventions

### DM-001 — Money

Every monetary value is a `bigint` count of **minor units** with a `_minor` suffix, paired with an
ISO-4217 `currency_code char(3)` and the exponent held in `currency.minor_unit` (BDT 2, JPY 0,
KWD 3). No `float`, `double precision`, `real`, `numeric` or `money` column ever holds an amount.
`numeric` is permitted only for **rates and scores**: `fx_rate.rate numeric(18,8)` and
`confidence numeric(4,3)`.

Amounts are unsigned. Direction is carried by `transaction.direction` and `transaction.flow`, never
by the sign of `amount_minor` (`DM-INV-012`).

### DM-002 — `⟨std⟩`: the standard columns on every domain table

Written out once here; each domain table's column list ends with a `⟨std⟩` row referring back to
this entry. Any table that deviates says so explicitly in its own section.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `created_at` | `timestamptz` | no | `now()` | — | Server time at first persist. Never updated. |
| `updated_at` | `timestamptz` | no | `now()` | — | Set by trigger on every write. Half of the delta-pull cursor. |
| `rev` | `int` | no | `1` | `CHECK (rev >= 1)` | Row version. Incremented by trigger on every write. |
| `field_rev` | `jsonb` | no | `'{}'` | — | `{column_name: rev}` for every column ever written. Drives field-level merge. |
| `deleted_at` | `timestamptz` | yes | `NULL` | — | Soft delete. Tombstones are returned by `sync_pull` and hard-deleted after 180 days. |

```sql
CREATE OR REPLACE FUNCTION app.tg_std_write() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  NEW.rev        := COALESCE(OLD.rev, 0) + 1;
  NEW.field_rev  := app.merge_field_rev(COALESCE(OLD.field_rev,'{}'::jsonb),
                                        app.changed_fields(OLD, NEW), NEW.rev);
  RETURN NEW;
END $$ LANGUAGE plpgsql;
```

**Exempt from `⟨std⟩`** — append-only logs and operational tables, by design, each stated in its own
section: `extraction_result` (DM-024), `audit_log` (DM-033), `consent_record` (DM-016),
`currency` (DM-010), `fx_rate` (DM-011), `app_config` (DM-012), `prompt_version` (DM-013),
`cost_ledger` (DM-034), `sync_cursor` (DM-035).

### DM-003 — `⟨own⟩`: ownership

```sql
user_id uuid NOT NULL REFERENCES app.app_user(id) ON DELETE CASCADE
```

Denormalized onto every child table, including grandchildren, so that no RLS policy ever contains a
join (`DM-INV-006`). Workers run as `service_role` and pass `user_id` explicitly.

### DM-004 — `provenance` domain

```sql
CREATE DOMAIN provenance AS jsonb CHECK (
  VALUE IS NULL OR (VALUE ? 'source' AND VALUE->>'source' IN
    ('model','user','rule','import','system')));
-- shape: {source, model_id, prompt_version, confidence, decided_at, rule_id?, evidence?}
```

`jsonb`, not a composite type: PostgREST serialises composites poorly, they are unindexable, and
`ALTER TYPE` is blocked once tables depend on them. Shape enforced by the `CHECK` plus a trigger
implementing `DM-INV-070` (`source='user'` ⇒ `confidence IS NULL`) and `DM-INV-071`
(`source='model'` ⇒ `model_id` and `prompt_version` both present).

### DM-005 — Enumerated types

```sql
CREATE TYPE money_direction AS ENUM ('debit','credit');
CREATE TYPE field_source    AS ENUM ('model','user','rule','import','system');
CREATE TYPE capture_kind    AS ENUM ('voice','receipt_image','manual');
CREATE TYPE capture_state   AS ENUM ('captured','queued','uploading','processing','parsed',
                                     'needs_review','confirmed','stalled','failed','discarded');
CREATE TYPE txn_state       AS ENUM ('draft','provisional','needs_review','confirmed','void');
CREATE TYPE txn_flow        AS ENUM ('spend','income','transfer','refund');
CREATE TYPE period_kind     AS ENUM ('monthly','weekly','custom');
```

`provisional` is added to `txn_state` per correction C-3 in the domain model. `sms` and `email` are
added to `capture_kind` by migration only if those paths are ever built; they are out of scope.

**Market-varying value sets are never enums and never `IN (...)` CHECKs** — both are equally rigid,
and either would make "add JazzCash for Pakistan" a schema migration. `payment_method`,
`wallet_slug`, `wallet_txn_type` and `account.kind` are `text` with a **shape** constraint
(`~ '^[a-z][a-z0-9_]{0,23}$'`); the value set is validated at write time against the active market
YAML ([taxonomy.md](./taxonomy.md) §4.3).

Product-level value sets that do **not** vary by market keep a real enum or an `IN (...)` CHECK,
because rigidity is the point there: the three state enums, `capture.entry_point`,
`capture.blocked_reason`, `capture.detected_document_kind`,
`capture_media.retention_class`, `device.platform`, `consent_record.purpose`.

### DM-006 — Identifiers

Every domain primary key is `uuid`. Ids that originate on a device — `capture.id`,
`capture_media.id`, `transaction.id`, and any row a client may create offline — are **UUIDv7 minted
on-device before any network call**, which makes them time-ordered, index-friendly and usable as an
`Idempotency-Key`. Server-created rows use `gen_random_uuid()`. `audit_log` deliberately does not use
`bigserial`: a global sequence leaks row counts across tenants.

### DM-007 — RLS policy shapes

Every table in `app` runs `ENABLE ROW LEVEL SECURITY` **and** `FORCE ROW LEVEL SECURITY`, with one
policy per command. Each table below names its shape.

```sql
-- Shape A — user-owned (the default)
CREATE POLICY p_sel ON app.<t> FOR SELECT USING (user_id = (SELECT auth.uid()));
CREATE POLICY p_ins ON app.<t> FOR INSERT WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY p_upd ON app.<t> FOR UPDATE USING (user_id = (SELECT auth.uid()))
                                        WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY p_del ON app.<t> FOR DELETE USING (user_id = (SELECT auth.uid()));

-- Shape B — catalog with system rows (category, merchant, merchant_alias)
--   CRITICAL: system rows carry user_id IS NULL. A naive user_id = auth.uid() read policy makes the
--   entire system taxonomy invisible to every user and every parser category_slug resolves to
--   nothing. This is the single highest-consequence policy in the schema.
CREATE POLICY p_sel ON app.<t> FOR SELECT
  USING (user_id IS NULL OR user_id = (SELECT auth.uid()));
CREATE POLICY p_ins ON app.<t> FOR INSERT WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY p_upd ON app.<t> FOR UPDATE USING (user_id = (SELECT auth.uid()))
                                        WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY p_del ON app.<t> FOR DELETE USING (user_id = (SELECT auth.uid()));

-- Shape C — reference, read-all (currency, fx_rate)
CREATE POLICY p_sel ON app.<t> FOR SELECT TO authenticated USING (true);
-- writes: service_role only (no policy)

-- Shape D — append-only, own-read (audit_log, consent_record, extraction_result)
CREATE POLICY p_sel ON app.<t> FOR SELECT USING (user_id = (SELECT auth.uid()));
CREATE POLICY p_ins ON app.<t> FOR INSERT WITH CHECK (user_id = (SELECT auth.uid()));
-- no UPDATE policy, no DELETE policy, for any client role, ever

-- Shape E — deny-all to clients (prompt_version)
CREATE POLICY p_deny ON app.<t> FOR ALL USING (false) WITH CHECK (false);
-- service_role only

-- Shape F — user-owned, server-derived: client reads, never writes
--   (budget_period, cost_ledger, and every derived column)
CREATE POLICY p_sel ON app.<t> FOR SELECT USING (user_id = (SELECT auth.uid()));
-- no INSERT/UPDATE/DELETE policy; the server writes as service_role

-- Shape G — client-visible config subset (app_config)
CREATE POLICY p_sel ON app.<t> FOR SELECT TO authenticated USING (is_client_visible);
```

**Bootstrap that must not be forgotten**, or every new table silently re-inherits default grants:

```sql
REVOKE ALL ON ALL TABLES IN SCHEMA app, public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres, supabase_admin IN SCHEMA app, public
  REVOKE ALL ON TABLES FROM anon, authenticated;
```

**Lint interaction.** The CI schema lint rejects any policy whose `USING`/`WITH CHECK` does not
reference `auth.uid()` — a `USING (true)` blacklist is trivially bypassed by `1=1`. Shapes C, E and G
therefore require an entry on the reviewed **reference-table allowlist** (`supabase/tests/rls_allowlist.sql`),
and each allowlisted table carries a second assertion that it has no `user_id` column and holds no
user data. Any migration touching `pg_policies` requires a second reviewer.

**Storage.** Buckets `captures-audio` and `captures-images` are private. Object policy:
`(storage.foldername(name))[1] = auth.uid()::text`. Read URLs are signed with TTL ≤ 60 s, upload URLs
≤ 15 min. CI fails if `select count(*) from storage.buckets where public` > 0.

### DM-008 — Time and timezone

All instants are `timestamptz` stored in UTC. Local dates are `date` columns derived from a stored
device offset, never from `AT TIME ZONE` on read: a generated column cannot read
`app_user.timezone`, and a UTC-derived date puts a 01:00 Dhaka purchase on the previous day. No
column ever stores a formatted display string (`DM-INV-029`).

### DM-009 — Naming rules

`snake_case`; singular table names; `*_minor` for money; `*_at` for instants; `*_on`/`*_date` for
dates; `*_id` for foreign keys; `is_*`/`has_*` for booleans; `*_i18n` for locale-keyed `jsonb`
(`{"en":"Groceries","bn":"বাজার"}`); `prov_*` for `provenance` columns; `*_slug` for stable
config-defined string identifiers.

---

# Reference and configuration tables

## DM-010 — `currency`

**Purpose.** The authority for the minor-unit exponent. Every money column resolves its decimal
placement here; no code assumes 2 (`DM-INV-020`).

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `code` | `char(3)` | no | — | PK | ISO-4217 alpha. |
| `minor_unit` | `smallint` | no | — | `CHECK (minor_unit BETWEEN 0 AND 4)` | BDT 2, JPY 0, KWD 3. |
| `symbol` | `text` | yes | `NULL` | — | `৳`, `$`. Display only. |
| `name_i18n` | `jsonb` | no | — | — | `{"en":"Bangladeshi Taka","bn":"টাকা"}`. |
| `is_active` | `boolean` | no | `true` | — | Inactive currencies stay resolvable for historical rows. |

**Indexes / constraints.** PK `(code)`.
**RLS.** Shape C (allowlisted). **`⟨std⟩`:** exempt — reference data, seeded by migration.

## DM-011 — `fx_rate`

**Purpose.** Dated conversion rates for `amount_home_minor`. Schema-complete in v1; unused, because
v1 asserts `transaction.currency_code = app_user.home_currency`.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `base` | `char(3)` | no | — | PK part, FK → `currency(code)` | |
| `quote` | `char(3)` | no | — | PK part, FK → `currency(code)` | |
| `as_of` | `date` | no | — | PK part | The rate's effective date; a transaction pins `fx_as_of`. |
| `rate` | `numeric(18,8)` | no | — | `CHECK (rate > 0)` | A rate, not money — `numeric` is correct here. |
| `source` | `text` | no | — | — | `exchangerate.host` in v1. |

**Indexes / constraints.** PK `(base, quote, as_of)`.
**RLS.** Shape C (allowlisted). **`⟨std⟩`:** exempt.

## DM-012 — `app_config`

**Purpose.** Every tunable that must change without shipping a binary: model ids, escalation
thresholds, confidence bars, category taxonomy version, feature flags, plan caps, market config
pointer, matching thresholds. Fetching it must never block capture; the client ships bundled
defaults and refreshes at most once per 24 h, version-pinned, last-known-good cached.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `key` | `text` | no | — | PK, `CHECK (key ~ '^[a-z0-9_.]+$')` | Dotted namespace. |
| `value` | `jsonb` | no | — | — | |
| `is_client_visible` | `boolean` | no | `false` | — | Drives RLS shape G. Prompt bodies and provider config are never client-visible. |
| `min_app_version` | `text` | yes | `NULL` | — | Gate for a key an older client cannot render. |
| `description` | `text` | yes | `NULL` | — | |
| `updated_at` | `timestamptz` | no | `now()` | — | |
| `updated_by` | `text` | yes | `NULL` | — | Operator or job name. |

**Key registry** (normative; adding a key here is not a migration, adding a column is):

| Key | Client visible | Purpose |
|---|---|---|
| `model.tier_a.id` / `model.tier_b.id` | no | Parser model ids. Never hardcoded. |
| `model.tier_a.max_tokens` / `tier_b.max_tokens` | no | 1024 / 1536. |
| `model.tier_a.timeout_s` / `tier_b.timeout_s` | no | 30 / 90. |
| `parse.threshold.amount` | no | Escalation bar, provisional 0.90, derived nightly. |
| `parse.threshold.currency` | no | Provisional 0.95. |
| `parse.threshold.overall` | no | Provisional 0.85. |
| `parse.escalation.max` / `parse.retry.max` | no | 1 / 1. |
| `confidence.autoaccept.*` | yes | Per-field bars: amount 0.92, currency 0.95, direction 0.90, date 0.85, merchant 0.80, category 0.75, payment_method 0.70 — provisional until the calibration gate re-derives them from target precision. |
| `confidence.isotonic.<field>` | no | Fitted calibration mapping. |
| `autocommit.magnitude_gate.fallback_minor` | yes | 150000 (৳1,500). |
| `autocommit.magnitude_gate.ceiling_minor` | yes | 1000000 (৳10,000). |
| `merchant.match.accept` / `.chip` / `.block` | yes | 0.82 / 0.70 / 0.45. See [taxonomy.md](./taxonomy.md) §5. |
| `quota.ai_captures_per_month` / `.per_day` | yes | 30 / 20. |
| `retention.audio_days.default` / `.allowed` | yes | 7 / `[7,30,0]`. |
| `retention.image_days.default` / `.allowed` | yes | 180 / `[30,180,0]`. |
| `retention.unparsed.warn_days` / `.discard_days` | yes | 14 / 90. |
| `retention.tombstone_days` | no | 180. |
| `upload.backoff_schedule_s` | yes | `[2,5,15,60,300,1800,7200,21600]`, ±20% jitter. |
| `upload.max_server_acked_failures` | yes | 8. |
| `media.image.long_edge_px` / `.jpeg_q` / `.target_bytes` / `.hard_cap_bytes` | yes | 1568 / 80 / 300000 / 500000. |
| `media.audio.bitrate_kbps` / `.sample_rate_hz` / `.max_s` / `.silence_stop_s` / `.min_s` | yes | 24 / 16000 / 120 / 2.5 / 0.6. |
| `market.active_code` / `market.config_version` | yes | `BD` / e.g. `bd-2026.08.1`. |
| `signed_url.read_ttl_s` / `.upload_ttl_s` | no | 60 / 900. |
| `flag.*` | yes | Feature flags. |

**Indexes / constraints.** PK `(key)`.
**RLS.** Shape G (allowlisted). **`⟨std⟩`:** exempt.

## DM-013 — `prompt_version`

**Purpose.** Prompts are data, never code literals, and never reach a device. Every
`extraction_result` and every model-sourced `prov_*` names a row here, which is what makes a
regression attributable and a replay possible.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `text` | no | — | PK | Human-readable, e.g. `receipt-bd-v7`. Stamped into `prov_*.prompt_version`. |
| `kind` | `text` | no | — | `CHECK (kind IN ('parse_voice','parse_receipt','parse_wallet','digest','classifier'))` | |
| `locale` | `text` | no | `'bn-BD'` | — | |
| `market_code` | `char(2)` | no | `'BD'` | — | |
| `body` | `text` | no | — | — | The prompt template. Never client-readable. |
| `body_sha256` | `text` | no | — | `UNIQUE (kind, body_sha256)` | Prevents two ids for identical text. |
| `schema_version` | `text` | no | — | — | The extraction JSON Schema it targets, e.g. `1.2.0`. |
| `model_tier` | `text` | yes | `NULL` | `CHECK (model_tier IN ('cheap','strong'))` | NULL = tier-agnostic. |
| `active_from` | `timestamptz` | yes | `NULL` | — | |
| `active_until` | `timestamptz` | yes | `NULL` | — | |
| `is_active` | `boolean` | no | `false` | — | At most one active row per `(kind, locale, market_code, model_tier)`. |
| `notes` | `text` | yes | `NULL` | — | |
| `created_at` | `timestamptz` | no | `now()` | — | |

**Indexes / constraints.**
```sql
CREATE UNIQUE INDEX ON app.prompt_version (kind, locale, market_code, COALESCE(model_tier,''))
  WHERE is_active;
```
Rows are never updated once referenced by an `extraction_result`; a change mints a new id.
**RLS.** Shape E — deny-all to clients (allowlisted). **`⟨std⟩`:** exempt.

---

# Identity

## DM-014 — `app_user`

**Purpose.** The profile attached to a Supabase auth user. A row exists from first launch, because
identity begins with **anonymous sign-in** — a real `auth.users` row always exists, so RLS holds and
pre-signup re-parenting never has to happen. Phone OTP later links to the same id.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK, FK → `auth.users(id) ON DELETE CASCADE` | |
| `display_name` | `text` | yes | `NULL` | — | |
| `home_currency` | `char(3)` | no | `'BDT'` | FK → `currency(code)` | Authority for `amount_home_minor`. |
| `locale` | `text` | no | `'bn-BD'` | — | BCP-47. |
| `timezone` | `text` | no | `'Asia/Dhaka'` | — | IANA. Used by nightly jobs to pick a local day boundary. |
| `market_code` | `char(2)` | no | `'BD'` | — | Selects `config/markets/<code>.yaml`. |
| `week_starts_on` | `smallint` | no | **`5`** | `CHECK (week_starts_on BETWEEN 0 AND 6)` | 0=Mon…6=Sun; **5 = Saturday** for BD (govt weekend Fri–Sat). Correction C-1. |
| `audio_retention_days` | `int` | no | `7` | `CHECK (audio_retention_days IN (0,7,30))` | 0 = delete on successful parse. Correction C-2. |
| `image_retention_days` | `int` | no | `180` | `CHECK (image_retention_days IN (0,30,180))` | 0 = delete on successful parse. Correction C-2. |
| `deferred_ai_mode` | `boolean` | no | `false` | — | Set when the plan cap is breached: captures persist and enqueue with `defer_until`, never degrade. |
| `wifi_only_upload` | `boolean` | no | `false` | — | Capture stays local-first either way. |
| `app_lock_enabled` | `boolean` | no | `true` | — | Biometric/PIN before amounts are shown. Default on — shared devices are common in BD. |
| `analytics_opt_out` | `boolean` | no | `false` | — | Telemetry off must not degrade capture. |
| `is_anonymous` | `boolean` | no | `true` | — | Cleared when phone OTP links. |
| `phone_verified_at` | `timestamptz` | yes | `NULL` | — | |
| `plan_slug` | `text` | no | `'free'` | `CHECK (plan_slug IN ('free'))` | v1 is free-only; the CHECK widens when monetization is decided. |
| `invite_code` | `text` | yes | `NULL` | — | 5,000-user invite cap. |
| `magnitude_gate_minor` | `bigint` | yes | `NULL` | `CHECK (magnitude_gate_minor > 0)` | **Derived nightly**: p90 of the last 90 days of *user-confirmed* `flow='spend'` amounts, minimum 20 samples, else the config fallback ৳1,500, hard ceiling ৳10,000. Only confirmed entries feed it, so a confirmed hallucination cannot inflate it. Applies to `flow='spend'` only. |
| `onboarding_completed_at` | `timestamptz` | yes | `NULL` | — | |
| `deletion_requested_at` | `timestamptz` | yes | `NULL` | — | Starts the 30-day deletion job. |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.** PK `(id)`; `INDEX (user_id...)` n/a; `INDEX (deletion_requested_at) WHERE deletion_requested_at IS NOT NULL`.
**RLS.** Shape A with `user_id` replaced by `id`. No `DELETE` policy — account deletion is a job, not a client statement.

## DM-015 — `device`

**Purpose.** One row per install. Carries the push token, the capability facts the support path
needs, and the revocation handle for sign-out-everywhere. Folds the source's `device_push_token`
(correction C-10).

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | UUIDv7, minted on-device at first launch. |
| `user_id` | `uuid` | no | — | `⟨own⟩` | |
| `device_key` | `text` | no | — | `UNIQUE (user_id, device_key)` | Stable per-install string; survives app updates, not reinstalls. |
| `platform` | `text` | no | — | `CHECK (platform IN ('ios','android'))` | Both ship in v1. |
| `os_version` | `text` | yes | `NULL` | — | |
| `app_version` | `text` | yes | `NULL` | — | |
| `model_name` | `text` | yes | `NULL` | — | Device model, for the LOW/MID performance cohort split. |
| `locale` | `text` | yes | `NULL` | — | |
| `timezone` | `text` | yes | `NULL` | — | |
| `push_token` | `text` | yes | `NULL` | — | FCM/APNs. |
| `push_provider` | `text` | yes | `NULL` | `CHECK (push_provider IN ('fcm','apns'))` | |
| `push_token_updated_at` | `timestamptz` | yes | `NULL` | — | |
| `push_permission` | `text` | yes | `NULL` | `CHECK (push_permission IN ('granted','denied','not_asked'))` | Requested at first failure, never at first launch. |
| `first_seen_at` | `timestamptz` | no | `now()` | — | |
| `last_seen_at` | `timestamptz` | yes | `NULL` | — | |
| `revoked_at` | `timestamptz` | yes | `NULL` | — | Sign-out-everywhere. |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.** PK `(id)`; `UNIQUE (user_id, device_key)`; `INDEX (user_id, updated_at, id)`.
**RLS.** Shape A. No amount, merchant, balance or date is ever stored here.

## DM-016 — `consent_record`

**Purpose.** The append-only consent log. A grant is a row; a revocation is another row with
`granted = false`. Nothing here is ever updated — a consent log that can be edited is not a consent
log. Because anonymous sign-in mints a real user id at first launch and phone OTP links to that same
id, consent rows never need re-parenting and no `anon`/`user` subject split or `merged_from` column
is required.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK | |
| `user_id` | `uuid` | no | — | `⟨own⟩` | |
| `purpose` | `text` | no | — | `CHECK (purpose IN ('cloud_ai','improve_ai','analytics','terms','privacy_policy','notifications'))` | `cloud_ai` is the one that gates parsing. |
| `granted` | `boolean` | no | — | — | |
| `policy_version` | `text` | no | — | — | Key into `app_config` (`policy.<kind>.<locale>`), which holds the exact text shown. |
| `policy_sha256` | `text` | no | — | — | Hash of the text actually rendered, so the shown copy is provable. |
| `locale` | `text` | no | — | — | The locale the user read it in. |
| `surface` | `text` | yes | `NULL` | `CHECK (surface IN ('pre_mic_card','pre_camera_card','first_review','settings','onboarding'))` | Where the decision was made. |
| `device_id` | `uuid` | yes | `NULL` | FK → `device(id)` | |
| `ip_country` | `char(2)` | yes | `NULL` | — | Coarse only; no IP is stored. |
| `created_at` | `timestamptz` | no | `now()` | — | The decision instant. |

**Effective consent** for `(user_id, purpose)` is the `granted` value of the row with the greatest
`created_at`. **Absence of any row means not granted** — this is what makes it explicit consent.
With `cloud_ai` withheld, captures do **not** enqueue for parse: they land as manual-entry drafts
with media local-only, because a silently accumulating unparseable queue is worse than an honest
manual row.

**Indexes / constraints.** PK `(id)`; `INDEX (user_id, purpose, created_at DESC)`.
**RLS.** Shape D — SELECT own, INSERT own, no UPDATE, no DELETE. **`⟨std⟩`:** exempt (append-only log).

---

# Taxonomy

## DM-017 — `account`

**Purpose.** A pot of money: cash, a wallet, a bank account, a card. Multi-account is a v1.1
surface, but the column exists from day one because currency and balance semantics hang off it.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | |
| `user_id` | `uuid` | no | — | `⟨own⟩` | |
| `name` | `text` | no | — | `CHECK (length(name) BETWEEN 1 AND 64)` | |
| `kind` | `text` | no | — | `CHECK (kind ~ '^[a-z][a-z0-9_]{0,23}$')` | Shape only. BD value set: `cash`, `mfs_wallet`, `bank`, `card`, `other`, validated against the market YAML at write time (DM-005). |
| `provider_slug` | `text` | yes | `NULL` | `CHECK (provider_slug ~ '^[a-z][a-z0-9_]{0,23}$')` | `bkash`, `nagad`, `rocket`, `upay`, or a bank slug. Never rendered as a logo or brand mark. |
| `currency_code` | `char(3)` | no | — | FK → `currency(code)` | Every transaction on this account must match. |
| `opening_balance_minor` | `bigint` | no | `0` | — | |
| `is_default` | `boolean` | no | `false` | — | At most one per user. |
| `is_archived` | `boolean` | no | `false` | — | Archived accounts keep their history. |
| `sort_order` | `int` | no | `0` | — | |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.** PK `(id)`; `INDEX (user_id, updated_at, id)`;
`CREATE UNIQUE INDEX ON app.account (user_id) WHERE is_default AND deleted_at IS NULL;`
**RLS.** Shape A.

## DM-018 — `category`

**Purpose.** The spend taxonomy. **System rows carry `user_id IS NULL`** and are seeded from
`config/markets/<code>.yaml`; user rows are personal additions. Content is owned by
[taxonomy.md](./taxonomy.md).

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | Deterministic UUIDv5 of the slug for system rows, so seeding is idempotent across environments. |
| `user_id` | `uuid` | yes | `NULL` | FK → `app_user(id) ON DELETE CASCADE` | **NULL = system taxonomy.** Drives RLS shape B. |
| `parent_id` | `uuid` | yes | `NULL` | FK → `category(id)` | |
| `depth` | `smallint` | no | `0` | `CHECK (depth <= 2)` | Trigger enforces `depth = parent.depth + 1` and rejects cycles by walking to root, max 3 hops. |
| `slug` | `text` | no | — | `UNIQUE NULLS NOT DISTINCT (user_id, slug)`, `CHECK (slug ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){0,2}$')` | Dotted, stable, e.g. `food.groceries`. This is the machine identity; display names are never keys. |
| `name_i18n` | `jsonb` | no | — | — | `{"en":"Groceries","bn":"বাজার"}`. |
| `color_token` | `text` | yes | `NULL` | — | Design-system token name, not a hex value. |
| `icon_token` | `text` | yes | `NULL` | — | |
| `is_system` | `boolean` | no | `false` | — | True iff `user_id IS NULL`; enforced by CHECK. |
| `is_selectable` | `boolean` | no | `true` | — | False for group nodes and for reserved rows (`transfer.internal`) the user must not pick. |
| `flow_hint` | `txn_flow` | yes | `NULL` | — | `income` for the income subtree, `transfer` for `transfer.internal`; NULL means spend. |
| `market_pack` | `text` | yes | `NULL` | — | `core`, `bd`, `id`, `ng` — which config pack seeded this row. |
| `sort_order` | `int` | no | `0` | — | |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.**
```sql
CREATE UNIQUE INDEX ON app.category (user_id, slug) NULLS NOT DISTINCT;  -- PG15+; without
  -- NULLS NOT DISTINCT, duplicate system rows are legal because NULL <> NULL
ALTER TABLE app.category ADD CHECK (is_system = (user_id IS NULL));
CREATE INDEX ON app.category (user_id, updated_at, id);
```
**RLS.** **Shape B.** `USING (user_id IS NULL OR user_id = (SELECT auth.uid()))` on SELECT. Without
it every parser `category_slug` resolves to nothing and the app has no taxonomy at all.

## DM-019 — `merchant`

**Purpose.** The gazetteer. Global directory rows carry `user_id IS NULL`; user rows are merchants
the user added or the system proposed and the user kept.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | UUIDv5 of `(market_code, normalized_key)` for system rows. |
| `user_id` | `uuid` | yes | `NULL` | FK → `app_user(id) ON DELETE CASCADE` | **NULL = global directory.** |
| `canonical_name` | `text` | no | — | `CHECK (length(canonical_name) BETWEEN 1 AND 96)` | Display form. |
| `normalized_key` | `text` | no | — | `UNIQUE NULLS NOT DISTINCT (user_id, normalized_key)` | Output of the normalization pipeline ([taxonomy.md](./taxonomy.md) §5). |
| `aliases` | `text[]` | no | `'{}'` | — | Trigger-maintained mirror of `merchant_alias` for the parse hot path. Never written directly (correction C-8). |
| `default_category_id` | `uuid` | yes | `NULL` | FK → `category(id)` | |
| `country_code` | `char(2)` | yes | `NULL` | — | |
| `market_code` | `char(2)` | yes | `NULL` | — | Which market pack seeded it. |
| `logo_url` | `text` | yes | `NULL` | — | Unused in v1: MFS and chain marks are trademark exposure and a reliable store rejection. |
| `source` | `text` | no | `'seed'` | `CHECK (source IN ('seed','osm','user','proposed'))` | |
| `is_verified` | `boolean` | no | `false` | — | Seed rows are unverified until a human checks them. |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.**
```sql
CREATE UNIQUE INDEX ON app.merchant (user_id, normalized_key) NULLS NOT DISTINCT;
CREATE INDEX ON app.merchant USING gin (aliases);
CREATE INDEX ON app.merchant USING gin (normalized_key gin_trgm_ops);
CREATE INDEX ON app.merchant (user_id, updated_at, id);
```
Matching is exact-key **or** trigram similarity on the transliterated form. Jaro-Winkler is wrong
here — it scores shared prefixes, and Bengali transliteration variance is medial
(Shwapno / Swapno / Shopno). "Unaccented" is meaningless for Bengali conjuncts.
**RLS.** **Shape B.**

## DM-020 — `merchant_alias`

**Purpose.** One row per known surface form of a merchant, with provenance. This is what the
`merchant.aliases` array is generated from, and it is the only place a user-scoped alias can attach
to a **system** merchant row that RLS forbids the user to write.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | |
| `user_id` | `uuid` | yes | `NULL` | FK → `app_user(id) ON DELETE CASCADE` | NULL = system alias. |
| `merchant_id` | `uuid` | no | — | FK → `merchant(id) ON DELETE CASCADE` | |
| `alias` | `text` | no | — | `CHECK (length(alias) BETWEEN 1 AND 96)` | The raw surface form as seen, NFC-normalized. |
| `normalized_alias` | `text` | no | — | — | Same pipeline as `merchant.normalized_key`. |
| `script` | `text` | yes | `NULL` | `CHECK (script IN ('latn','beng','mixed'))` | |
| `locale` | `text` | yes | `NULL` | — | |
| `source` | `text` | no | `'seed'` | `CHECK (source IN ('seed','user','model','osm'))` | |
| `confidence` | `numeric(4,3)` | yes | `NULL` | `CHECK (confidence BETWEEN 0 AND 1)` | NULL when `source='user'` (`DM-INV-070`). |
| `hit_count` | `int` | no | `0` | — | |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.**
```sql
CREATE UNIQUE INDEX ON app.merchant_alias (merchant_id, normalized_alias, COALESCE(user_id,'00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX ON app.merchant_alias USING gin (normalized_alias gin_trgm_ops);
CREATE INDEX ON app.merchant_alias (user_id, updated_at, id);
```
**RLS.** **Shape B.**

**Not to be confused with** the user-facing "aliases" of the settings screen (`"chai" → food.tea_snacks`,
`"CNG" → transport.cng`). Those are *token-to-category* mappings and are stored as
`merchant_category_rule` rows with `match_kind='normalized_key'` (DM-021).

## DM-021 — `merchant_category_rule`

**Purpose.** Correction memory — the learning loop. A user correcting merchant or category writes a
rule here; the rule is applied after the model and before persist, overwriting `category_id` and
stamping `prov_category.source='rule'`.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | |
| `user_id` | `uuid` | no | — | `⟨own⟩` | Rules are always personal. |
| `match_kind` | `text` | no | — | `CHECK (match_kind IN ('merchant_id','normalized_key'))` | **`regex` is excluded from the model entirely** — a server-side ReDoS vector with no safe evaluation story. Not mitigated: cut. |
| `match_value` | `text` | no | — | `CHECK (length(match_value) <= 128)` | A merchant uuid as text, or a normalized key. |
| `merchant_id` | `uuid` | yes | `NULL` | FK → `merchant(id)` | |
| `category_id` | `uuid` | no | — | FK → `category(id)` | The rule's output. |
| `account_id` | `uuid` | yes | `NULL` | FK → `account(id)` | Optional secondary output. |
| `payment_method` | `text` | yes | `NULL` | — | Optional secondary output. |
| `origin` | `text` | no | — | `CHECK (origin IN ('user_correction','seed','import'))` | |
| `hit_count` | `int` | no | `0` | — | |
| `correction_count` | `int` | no | `0` | — | User overrides of this rule's output. |
| `confidence` | `numeric(4,3)` | no | `0.5` | `CHECK (confidence BETWEEN 0 AND 1)` | Rule strength, not a model score. |
| `last_applied_at` | `timestamptz` | yes | `NULL` | — | |
| `learned_from_txn_id` | `uuid` | yes | `NULL` | FK → `transaction(id)` | Rules learn **only** from user-confirmed transactions (`DM-INV-075`). |
| `is_active` | `boolean` | no | `true` | — | Set false at `correction_count >= 3`. |
| `prov` | `provenance` | yes | `NULL` | — | |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.** `UNIQUE (user_id, match_kind, match_value)`;
`INDEX (user_id, updated_at, id)`; `INDEX (user_id, is_active, match_kind)`.
**Precedence**, highest first: `merchant_id` > `normalized_key`; ties break on
`(confidence DESC, hit_count DESC, created_at ASC)`. A rule hit never bypasses the amount, currency
or direction bars (`DM-INV-077`).
**RLS.** Shape A.

---

# Capture and extraction

## DM-022 — `capture`

**Purpose.** One row per evidence event. Created on-device, offline, before any network call. The
evidence columns are immutable once set; the pipeline columns are mutable — that is what a queue row
is.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | **UUIDv7 minted on-device pre-network.** Also the `Idempotency-Key` on upload. |
| `user_id` | `uuid` | no | — | `⟨own⟩` | |
| `kind` | `capture_kind` | no | — | *immutable* | `voice` / `receipt_image` / `manual` (text-only). |
| `state` | `capture_state` | no | `'captured'` | — | §4.1 of the domain model; owned by capture-spec.md §6 (FR-CAP-070). Ten states, one axis — upload progress is part of this machine, not a separate column. |
| `captured_at` | `timestamptz` | no | — | *immutable* | Device clock at capture. |
| `tz_offset_minutes` | `smallint` | no | — | `CHECK (BETWEEN -840 AND 840)`, *immutable* | Device UTC offset at capture, e.g. 360 for +06:00. |
| `monotonic_delta_ms` | `bigint` | yes | `NULL` | *immutable* | Monotonic-clock delta, so a skewed device clock is detectable. |
| `device_id` | `uuid` | yes | `NULL` | FK → `device(id)`, *immutable* | |
| `app_version` | `text` | yes | `NULL` | *immutable* | |
| `entry_point` | `text` | yes | `NULL` | `CHECK (entry_point IN ('in_app_capture','share_sheet','manual','fab','widget','qs_tile','siri','notification'))`, *immutable* | v1 P0 surfaces are the first three; the rest are P1 and the CHECK carries them so no migration is needed when they ship. |
| `locale` | `text` | yes | `NULL` | *immutable* | Locale at capture, for replay. |
| `detected_document_kind` | `text` | yes | `NULL` | `CHECK (... IN ('printed_receipt','wallet_screenshot','sms_screenshot','handwritten_slip','unknown'))`, *immutable once set* | Output of the on-device classifier; routes to the wallet template extractor. |
| `wallet_slug` | `text` | yes | `NULL` | — | Set when the classifier identifies an MFS app. |
| `wallet_template_version` | `text` | yes | `NULL` | — | Pinned so a wallet redesign is diagnosable. |
| `storage_bucket` | `text` | yes | `NULL` | *immutable once set* | Primary-asset mirror of `capture_media`; trigger-maintained from `seq = 0`. |
| `storage_path` | `text` | yes | `NULL` | *immutable once set* | `{user_id}/{YYYY}/{MM}/{capture_id}/0.{ext}`. |
| `media_bytes` | `int` | yes | `NULL` | *immutable once set* | |
| `media_sha256` | `text` | yes | `NULL` | *immutable once set* | Content hash of the **pre-downsample original**, used as dedupe layer 2. |
| `duration_ms` | `int` | yes | `NULL` | *immutable once set* | Audio only. |
| `upload_offset` | `bigint` | no | `0` | — | TUS resumable offset; carries upload progress across process death while `state = 'uploading'`. |
| `upload_attempts` | `int` | no | `0` | — | **Server-acknowledged** failures only; transport failures and offline time never accrue. 8 of them park the row at `state = 'stalled'` (capture-spec §6.4). |
| `local_transcript` | `text` | yes | `NULL` | mutable until `transcript` set | On-device Latin-digit preview. Not authoritative. |
| `transcript` | `text` | yes | `NULL` | *immutable once set* | The authoritative STT output. Evidence spans index into this string. |
| `transcript_provider` | `text` | yes | `NULL` | *immutable once set* | Replay stamp 6. |
| `transcript_model` | `text` | yes | `NULL` | *immutable once set* | Replay stamp 7. |
| `transcript_confidence` | `numeric(4,3)` | yes | `NULL` | `CHECK (BETWEEN 0 AND 1)`, *immutable once set* | Utterance-level. Below 0.6 → review with audio replay; never discarded. |
| `attempt_count` | `int` | no | `0` | — | Parse attempts. Capped at 1 escalation + 1 retry; `refused`/`unparseable` past the cap, or a 400/422 after retry, → `state='failed'` (permanent; capture-spec §6.4). |
| `defer_until` | `timestamptz` | yes | `NULL` | — | Quota or cost-cap parking. Accuracy delta is zero by construction — same models, later. |
| `blocked_reason` | `text` | yes | `NULL` | `CHECK (blocked_reason IN ('consent_withheld','quota_exhausted','cost_cap','wifi_only_pending'))` | Drives the in-app explanation. Never a silent drop. |
| `parsed_at` | `timestamptz` | yes | `NULL` | — | **Starts the media TTL clock.** Never capture time. |
| `parse_status` | `text` | yes | `NULL` | `CHECK (parse_status IN ('ok','partial','unparseable','refused'))` | Mirror of the winning `extraction_result`. |
| `last_error` | `text` | yes | `NULL` | — | e.g. `orphan_blob_missing`. |
| `discard_warned_at` | `timestamptz` | yes | `NULL` | — | The 14-day unparsed warning. |
| `⟨std⟩` | | | | | See DM-002. `deleted_at` exists only for the retention sweep and account deletion. |

**Indexes / constraints.**
```sql
CREATE INDEX ON app.capture (user_id, updated_at, id);                       -- delta pull
CREATE INDEX ON app.capture (state, defer_until) WHERE state IN ('queued','processing');
CREATE INDEX ON app.capture (user_id, captured_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX ON app.capture (user_id) WHERE state IN ('stalled','failed') AND deleted_at IS NULL;
CREATE INDEX ON app.capture (parsed_at) WHERE parsed_at IS NOT NULL;         -- retention sweep
CREATE TRIGGER t_capture_evidence_immutable BEFORE UPDATE ON app.capture
  FOR EACH ROW EXECUTE FUNCTION app.assert_capture_evidence_immutable();
```
**RLS.** Shape A.

## DM-023 — `capture_media`

**Purpose.** The assets belonging to a capture — 1 for a voice note, N for a multi-page receipt or a
wallet screenshot re-shared three times. Authoritative for storage paths and for the retention
clock. `capture`'s media columns are a trigger-maintained mirror of `seq = 0`.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | UUIDv7, minted on-device. |
| `user_id` | `uuid` | no | — | `⟨own⟩` | |
| `capture_id` | `uuid` | no | — | FK → `capture(id) ON DELETE CASCADE` | |
| `seq` | `smallint` | no | `0` | `UNIQUE (capture_id, seq)` | 0 is the primary asset. |
| `media_class` | `text` | no | — | `CHECK (media_class IN ('audio','image','derived_crop','text'))` | `derived_crop` is the cropped amount region kept for the review card after the original expires. |
| `mime_type` | `text` | no | — | `CHECK (mime_type IN ('audio/ogg','audio/opus','image/jpeg','image/png','text/plain'))` | Enforced server-side, not trusted from the client. |
| `storage_bucket` | `text` | yes | `NULL` | `CHECK (storage_bucket IN ('captures-audio','captures-images'))` | NULL after purge. |
| `storage_path` | `text` | yes | `NULL` | — | `{user_id}/{YYYY}/{MM}/{capture_id}/{seq}.{ext}`. NULL after purge. |
| `bytes` | `int` | yes | `NULL` | `CHECK (bytes > 0)` | Images: target ≤300 000, hard cap 500 000 (1568 px long edge, JPEG q80). Audio: Opus 24 kbps mono 16 kHz. |
| `sha256` | `text` | no | — | — | Of the bytes actually uploaded. |
| `original_sha256` | `text` | yes | `NULL` | — | Of the pre-downsample original held on device for Tier-B escalation. Dedupe layer 2. |
| `width_px` / `height_px` | `int` | yes | `NULL` | — | Images. |
| `duration_ms` | `int` | yes | `NULL` | — | Audio. |
| `retention_class` | `text` | no | — | `CHECK (retention_class IN ('audio','image','derived'))` | Selects the user's per-class TTL. `derived` never expires before the entry. |
| `expires_at` | `timestamptz` | yes | `NULL` | — | **Recomputed on every retention-sweep run**, not fixed at parse time: TTL clock starts at `capture.parsed_at`, is suspended while any descendant transaction is `needs_review`/`provisional`, and never lands sooner than 7 days after confirmation. |
| `purged_at` | `timestamptz` | yes | `NULL` | — | Set when the Storage object is gone. The row survives so the UI can render "original expired". |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.** PK `(id)`; `UNIQUE (capture_id, seq)`;
`INDEX (expires_at) WHERE purged_at IS NULL AND expires_at IS NOT NULL`;
`INDEX (user_id, updated_at, id)`.
**RLS.** Shape A. Storage object policy: `(storage.foldername(name))[1] = auth.uid()::text`.

## DM-024 — `extraction_result`

**Purpose.** One row per model attempt. Append-only, retained for the life of the entry. This is what
makes replay, regression attribution and the nightly accuracy gate possible.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK | Server-created. |
| `user_id` | `uuid` | no | — | `⟨own⟩` | Denormalized so the read policy needs no join. |
| `capture_id` | `uuid` | no | — | FK → `capture(id) ON DELETE CASCADE` | |
| `attempt_no` | `int` | no | — | `UNIQUE (capture_id, attempt_no)` | Never overwritten. Caps: 1 escalation + 1 retry per tier, then review. |
| `tier` | `text` | no | — | `CHECK (tier IN ('cheap','strong'))` | Tier A / Tier B. |
| `provider` | `text` | no | — | — | `anthropic`. |
| `model_id` | `text` | no | — | — | Replay stamp 2. From `app_config`, never hardcoded. |
| `prompt_version` | `text` | no | — | FK → `prompt_version(id)` | Replay stamp 1. |
| `parser_version` | `text` | no | — | — | Replay stamp 3. |
| `normalizer_version` | `text` | no | — | — | Replay stamp 4. The N1–N7 Bangla amount normalizer. |
| `market_config_version` | `text` | no | — | — | Replay stamp 5. |
| `schema_version` | `text` | no | — | — | e.g. `1.2.0`. Stored per row so a `2.0.0` breaking change leaves both schemas resolvable. |
| `parse_status` | `text` | no | — | `CHECK (parse_status IN ('ok','partial','unparseable','refused'))` | `refusal` from the model → `refused`, no retry, straight to review. |
| `overall_confidence` | `numeric(4,3)` | yes | `NULL` | `CHECK (BETWEEN 0 AND 1)` | Validated client-side by Ajv — structured outputs reject numeric `minimum`/`maximum`, so the bound is not in the JSON Schema. |
| `payload` | `jsonb` | no | — | — | The full validated extraction object, including per-field `confidence` and machine-anchorable `evidence` (`{kind:'text',char_start,char_end,quote}` into `capture.transcript`, or `{kind:'bbox',rect:[x0,y0,x1,y1]}` in normalized 0–1 image coordinates). |
| `normalizer_amount_minor` | `bigint` | yes | `NULL` | — | The deterministic second path's answer. |
| `normalizer_agrees` | `boolean` | yes | `NULL` | — | `abs(model - normalizer) <= 100` minor units (৳1). **No auto-commit unless this is true.** |
| `warnings` | `text[]` | no | `'{}'` | — | e.g. `normalizer_disagrees`, `line_items_partial`, `multiple_total_candidates`. |
| `injection_flags` | `text[]` | no | `'{}'` | — | Detector hits. Any flag blocks auto-commit and logs to the red-team corpus. |
| `escalated` | `boolean` | no | `false` | — | |
| `input_tokens` / `output_tokens` | `int` | yes | `NULL` | — | |
| `cost_micro_usd` | `int` | yes | `NULL` | — | Feeds `cost_ledger`. Hard block ≤$0.012/capture, target ≤$0.006. |
| `latency_ms` | `int` | yes | `NULL` | — | |
| `request_id` | `text` | yes | `NULL` | — | UUIDv7 minted by `capture-intake`, propagated to `audit_log` and the provider call metadata. |
| `created_at` | `timestamptz` | no | `now()` | — | |

**Indexes / constraints.** PK `(id)`; `UNIQUE (capture_id, attempt_no)`;
`INDEX (user_id, created_at DESC)`; `INDEX (model_id, prompt_version, created_at DESC)` for the
nightly gate.
**RLS.** Shape D — SELECT own, no client INSERT (the worker writes as `service_role`), no UPDATE, no
DELETE. **`⟨std⟩`:** exempt (append-only log). It is not synced as a domain row; the review card
pulls it through a read RPC.

---

# Ledger

## DM-025 — `transaction`

**Purpose.** The ledger row. Every number the user sees comes from here.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | UUIDv7. |
| `user_id` | `uuid` | no | — | `⟨own⟩` | |
| `capture_id` | `uuid` | yes | `NULL` | FK → `capture(id)`, *immutable* | NULL ⇒ manual entry, born `confirmed`. |
| `capture_seq` | `smallint` | no | `0` | *immutable* | Sibling ordinal within one capture. One utterance may list three spends (correction C-4). |
| `dedupe_key` | `text` | no | — | *immutable* | `encode(sha256(user_id::text \|\| COALESCE(capture_id::text \|\| ':' \|\| capture_seq::text, 'manual:' \|\| id::text)),'hex')`. Always non-null. Set by trigger. |
| `account_id` | `uuid` | yes | `NULL` | FK → `account(id)` | |
| `merchant_id` | `uuid` | yes | `NULL` | FK → `merchant(id)` | |
| `merchant_raw` | `text` | yes | `NULL` | `CHECK (length(merchant_raw) <= 96)` | What was heard or read, verbatim. |
| `merchant_normalized_key` | `text` | yes | `NULL` | `CHECK (merchant_normalized_key ~ '^[\p{L}\p{N} .\-]{0,64}$')` | Constrained shape because this string re-enters prompts through merchant memory — second-order injection is a live path (`DM-INV-108`). |
| `category_id` | `uuid` | yes | `NULL` | FK → `category(id)` | Unknown resolves to `other`, never to an invented value. |
| `direction` | `money_direction` | no | — | — | |
| `flow` | `txn_flow` | no | `'spend'` | — | Only `spend` and `refund` reach budgets. |
| `amount_minor` | `bigint` | no | — | `CHECK (amount_minor > 0)` | Unsigned. |
| `currency_code` | `char(3)` | no | — | FK → `currency(code)` | Immutable once `state='confirmed'`. |
| `fx_rate_to_home` | `numeric(18,8)` | yes | `NULL` | co-nullable, see below | |
| `fx_rate_source` | `text` | yes | `NULL` | co-nullable | |
| `fx_as_of` | `date` | yes | `NULL` | co-nullable | |
| `amount_home_minor` | `bigint` | yes | `NULL` | co-nullable | Server-derived. What budgets sum when currencies differ. |
| `occurred_at` | `timestamptz` | no | — | — | |
| `tz_offset_minutes` | `smallint` | no | — | `CHECK (BETWEEN -840 AND 840)`, *immutable* | Device offset at capture. A fact, not a preference. |
| `occurred_local_date` | `date` | no | — | trigger-derived | `(occurred_at + tz_offset_minutes * interval '1 minute')::date`. **Every period boundary in the product uses this column.** |
| `transfer_group_id` | `uuid` | yes | `NULL` | — | Pairs the debit and credit legs of one transfer. |
| `payment_method` | `text` | yes | `NULL` | `CHECK (payment_method ~ '^[a-z][a-z0-9_]{0,23}$')` | Shape only. BD value set: `cash`, `bkash`, `nagad`, `rocket`, `upay`, `card`, `bank_transfer`, `other`, validated against the market YAML at write time. See [taxonomy.md](./taxonomy.md) §4. |
| `wallet_slug` | `text` | yes | `NULL` | `CHECK (wallet_slug ~ '^[a-z][a-z0-9_]{0,23}$')` | Non-NULL exactly when `payment_method` is one of the market's wallet methods (BD: `bkash`, `nagad`, `rocket`, `upay`). Part of the re-share dedupe triple. |
| `wallet_txn_type` | `text` | yes | `NULL` | `CHECK (wallet_txn_type ~ '^[a-z][a-z0-9_]{0,23}$')` | BD value set: `payment`, `merchant_payment`, `send_money`, `cash_out`, `add_money`, `mobile_recharge`, `other`. Drives the economic semantics: payment/recharge → `spend`; send-money/cash-out/add-money → `transfer`, fee only ([taxonomy.md](./taxonomy.md) §4.2). |
| `counterparty_ref` | `text` | yes | `NULL` | `CHECK (length(counterparty_ref) <= 32)`, *immutable* | The MFS TrxID, stored upper-cased and trimmed by trigger. Immutable because it participates in a uniqueness constraint. |
| `counterparty_name` | `text` | yes | `NULL` | — | |
| `counterparty_msisdn_masked` | `text` | yes | `NULL` | `CHECK (counterparty_msisdn_masked ~ '^\*+[0-9]{3,4}$')` | **Masked at extraction; the unmasked value is never persisted** (`DM-INV-103`). |
| `balance_after_minor` | `bigint` | yes | `NULL` | — | Retained deliberately: it is the only signal that detects captures the user missed entirely. User-deletable. |
| `fee_minor` | `bigint` | no | `0` | `CHECK (fee_minor >= 0)` | **Evidence only. No aggregate reads it** (`DM-INV-018`). A non-zero fee materialises a child row. |
| `fee_parent_txn_id` | `uuid` | yes | `NULL` | FK → `transaction(id)` | Set on the child fee row. A fee child has `flow='spend'` and `category = bills.mfs_fee`. |
| `note` | `text` | yes | `NULL` | `CHECK (length(note) <= 500)` | Mid-sentence corrections append "(corrected from 400)" here. |
| `state` | `txn_state` | no | `'draft'` | — | §4.2 of the domain model. |
| `needs_review` | `boolean` | no | — | `GENERATED ALWAYS AS (state IN ('needs_review','provisional')) STORED` | Correction C-7: generated, so it cannot drift from `state`. |
| `auto_committed` | `boolean` | no | `false` | — | True iff the auto-commit predicate passed in full. The ≥70%-auto-commit release gate is measured from this column. |
| `confidence_overall` | `numeric(4,3)` | yes | `NULL` | `CHECK (BETWEEN 0 AND 1)` | Computed and isotonic-calibrated; never the raw model score. |
| `reviewed_at` | `timestamptz` | yes | `NULL` | — | |
| `reviewed_by` | `uuid` | yes | `NULL` | — | Always the owner in v1; the column exists for shared households later. |
| `prov_amount` | `provenance` | yes | `NULL` | DM-004 | |
| `prov_merchant` | `provenance` | yes | `NULL` | DM-004 | |
| `prov_category` | `provenance` | yes | `NULL` | DM-004 | `source='rule'` when correction memory fired. |
| `prov_date` | `provenance` | yes | `NULL` | DM-004 | |
| `prov_account` | `provenance` | yes | `NULL` | DM-004 | |
| `source_extraction_id` | `uuid` | yes | `NULL` | FK → `extraction_result(id)`, *immutable* | The join to all seven replay stamps. |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes and constraints — all of them.**

```sql
-- Uniqueness. Every one is partial on deleted_at IS NULL so a soft-deleted row never blocks a
-- legitimate re-capture.
CREATE UNIQUE INDEX ON app.transaction (dedupe_key) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX ON app.transaction (capture_id, capture_seq)
  WHERE deleted_at IS NULL AND capture_id IS NOT NULL;            -- correction C-4
CREATE UNIQUE INDEX ON app.transaction (user_id, wallet_slug, counterparty_ref)
  WHERE deleted_at IS NULL AND wallet_slug IS NOT NULL AND counterparty_ref IS NOT NULL;

-- Read paths
CREATE INDEX ON app.transaction (user_id, occurred_local_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX ON app.transaction (user_id, updated_at, id);                    -- delta pull cursor
CREATE INDEX ON app.transaction (user_id) WHERE needs_review AND deleted_at IS NULL;
CREATE INDEX ON app.transaction (transfer_group_id) WHERE transfer_group_id IS NOT NULL;
CREATE INDEX ON app.transaction (user_id, category_id, occurred_local_date)
  WHERE deleted_at IS NULL AND flow IN ('spend','refund');                    -- budget aggregate
CREATE INDEX ON app.transaction (fee_parent_txn_id) WHERE fee_parent_txn_id IS NOT NULL;
CREATE INDEX ON app.transaction (merchant_normalized_key) WHERE deleted_at IS NULL;

-- Checks
ALTER TABLE app.transaction
  ADD CHECK ((state = 'void') = (deleted_at IS NOT NULL)),                    -- DM-INV-062
  ADD CHECK (num_nonnulls(fx_rate_to_home, fx_rate_source, fx_as_of, amount_home_minor)
             IN (0,4)),                                                        -- correction C-6
  ADD CHECK (fee_parent_txn_id IS NULL OR flow = 'spend');                     -- DM-INV-019

-- Triggers
CREATE TRIGGER t_txn_account_ccy   BEFORE INSERT OR UPDATE ON app.transaction
  FOR EACH ROW EXECUTE FUNCTION app.assert_currency_matches_account();
CREATE TRIGGER t_txn_home_ccy      BEFORE INSERT OR UPDATE ON app.transaction
  FOR EACH ROW EXECUTE FUNCTION app.assert_fx_matches_home_currency();         -- correction C-6
CREATE TRIGGER t_txn_local_date    BEFORE INSERT OR UPDATE ON app.transaction
  FOR EACH ROW EXECUTE FUNCTION app.set_occurred_local_date();
CREATE TRIGGER t_txn_dedupe_key    BEFORE INSERT ON app.transaction
  FOR EACH ROW EXECUTE FUNCTION app.set_dedupe_key();
CREATE TRIGGER t_txn_immutable     BEFORE UPDATE ON app.transaction
  FOR EACH ROW EXECUTE FUNCTION app.assert_txn_immutable_columns();
CREATE TRIGGER t_txn_audit         AFTER INSERT OR UPDATE OR DELETE ON app.transaction
  FOR EACH ROW EXECUTE FUNCTION app.write_audit_log();
CREATE TRIGGER t_txn_budget        AFTER INSERT OR UPDATE OR DELETE ON app.transaction
  FOR EACH ROW EXECUTE FUNCTION app.recompute_budget_periods();
```

**The idempotent insert.** `DO NOTHING` returns **zero rows** on conflict and would break the retry
path; the no-op `DO UPDATE` returns the existing id, so a retried upload maps to the same
transaction:

```sql
INSERT INTO app.transaction (...) VALUES (...)
ON CONFLICT (dedupe_key) WHERE deleted_at IS NULL
DO UPDATE SET updated_at = app.transaction.updated_at   -- no-op touch, forces RETURNING
RETURNING id;
```

**RLS.** Shape A. The `sync_push` RPC is `SECURITY DEFINER` with `search_path = ''` and re-asserts
`user_id = auth.uid()` explicitly; RLS remains the backstop for direct table access.

**Deferred to v1.1:** `line_items jsonb`, `subtotal_minor`, `vat_minor`, `receipt_number`. Named here
so the shape is known; not migrated in v1.

## DM-026 — `transaction_split`

**Purpose.** Splits one transaction across categories. **Schema and aggregate ship in v1; there is no
v1 UI.** The budget aggregate must be split-aware from day one so that enabling the UI is not a
migration.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | |
| `user_id` | `uuid` | no | — | `⟨own⟩` | Denormalized; no policy joins. |
| `transaction_id` | `uuid` | no | — | FK → `transaction(id) ON DELETE CASCADE` | |
| `category_id` | `uuid` | no | — | FK → `category(id)` | |
| `amount_minor` | `bigint` | no | — | `CHECK (amount_minor > 0)` | In the transaction's currency. |
| `label` | `text` | yes | `NULL` | `CHECK (length(label) <= 120)` | |
| `sort_order` | `int` | no | `0` | — | |
| `prov` | `provenance` | yes | `NULL` | DM-004 | |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.** PK `(id)`; `INDEX (transaction_id) WHERE deleted_at IS NULL`;
`INDEX (user_id, updated_at, id)`;
deferred constraint trigger asserting `SUM(amount_minor) = transaction.amount_minor` or zero splits
(`DM-INV-016`). Home-currency allocation rounds per split with the last split by `(created_at, id)`
absorbing the residue (`DM-INV-017`).
**RLS.** Shape A.

---

# Budgets

## DM-027 — `budget`

**Purpose.** A spending envelope. v1 ships exactly one monthly budget per user with per-category
limits; multiple budgets and rollover are v1.1, and the columns exist so neither is a migration.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | |
| `user_id` | `uuid` | no | — | `⟨own⟩` | |
| `name` | `text` | no | — | `CHECK (length(name) BETWEEN 1 AND 64)` | |
| `category_id` | `uuid` | yes | `NULL` | FK → `category(id)` | NULL = whole-wallet envelope. Non-NULL scopes the budget to that category and its descendants. |
| `period` | `period_kind` | no | `'monthly'` | — | |
| `amount_minor` | `bigint` | no | — | `CHECK (amount_minor > 0)` | |
| `currency_code` | `char(3)` | no | — | FK → `currency(code)` | Must equal `app_user.home_currency`. |
| `rollover_enabled` | `boolean` | no | `false` | — | v1.1. |
| `alert_threshold_pct` | `smallint` | no | `80` | `CHECK (BETWEEN 1 AND 200)` | Evaluated against `spent_confirmed_minor`. |
| `starts_on` | `date` | no | — | — | Local date. |
| `ends_on` | `date` | yes | `NULL` | `CHECK (ends_on IS NULL OR ends_on >= starts_on)` | NULL = open-ended. |
| `is_active` | `boolean` | no | `true` | — | |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.** PK `(id)`; `INDEX (user_id, updated_at, id)`;
`CREATE UNIQUE INDEX ON app.budget (user_id) WHERE is_active AND deleted_at IS NULL;` — the v1
one-budget rule, dropped when multiple budgets ship.
**RLS.** Shape A.

## DM-028 — `budget_period`

**Purpose.** The materialised instance of a budget for one period, holding the two derived spend
numbers. **Server-derived; a client never writes it.**

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK | |
| `user_id` | `uuid` | no | — | `⟨own⟩` | |
| `budget_id` | `uuid` | no | — | FK → `budget(id) ON DELETE CASCADE` | |
| `period_start` | `date` | no | — | `UNIQUE (budget_id, period_start)` | Local date, resolved in `app_user.timezone` with `week_starts_on`. |
| `period_end` | `date` | no | — | `CHECK (period_end >= period_start)` | Inclusive. |
| `allocated_minor` | `bigint` | no | — | `CHECK (allocated_minor >= 0)` | Snapshot of `budget.amount_minor` for this period. |
| `rollover_in_minor` | `bigint` | no | `0` | `CHECK (rollover_in_minor >= 0)` | `GREATEST(0, prev.allocated + prev.rollover_in − prev.spent)` when enabled. Deficits never carry forward. |
| `spent_minor` | `bigint` | no | `0` | — | **Counts `provisional`, `needs_review` and `confirmed`.** The displayed number. Definition in [domain-model.md](./domain-model.md) §9.1. |
| `spent_confirmed_minor` | `bigint` | no | `0` | `CHECK (spent_confirmed_minor <= spent_minor)` | **Counts `confirmed` only.** The alert number (correction C-5). |
| `computed_at` | `timestamptz` | yes | `NULL` | — | Last full nightly re-derivation. The re-derived value is authoritative; any divergence from the incremental value is a defect, reported as the `budget_drift_minor` metric. |
| `alerted_at` | `timestamptz` | yes | `NULL` | — | Debounces the threshold push. |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.** PK `(id)`; `UNIQUE (budget_id, period_start)`;
`INDEX (user_id, period_start DESC)`; `INDEX (user_id, updated_at, id)`.
**RLS.** **Shape F** — client reads, never writes (`DM-INV-084`).

## DM-029 — `budget_category_limit`

**Purpose.** Per-category caps inside one budget. This is the v1 "one monthly budget + per-category
limits" surface.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | |
| `user_id` | `uuid` | no | — | `⟨own⟩` | |
| `budget_id` | `uuid` | no | — | FK → `budget(id) ON DELETE CASCADE` | |
| `category_id` | `uuid` | no | — | FK → `category(id)`, `UNIQUE (budget_id, category_id)` | |
| `limit_minor` | `bigint` | no | — | `CHECK (limit_minor > 0)` | |
| `currency_code` | `char(3)` | no | — | FK → `currency(code)` | Must equal the parent budget's currency. |
| `alert_threshold_pct` | `smallint` | yes | `NULL` | `CHECK (BETWEEN 1 AND 200)` | NULL inherits the budget's. |
| `include_descendants` | `boolean` | no | `true` | — | A limit on `food` covers `food.groceries` unless that child has its own limit. |
| `sort_order` | `int` | no | `0` | — | |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.** PK `(id)`; `UNIQUE (budget_id, category_id)`;
`INDEX (user_id, updated_at, id)`. The sum of limits exceeding `budget.amount_minor` is **surfaced,
not rejected** — over-allocating envelopes is a legitimate user choice (`DM-INV-095`).
**RLS.** Shape A.

---

# P2 — defined, migrated, unused in v1

These three tables ship in the v1 migration with no writer and no reader. They exist so that the
ledger's shape does not change when they are built, and so that a v1 export already carries their
(empty) files.

## DM-030 — `recurring_expense` (P2)

**Purpose.** A detected or user-declared recurring charge. Recurring detection is explicitly cut from
v1.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | |
| `user_id` | `uuid` | no | — | `⟨own⟩` | |
| `merchant_id` | `uuid` | yes | `NULL` | FK → `merchant(id)` | |
| `category_id` | `uuid` | yes | `NULL` | FK → `category(id)` | |
| `label` | `text` | no | — | `CHECK (length(label) BETWEEN 1 AND 64)` | |
| `expected_amount_minor` | `bigint` | no | — | `CHECK (> 0)` | |
| `currency_code` | `char(3)` | no | — | FK → `currency(code)` | |
| `rrule` | `text` | no | — | — | RFC 5545 recurrence rule. |
| `next_due_on` | `date` | yes | `NULL` | — | |
| `last_seen_transaction_id` | `uuid` | yes | `NULL` | FK → `transaction(id)` | |
| `detection_confidence` | `numeric(4,3)` | yes | `NULL` | `CHECK (BETWEEN 0 AND 1)` | |
| `prov` | `provenance` | yes | `NULL` | DM-004 | |
| `is_active` | `boolean` | no | `true` | — | |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.** PK `(id)`; `INDEX (user_id, next_due_on) WHERE is_active`;
`INDEX (user_id, updated_at, id)`. **RLS.** Shape A.

## DM-031 — `goal` (P2)

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | |
| `user_id` | `uuid` | no | — | `⟨own⟩` | |
| `name` | `text` | no | — | `CHECK (length(name) BETWEEN 1 AND 64)` | |
| `kind` | `text` | no | — | `CHECK (kind IN ('save','reduce_spend','payoff'))` | |
| `target_amount_minor` | `bigint` | no | — | `CHECK (> 0)` | |
| `currency_code` | `char(3)` | no | — | FK → `currency(code)` | |
| `current_amount_minor` | `bigint` | no | `0` | — | **Derived, never client-written.** `save` → net inflow to `linked_account_id` since `starts_on`; `reduce_spend` → baseline minus actual on `linked_category_id` for the current period; `payoff` → sum of `flow='transfer'` legs crediting the linked account. Same trigger + nightly re-derivation as `budget_period`. |
| `linked_account_id` | `uuid` | yes | `NULL` | FK → `account(id)` | |
| `linked_category_id` | `uuid` | yes | `NULL` | FK → `category(id)` | |
| `starts_on` | `date` | yes | `NULL` | — | |
| `target_date` | `date` | yes | `NULL` | — | |
| `status` | `text` | no | `'active'` | `CHECK (status IN ('active','paused','achieved','abandoned'))` | |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.** PK `(id)`; `INDEX (user_id, updated_at, id)`.
**RLS.** Shape A for the user-set columns; `current_amount_minor` is on the `sync_push` denylist
(`DM-INV-084`).

## DM-032 — `insight` (P2)

**Purpose.** A generated observation. No insights engine ships in v1, and the v1 weekly summary is
**fully templated with zero LLM involvement** — anything containing a number is templated from
computed aggregates, never generated.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | — | PK | |
| `user_id` | `uuid` | no | — | `⟨own⟩` | |
| `kind` | `text` | no | — | — | |
| `severity` | `text` | no | `'info'` | `CHECK (severity IN ('info','warn','alert'))` | |
| `title_i18n` | `jsonb` | no | — | — | |
| `body_i18n` | `jsonb` | no | — | — | |
| `evidence` | `jsonb` | no | — | — | **Stores the entry ids consumed.** Correcting an entry invalidates and recomputes downstream, and the affected insight is retracted with "Updated after your correction". |
| `action_kind` | `text` | yes | `NULL` | — | |
| `action_payload` | `jsonb` | yes | `NULL` | — | |
| `window_start` / `window_end` | `date` | yes | `NULL` | — | Local dates. |
| `model_id` | `text` | yes | `NULL` | — | NULL for templated summaries. |
| `prompt_version` | `text` | yes | `NULL` | FK → `prompt_version(id)` | NULL for templated summaries. |
| `confidence` | `numeric(4,3)` | yes | `NULL` | `CHECK (BETWEEN 0 AND 1)` | |
| `dismissed_at` / `acted_at` / `expires_at` / `retracted_at` | `timestamptz` | yes | `NULL` | — | |
| `⟨std⟩` | | | | | See DM-002. |

**Indexes / constraints.** PK `(id)`; `INDEX (user_id, created_at DESC) WHERE dismissed_at IS NULL`;
`INDEX (user_id, updated_at, id)`. **RLS.** Shape A for `dismissed_at`/`acted_at`; all other columns
are on the `sync_push` denylist.

---

# Operational tables

## DM-033 — `audit_log`

**Purpose.** One row per mutation of a domain row. The user-visible activity log is a projection of
this table. Append-only, partitioned monthly.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | PK part | **Not `bigserial`** — a global sequence leaks row counts across tenants. |
| `user_id` | `uuid` | no | — | — | Not a FK: the log must survive the row it describes and the account-deletion cascade order. |
| `actor` | `text` | no | — | `CHECK (actor IN ('user','worker','rule','job','support'))` | |
| `entity_table` | `text` | no | — | — | |
| `entity_id` | `uuid` | no | — | — | |
| `action` | `text` | no | — | `CHECK (action IN ('insert','update','delete','void','undo','confirm','reparse','merge'))` | |
| `field_diffs` | `jsonb` | no | — | — | `{field: {from, to, source}}`. |
| `reason` | `text` | yes | `NULL` | — | e.g. `capture_discarded`. |
| `request_id` | `text` | yes | `NULL` | — | Ties tap → upload → parse → ledger row. |
| `client_rev` | `int` | yes | `NULL` | — | The `rev` the client believed it was editing. |
| `created_at` | `timestamptz` | no | `now()` | PK part, partition key | |

**Indexes / constraints.**
```sql
CREATE TABLE app.audit_log (...) PARTITION BY RANGE (created_at);
-- monthly partitions, created 3 months ahead by the retention job, dropped after 24 months
CREATE INDEX ON app.audit_log (user_id, entity_table, entity_id, created_at DESC);
```
**RLS.** Shape D — SELECT own, no client writes at all. **`⟨std⟩`:** exempt (append-only log).

## DM-034 — `cost_ledger`

**Purpose.** Per-user, per-month AI spend and quota accounting. The free-tier policy is 30 AI
captures/month with a 20/day burst and **unlimited manual entry**. Quota is enforced on **parsing,
never on capture** — capture always persists locally regardless of quota, network or auth state.

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `user_id` | `uuid` | no | — | PK part, `⟨own⟩` | |
| `month` | `date` | no | — | PK part | First day of the month in `app_user.timezone`. |
| `captures` | `int` | no | `0` | `CHECK (>= 0)` | AI captures parsed. |
| `captures_today` | `int` | no | `0` | `CHECK (>= 0)` | Reset by the daily job; enforces the 20/day burst. |
| `captures_today_on` | `date` | yes | `NULL` | — | The date `captures_today` refers to. |
| `escalations` | `int` | no | `0` | `CHECK (>= 0)` | Tier-B calls. |
| `micro_usd` | `bigint` | no | `0` | `CHECK (>= 0)` | Millionths of a USD. |
| `updated_at` | `timestamptz` | no | `now()` | — | |

**Indexes / constraints.** PK `(user_id, month)`.
**RLS.** **Shape F** — client reads its own row (to render the quota banner), never writes it.
**`⟨std⟩`:** exempt.

## DM-035 — `sync_cursor`

**Purpose.** Per-device, per-table delta-pull position. The source calls this `sync_state`; renamed
because "state" is already three enums in this model (correction C-9).

| Column | Type | Null | Default | Constraint | Notes |
|---|---|---|---|---|---|
| `user_id` | `uuid` | no | — | PK part, `⟨own⟩` | |
| `device_id` | `uuid` | no | — | PK part | |
| `table_name` | `text` | no | — | PK part | |
| `last_pull_ts` | `timestamptz` | yes | `NULL` | — | Cursor half 1. |
| `last_pull_id` | `uuid` | yes | `NULL` | — | Cursor half 2. Ordering is `(updated_at, id)`. |
| `last_push_at` | `timestamptz` | yes | `NULL` | — | |
| `bootstrapped_at` | `timestamptz` | yes | `NULL` | — | Set when initial sync completes (500 rows/page, oldest first). |
| `full_resync_required` | `boolean` | no | `false` | — | Set when `last_pull_ts` is older than the 180-day tombstone horizon — delta pull cannot make that client correct. |
| `updated_at` | `timestamptz` | no | `now()` | — | |

**Indexes / constraints.** PK `(user_id, device_id, table_name)`.
**RLS.** Shape A. **`⟨std⟩`:** exempt.

---

## Index coverage summary

Every synced domain table carries `INDEX (user_id, updated_at, id)` to serve the delta-pull cursor
(`DM-INV-082`); the CI schema lint fails the build if a synced table is missing it.

| Constraint | Table | Purpose |
|---|---|---|
| `UNIQUE (dedupe_key) WHERE deleted_at IS NULL` | `transaction` | Retry safety. A re-uploaded capture maps to the same row. |
| `UNIQUE (capture_id, capture_seq) WHERE deleted_at IS NULL` | `transaction` | Multi-transaction captures without duplicates. |
| `UNIQUE (user_id, wallet_slug, counterparty_ref) WHERE deleted_at IS NULL` | `transaction` | Re-share safety. Sharing one wallet screenshot three times yields one transaction and three assets. |
| `UNIQUE NULLS NOT DISTINCT (user_id, slug)` | `category` | Without `NULLS NOT DISTINCT`, duplicate system rows are legal. |
| `UNIQUE NULLS NOT DISTINCT (user_id, normalized_key)` | `merchant` | Same. |
| `UNIQUE (capture_id, attempt_no)` | `extraction_result` | Attempts are appended, never overwritten. |
| `UNIQUE (capture_id, seq)` | `capture_media` | Asset ordinals. |
| `UNIQUE (budget_id, period_start)` | `budget_period` | One period instance. |
| `UNIQUE (budget_id, category_id)` | `budget_category_limit` | One limit per category. |
| `UNIQUE (user_id, match_kind, match_value)` | `merchant_category_rule` | One rule per matcher. |
| `UNIQUE (user_id) WHERE is_active AND deleted_at IS NULL` | `budget` | The v1 one-budget rule. |
| `UNIQUE (user_id) WHERE is_default AND deleted_at IS NULL` | `account` | One default account. |

## RLS shape summary

| Shape | Tables |
|---|---|
| A — user-owned | `app_user` (on `id`), `device`, `account`, `merchant_category_rule`, `capture`, `capture_media`, `transaction`, `transaction_split`, `budget`, `budget_category_limit`, `recurring_expense`, `goal`, `insight`, `sync_cursor` |
| **B — catalog with system rows** | **`category`, `merchant`, `merchant_alias`** — `USING (user_id IS NULL OR user_id = (SELECT auth.uid()))` |
| C — reference, read-all (allowlisted) | `currency`, `fx_rate` |
| D — append-only, own-read | `audit_log`, `consent_record`, `extraction_result` |
| E — deny-all to clients (allowlisted) | `prompt_version` |
| F — user-owned, server-derived | `budget_period`, `cost_ledger` |
| G — client-visible config subset (allowlisted) | `app_config` |

## References

- [domain-model.md](./domain-model.md) — entities, states, invariants, `spent_minor` definition
- [taxonomy.md](./taxonomy.md) — category slugs, payment methods, merchant gazetteer and thresholds
- [../04-architecture/sync-protocol.md](../04-architecture/sync-protocol.md) — `rev`/`field_rev` merge and the 409 contract
- [../06-quality/security-privacy.md](../06-quality/security-privacy.md) — data classes, retention, RLS lint and the pgTAP suite
