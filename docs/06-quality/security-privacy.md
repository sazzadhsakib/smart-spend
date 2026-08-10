---
status: draft
owner: founder
version: 0.2.0
updated: 2026-08-10
phase: 6-qa
---

# Security and privacy — controls and user rights

This document is the data inventory, the retention contract, and the control register. Three things
depend on it directly and will be generated from it rather than written by hand: the store
data-safety declarations, the privacy policy, and the permission strings.

Three principles that decide the arguable cases:

1. **A capture is never destroyed by us before the user has seen what it became.** Every retention
   clock starts at successful parse, not at capture.
2. **Copy about data is a commitment.** A permission string, a pre-permission card, a settings
   caption and a store label are legal statements. If the retention reality changes, the copy changes
   in the same pull request (§12).
3. **The highest-probability critical breach here is an RLS gap, not an attacker.** It is defended
   with generated tests, not with care (§6).

The attacker's-eye view is in [`threat-model.md`](./threat-model.md). Tests that enforce these
controls are in [`test-strategy.md`](./test-strategy.md) §6.

---

## 1. Data classes

| Class | Contents | Where it lives | Sensitivity note |
|---|---|---|---|
| **C0** | **Unparsed capture** — queued audio or image that has not yet been parsed | encrypted device queue + private bucket | The only class with **no expiry at all**. It has not yet become anything the user can see, so deleting it destroys information the user never got |
| **C1** | Identity/PII — phone number, email (optional), device id, push token, locale, timezone, `anonymous_id` | Postgres | phone number is the primary identifier in this market |
| **C2** | Financial — amount, merchant, category, timestamp, note, budgets, account names | Postgres | the ledger itself |
| **C3a** | **Audio** — voice notes | private bucket `captures-audio` | **Biometric-adjacent: a voice recording carries the speaker's voiceprint, and captures made in a shop, a rickshaw or a household routinely contain the speech of people who never consented.** This is the most sensitive class in the product and the reason its default TTL is the shortest |
| **C3b** | **Images** — receipts, MFS screenshots | private bucket `captures-images` | contains MSISDN, TrxID, balance, and sometimes a counterparty's name |
| **C4** | Derived — transcript, extraction JSON, confidence, `amount_source_span`, model + prompt version, cropped amount region | Postgres + `captures-derived` bucket (crop ≤64 KB) | lives for the life of the entry so a review card is never evidence-less |
| **C5** | Secrets — provider API keys, JWT signing keys, `redaction_pepper`, `dedupe_pepper` | Edge Function env / Supabase Vault | never on a device, never in a bundle, never in a log |

**Sensitivity is demoted, not deleted.** When audio expires, the C4 transcript and the cropped amount
region remain, so the review card still renders. Settings copy: *"You'll still see what we heard,
just not hear it back."*

---

## 2. Retention — the ruled policy

### 2.1 The table

| Class | Default TTL | Clock starts | User-settable | Never |
|---|---|---|---|---|
| **C0 unparsed capture** | **none — never auto-deleted** | n/a | — | never silently deleted. In-app notice at **14 days**; an offer to discard at **90 days** that requires explicit user confirmation; "parse now on Wi-Fi" always available |
| **C1 identity** | account life + 30-day grace | account-deletion request | — | — |
| **C2 financial** | account life | — | per-entry delete; full export | — |
| **C3a audio** | **7 days** | successful parse | **7 d (default) / 30 d / Off** | not deleted while the entry is `needs_review`; not deleted sooner than 7 days after confirmation |
| **C3b images** | **180 days** | successful parse | **30 d / 180 d (default) / Off** | as above |
| **C4 derived** | life of the entry | — | deleted with the entry | not expired independently of the entry |
| **C5 secrets** | rotate 90 days | — | — | never leaves the server environment |

### 2.2 Clock invariants

| # | Invariant | Rationale |
|---|---|---|
| **TTL-R1** | The clock starts at **successful parse** (`capture.state = 'parsed'`), never at capture | The queue is offline-first. A capture can sit unparsed for weeks in a village with no data. Starting the clock at capture deletes evidence the user has not yet seen |
| **TTL-R2** | The clock is **suspended** while the derived transaction is `needs_review` or `draft`/provisional. Implemented as accumulated `ttl_paused_seconds`, not by moving the start time, so the audit trail keeps the real parse timestamp | A review card without its evidence is unusable, and review is exactly when evidence matters most |
| **TTL-R3** | Effective delete time = `max(parsed_at + ttl − ttl_paused_seconds, confirmed_at + 7 days)` | The floor guarantees a week of "wait, that's wrong" after a user confirms |
| **TTL-R4** | **No job may delete media for a capture that has never reached `parsed`.** Asserted in the reaper query, not merely intended | C0 is never auto-deleted, full stop |
| **TTL-R5** | *Off* means media is deleted within **24 h of successful parse**. C4 derived data is unaffected | Off is a real setting, not a shorter TTL |
| **TTL-R6** | Shortening a retention setting applies to existing media on the next sweep. **Lengthening never resurrects deleted media**, and the settings screen says so | Users assume symmetry; it does not exist |
| **TTL-R7** | Auto-commit sets `state = 'confirmed'` at parse time, so TTL-R3's floor for an auto-committed entry is `parsed_at + 7 days` | Consistent with TTL-R2: the clock is only suspended for rows that actually sit in review |

### 2.3 Worked examples

| Scenario | Audio setting | Parsed | Reviewed | Deleted |
|---|---|---|---|---|
| Auto-committed immediately | 7 d | T | — (auto-confirmed at T) | **T + 7 d** |
| Sat in review for 40 days | 7 d | T | confirmed T+40 d | **T + 47 d** — not T+7 d |
| Captured offline, parsed 3 weeks later | 7 d | T+21 d | confirmed T+21 d | **T + 28 d** |
| Never parsed (no connectivity, cloud AI off) | 7 d | never | never | **never auto-deleted**; notice at capture+14 d, discard offer at capture+90 d |
| User sets *Off* | Off | T | auto at T | media gone by **T + 24 h**; transcript + amount crop retained for entry life |

### 2.4 The purge mechanism

Supabase Storage has **no lifecycle rules**. This job is the only thing that enforces any of the
above; if it stops, retention silently becomes "forever" and every statement in §14 becomes false.

| Property | Value |
|---|---|
| Job | `reaper_evidence`, `pg_cron`, hourly |
| Batch | 500 objects per run, idempotent, resumable |
| Order | delete the Storage object **first**, then the row. The reverse orphans objects with no pointer to find them again |
| Audit | writes `deletion_tombstones(object_path, class, reason, requested_at, deleted_at)` |
| Monitor | `objects_past_ttl` gauge. **> 0 on two consecutive runs → PAGE** |
| Entry deletion | deleting an entry purges its evidence within **24 h** |
| Tests | [`test-strategy.md`](./test-strategy.md) §6.4, `TC-NFR-PRIV-004` … `TC-NFR-PRIV-011` |

### 2.5 What deletion cannot undo

Published plainly rather than buried, because a promise of instant erasure is a promise we cannot
keep:

| Layer | Reality |
|---|---|
| Storage objects | deleted immediately and irreversibly. **Not covered by PITR** |
| Database rows | daily backups + PITR, **7-day retention** (Supabase Pro; restate if the plan changes) |
| Consequence | a deleted row can exist in a backup for up to 7 more days. Deleted media cannot be recovered at all, even by us, even if the user asks |
| Model provider | zero-retention endpoints only, so nothing to delete there (§6) |

Published numbers: **Storage ≤ 24 h · database rows ≤ 30 days · backup horizon 7 further days.**

---

## 3. What the user can turn off

| Setting | Default | Effect when off / changed | Capture still works? |
|---|---|---|---|
| **Cloud AI processing** | **Off until explicitly granted** | no upload, no parse. A capture becomes a manual-entry draft with media held local-only. It does **not** silently queue for a parse that will never happen | **yes** |
| Keep voice recordings | 7 days | 30 days, or Off (delete ≤24 h after parse) | yes |
| Keep receipt images | 180 days | 30 days, or Off | yes |
| Improve AI (contribute media to the eval corpus) | **Off** | per-capture opt-in, revocable, separate bucket, own 365-day TTL, excluded from the repo | yes |
| Product analytics | On — event names and counts only, never a C2 value | | yes |
| Upload on Wi-Fi only | Off | queue holds until Wi-Fi; capture unaffected | yes |
| App lock (biometric / PIN to view amounts) | **On** | | yes — capture is write-only and works locked on Android |
| Push notifications | not requested until day 7 | | yes |

The through-line: **nothing a user turns off can break capture.** Quota, consent, network and auth
state all gate *parsing*; none of them gate *capture*.

---

## 4. Third-party model providers

### 4.1 Requirements — a provider that fails any of these does not ship

| # | Requirement |
|---|---|
| 1 | **Zero-data-retention endpoint** — prompts and responses not stored by the provider |
| 2 | **Written no-training commitment** covering both prompts and outputs |
| 3 | DPA with SCCs |
| 4 | Named subprocessor list with advance change notice |
| 5 | Breach notification ≤ 72 h |
| 6 | Annual SOC 2 Type II or equivalent |
| 7 | **Processing region pinned** and stored as the config token `ai_region`. Realistically Singapore or India — **no provider offers Bangladesh data residency** (high confidence). The region is never hardcoded, so a localization mandate is a config change plus a migration, not a rewrite |

Status per vendor is tracked in [`../07-ops/dpa-status.md`](../07-ops/dpa-status.md). Enforcement:
`app_config.ai_providers[*].dpa_status` must equal `signed` for a provider to be enabled in
production; a startup assertion in the worker refuses to route to a provider that is not.

### 4.2 What must be disclosed, and where

Disclosure lives in the product, not only in a policy nobody opens.

| Fact | Pre-permission card | First review screen | Settings | Privacy policy | Store labels |
|---|---|---|---|---|---|
| Voice/images leave the device | ✅ | ✅ | ✅ | ✅ | ✅ |
| They go to a **named** third-party AI provider | ✅ | ✅ | ✅ | ✅ | ✅ |
| The processing region (`{{ai_region}}`) | ✅ | | ✅ | ✅ | |
| Provider retention = zero; SmartSpend retention = the user's chosen TTL | ✅ | ✅ | ✅ | ✅ | ✅ |
| Cross-border transfer, stated plainly | ✅ | | ✅ | ✅ | |
| Staff cannot read amounts without two-person, time-boxed, logged approval | | | ✅ | ✅ | |
| Subprocessor list and change notice | | | | ✅ | |

Cross-border transfer is stated in the pre-permission card, not buried in clause 11 of a policy. It
is the fact a Bangladeshi user is most likely to care about and least likely to expect.

---

## 5. Redaction before any vendor call

### 5.1 The pipeline, in order

Order matters. Bengali numeral normalisation must run **first**, or `০১৭…` walks straight past the
MSISDN detector.

| # | Step | Rule | Output |
|---|---|---|---|
| 1 | Bengali numerals | ০–৯ → 0–9 | — |
| 2 | MSISDN | `(?:\+?880\|0)1[3-9]\d{8}` | `[PHONE:••••1234]` — last 4 retained |
| 3 | MFS TrxID | `\b(?=[A-Z0-9]{10}\b)(?=.*\d)[A-Z0-9]{10}\b` | `[TRX:<hmac12>]` — first 12 hex of HMAC-SHA256(`redaction_pepper`, trxid) |
| 4 | Balance | label-anchored (`Balance`, `Available Balance`, `ব্যালেন্স`) plus the following number | **dropped entirely** — no masked placeholder; a balance has no parsing value |
| 5 | Card PAN | 13–19 digits passing **Luhn** | masked to last 4. A 16-digit number failing Luhn is left alone |
| 6 | Person names | honorific-anchored (`Md.`, `মোঃ`, `জনাব`, `Mr`) and label-anchored (`Sender`, `Receiver`, `প্রেরক`, `প্রাপক`), plus a gazetteer | `[NAME]` |
| 7 | Request identity | pseudonymous `request_id` only. **No user id, email, phone, session token, or device id** | — |
| 8 | Scope | one capture plus a config-supplied category enum. **Never transaction history** | — |

**Honest limitation:** step 6 is anchored detection, not general named-entity recognition. A name
inside free-text receipt prose will sometimes survive. That is precisely why the provider must be
zero-retention and no-training — the redaction is a reduction in exposure, not a guarantee of
anonymity, and describing it as anonymisation would be false.

### 5.2 Two peppers, two lifecycles

| Key | Purpose | Rotation |
|---|---|---|
| `redaction_pepper` | the vendor-facing masked TrxID | **rotate 90 days.** Nothing depends on the masked value being stable |
| `dedupe_pepper` | the value stored in `UNIQUE (user_id, wallet, trxid)` | **never rotated without a coordinated backfill.** Rotating it silently breaks re-share deduplication and lets the same wallet screenshot create a second transaction |

Conflating these into one key breaks either privacy hygiene or the ledger. `TC-NFR-PRIV-003`.

### 5.3 Enforcement

| Where | Mechanism |
|---|---|
| CI | ≥35 fixtures — the floor ([`golden-set.md`](./golden-set.md) §12). Fails on any unmasked match **and** on any over-masked negative control |
| CI | the same detectors run over `fixtures/cassettes/**`, so a recorded response cannot smuggle a real value into the repo |
| **Runtime** | a post-redaction assertion re-runs every detector on the **serialised outbound request** and throws before the network call if any pattern remains. Defence in depth, in production, not only in CI |
| Boundary | the assertion runs at the `ParserPort` boundary on the exact bytes handed to the provider client, never on an intermediate string |

Images are downscaled and **re-encoded server-side**, which is the authoritative metadata strip: all
EXIF, XMP and IPTC plus embedded thumbnails, not just GPS. The on-device strip is best-effort and is
not relied upon. Audio goes only to the STT provider; the LLM sees redacted text.

---

## 6. Row-Level Security

The highest-probability critical breach in this system. Not because attackers are clever, but because
one missing policy on one table added on a busy Tuesday exposes everything on it.

### 6.1 The rules

| # | Rule | SQL / mechanism |
|---|---|---|
| 1 | Every table `ENABLE` **and** `FORCE ROW LEVEL SECURITY` | `FORCE` also binds the table owner |
| 2 | Revoke defaults **and** future defaults | `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;` **plus** `ALTER DEFAULT PRIVILEGES FOR ROLE postgres, supabase_admin IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;` — without the second statement every new table re-inherits grants |
| 3 | One policy per command, `WITH CHECK` on every write | its absence lets a user reassign a row to another `user_id` |
| 4 | Migrations run as a dedicated `migrator` role with `BYPASSRLS` | `FORCE RLS` applies to the owner and would silently zero-row a backfill |
| 5 | Every view over an RLS table is `WITH (security_invoker = on)` | otherwise the view launders the data out |
| 6 | `service_role` exists only in Edge Function / worker env | never in a mobile bundle. `SECURITY DEFINER` functions set `search_path = ''` and schema-qualify |

**User-owned tables** (`account`, `capture`, `transaction`, `transaction_split`, `budget`,
`budget_period`, `merchant_category_rule`, `device_push_token`, `sync_state`, `cost_ledger`,
`extraction_result`):

```sql
FOR SELECT USING       (user_id = (SELECT auth.uid()))
FOR INSERT WITH CHECK  (user_id = (SELECT auth.uid()))
FOR UPDATE USING       (user_id = (SELECT auth.uid()))
            WITH CHECK (user_id = (SELECT auth.uid()))
FOR DELETE USING       (user_id = (SELECT auth.uid()))
```

### 6.2 The catalog trap — the failure that is not a leak

`category` and `merchant` carry **system rows with `user_id IS NULL`**. The obvious policy is wrong:

```sql
-- WRONG. Makes the entire system taxonomy invisible to every user.
FOR SELECT USING (user_id = (SELECT auth.uid()))

-- CORRECT.
FOR SELECT USING (user_id IS NULL OR user_id = (SELECT auth.uid()))
FOR INSERT WITH CHECK (user_id = (SELECT auth.uid()))
FOR UPDATE USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()))
FOR DELETE USING (user_id = (SELECT auth.uid()))
```

With the wrong version, `category_slug` returned by the parser resolves to nothing, every entry lands
`uncategorized`, budgets never populate, and **no cross-tenant test detects it** because nothing
leaked. It is a total product failure that looks like a model problem. It has its own explicit
assertions (`C1`–`C5` in [`test-strategy.md`](./test-strategy.md) §6.1).

Reference read-all tables (`currency`, `fx_rate`, `app_config`): `SELECT USING (true)`, writes
`service_role` only. `audit_log`: `SELECT USING (user_id = (SELECT auth.uid()))`, no client writes.

### 6.3 CI lint — blocks merge

| # | Check | Fails on |
|---|---|---|
| L1 | `select count(*) from pg_class where relrowsecurity = false` over `app` tables | any row |
| L2 | `relforcerowsecurity = true` | any false |
| L3 | ≥1 policy per table per command | any gap |
| L4 | every INSERT/UPDATE policy has a non-null `with_check` | any null |
| L5 | **every policy's `qual` and `with_check` text references `auth.uid()`** | a `USING (true)` blacklist is bypassed by `1=1`; requiring the positive presence of `auth.uid()` is not bypassable by rewriting the predicate |
| L6 | every view over an `app` table has `security_invoker = on` | any missing |
| L7 | `select count(*) from storage.buckets where public` | > 0 |
| L8 | bundle secret scan for `service_role`, `SUPABASE_SERVICE`, provider key prefixes | any hit |
| L9 | generated pgTAP cross-tenant suite: test count ≥ table count × 11 | any shortfall — this is what makes a **new table with no policy fail the build automatically** |
| L10 | anon-key smoke test against staging | any readable app table |

Any migration touching `pg_policies` requires a second reviewer (CODEOWNERS). So does any change to
`supabase/tests/rls-allowlist.yml`.

---

## 7. Storage

| Property | Value |
|---|---|
| Buckets | `captures-audio`, `captures-images`, `captures-derived`, `exports`, `corpus-golden`, `corpus-improve-ai` — **all private**. CI asserts zero public buckets |
| Path | `{user_id}/{YYYY}/{MM}/{capture_id}.{ext}` |
| Object policy | `(storage.foldername(name))[1] = auth.uid()::text` |
| **Signed read URL TTL** | **≤ 60 s**, minted by the `mint-signed-url` Edge Function **after an ownership check**. CI asserts the configured TTL ≤ 60 |
| **Signed upload URL TTL** | **15 min** (a 2G upload of a 500 KB image needs the headroom) |
| Worker access | the parse worker reads with `service_role` server-side; a device never holds one |
| Server-side caps | MIME allowlist (`audio/ogg;codecs=opus`, `image/jpeg`) and size caps (audio ≤ 2 MB, image ≤ 500 KB) enforced **server-side**, not by the client |
| Re-encode | every image is re-encoded server-side — metadata strip and polyglot defence |
| Media budget | images 1568 px long edge, JPEG q80, target ≤ 300 KB, hard cap 500 KB; audio Opus 24 kbps mono 16 kHz |

---

## 8. Identity, sessions, account takeover

| Control | Setting |
|---|---|
| First launch | **anonymous sign-in** — a real `auth.users` row exists from the first capture, so RLS holds and no row ever needs re-parenting |
| Conversion | phone OTP via a BD-local SMS aggregator |
| OTP expiry | ≤ 600 s |
| Leaked-password protection | on (for the optional email path) |
| Refresh tokens | rotation on, reuse detection on, TTL 90 days |
| Sessions | 30-day absolute, 7-day idle; remote sign-out-everywhere |
| Email/phone change | both endpoints confirm; new-device alert sent |
| **Step-up re-auth** | required for **export**, **account deletion**, and **email/phone change** |
| Export lockout | export blocked for **10 minutes** after an email or phone change — the classic takeover-then-exfiltrate window |
| TOTP | offered; adoption target applies only to users who have used export (≥40% within 90 days) |
| Offline JWT expiry | a 401 during drain **never discards the outbox**. The row stays `captured`, drain pauses, one non-blocking "sign in to sync" banner. Captures never require a valid session to be *created* |

### 8.1 Device loss

| Control | Detail |
|---|---|
| App lock | biometric/PIN, **default on**, required to view amounts |
| Local DB key | hardware-backed and device-bound: iOS `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`, Android Keystore/StrongBox. `WhenUnlocked` is **forbidden** — it makes locked capture impossible |
| Stated tradeoff | `AfterFirstUnlock` means the key is readable while locked but after one unlock since boot. A cold-boot-locked device is protected; a warm-locked stolen device is not. Accepted because capture must work locked on Android, and mitigated by the key being device-only and non-syncable (`ThisDeviceOnly` blocks iCloud Keychain propagation) |
| Notifications | previews never contain amounts |
| Shared devices | common in Bangladeshi households. App lock default-on, no amounts on any locked surface, quick re-arm |

### 8.2 Mobile OS backup leakage

| Platform | Control |
|---|---|
| Android | `allowBackup=false`, or `dataExtractionRules` excluding the queue directory and media |
| iOS | `isExcludedFromBackup` on the queue directory |
| Documented behaviour | a restored device has **no pending captures**. The app detects orphaned queue metadata and shows *"Pending captures couldn't be restored"* rather than failing opaquely |

---

## 9. Data export

| Property | Value |
|---|---|
| Endpoint | `GET /export`, **step-up auth required**, blocked for 10 min after an email/phone change |
| Format | ZIP: `transactions.csv`, `budgets.csv`, `categories.csv`, `consents.csv`, `entries.json`, plus `media/` for media still within its TTL |
| CSV | RFC 4180, **UTF-8 with BOM** (without it Excel renders Bangla correctly only by accident), ISO-8601 timestamps in Asia/Dhaka |
| **Formula injection** | any cell beginning `=`, `+`, `-`, `@`, tab or CR is prefixed with `'` |
| Money in CSV | exported as a decimal string derived from minor units plus a separate `amount_minor` integer column and a `currency` column. A spreadsheet float is not the record |
| Size | cap 200 MB; beyond that, split per calendar year |
| Delivery | 24 h signed URL, emailed and shown in-app |
| Logging | generation is logged as a consent-relevant event |
| Tests | `TC-FR-ACC-002-export-roundtrip`, `TC-FR-ACC-006-leading-equals-is-quoted` |

---

## 10. Account deletion

`ON DELETE CASCADE` does not touch Storage. **Deletion is a job, not a constraint** — and a job can
miss a table.

### 10.1 Flow and SLA

`POST /account/delete` (step-up auth) → tombstone → sweep deletes the Storage prefix `{user_id}/`
across **every** bucket → deletes rows → writes a deletion receipt.

| Layer | SLA |
|---|---|
| Storage objects | **≤ 24 h** |
| Database rows | **≤ 30 days** |
| Backup horizon | **7 further days** (PITR retention) |
| Model provider | nothing to delete — zero-retention endpoints |
| Deletion receipt | retained 5 years as the proof; contains counts only, **no C2 values** |

Published as three numbers, never as "immediately".

### 10.2 The proof — `TC-FR-ACC-004-deletion-zero-storage`

The test is **generated**, for the same reason the RLS suite is: the thing that breaks a deletion
sweep is a table or bucket somebody added later.

| # | Assertion |
|---|---|
| D1 | For **every** bucket read from `storage.buckets` (not a hardcoded list), `count(*) from storage.objects where (storage.foldername(name))[1] = :user_id` = **0** |
| D2 | For **every** table in `app` with a `user_id` column, read from `information_schema.columns`, that user's row count = **0**. A new user-scoped table not wired into the sweep fails here automatically |
| D3 | A signed URL minted before deletion returns 4xx after |
| D4 | A `deletion_receipt` row exists with per-table row counts and per-bucket object counts, field-by-field asserted to contain no C2 value |
| D5 | The `auth.users` row is gone |
| D6 | `deleted_at − requested_at` is recorded for the SLA metric |

Also run **monthly in production** against a synthetic account. A deletion sweep that only passes in
CI has not been tested against the schema that actually exists.

### 10.3 Adjacent

Inactive accounts: notice email at **23 months**, deletion at **24 months**. In-app deletion is
mandatory for both stores, and Google additionally requires an off-app (web) deletion path — both
ship in v1.

---

## 11. Consent

### 11.1 Tables

```sql
policy_versions (version, locale, text, sha256, effective_at)
consent_events  (id, subject_type,           -- 'anon' | 'user'
                 subject_id, purpose, policy_version, locale,
                 granted boolean, ts, merged_from uuid)
```

Purposes: **`cloud_ai`**, **`improve_ai`**, **`analytics`**, **`push`**.

### 11.2 Rules

| # | Rule |
|---|---|
| 1 | `cloud_ai` defaults **Off** until an explicit grant. A pre-ticked box or an implied grant is not explicit consent |
| 2 | Consent is recordable **before signup**. Pre-signup rows carry the device-scoped `anonymous_id` as `subject_id` with `subject_type = 'anon'` |
| 3 | On signup, **new** user-scoped rows are inserted referencing the anon rows via `merged_from`. Both are retained and the merge is logged — consent history is append-only and never rewritten |
| 4 | If `cloud_ai` is Off, captures do **not** queue for a parse that will never run. They land as manual-entry drafts with media local-only. A silently accumulating unparseable queue is worse than an honest manual row |
| 5 | Layered UI: an inline note on the pre-mic card with a "what's sent" expander → full disclosure on the first review screen → a settings toggle. **No modal, no scroll-to-accept** |
| 6 | Withdrawal takes effect immediately: `improve_ai` withdrawal removes the user's items from the corpus within 30 days and mints a new corpus version |
| 7 | Consent is requested **at the pre-permission card, immediately before first use** — never at launch |

---

## 12. Permission strings and privacy copy

**Permission and privacy copy is a legal commitment. It must match the actual retention reality.**
A string that says "kept 30 days" while the reaper deletes at 7 — or worse, keeps forever — is a
false statement to a user, a regulator, and a store reviewer, in that order of seriousness.

### 12.1 The discipline

| # | Rule |
|---|---|
| 1 | Every user-facing string describing data handling — permission strings, pre-permission cards, settings captions, store data-safety answers, privacy policy — is a **commitment**, versioned and reviewed like an API contract |
| 2 | **Numbers in copy are templated, never typed.** `"{{audio_retention_days}} days"`, not `"7 days"` |
| 3 | Each such key in `config/locales/*.json` carries a `retention_ref` pointing at the authoritative value in `config/markets/*.yaml` (e.g. `retention.audio_days_default`) |
| 4 | **CI check:** render every `privacy.*` and `permission.*` string against the market config and fail the build if any number in the rendered string does not equal its `retention_ref` value. This is the mechanism, not a review habit |
| 5 | Store data-safety answers are **generated** from a machine-readable `privacy/data-inventory.yaml` derived from §1 and §2 — never hand-written. A label/reality mismatch is the most common store rejection |
| 6 | A PR that changes a retention default and does not change the corresponding copy fails CI. A PR that changes the copy and not the config fails the same check from the other side |
| 7 | Permission strings ≤ 140 characters; the processing region stays **out** of the store string and lives in the pre-permission card as `{{ai_region}}` |

### 12.2 The discipline catching a real mismatch, today

An earlier draft of the pre-mic card said *"how long it is kept — 30 days"*. The ruled audio default
is **7 days**. Under rule 4 that card fails CI until it reads 7. This is exactly the class of drift
the check exists to catch, and it was already present in the source material before a line of code
was written.

### 12.3 The strings

| Key | Text |
|---|---|
| `permission.mic.en` | "Records a voice note only when you tap the mic. With cloud AI on, it's uploaded to SmartSpend and our AI provider to read the amount." |
| `permission.mic.bn-BD` | "মাইক চাপলেই কেবল ভয়েস নোট রেকর্ড হয়। ক্লাউড এআই চালু থাকলে অ্যামাউন্ট বুঝতে সেটি সার্ভার ও এআই প্রোভাইডারে পাঠানো হয়।" |
| `permission.camera.en` | "Uses the camera only when you tap the receipt button. With cloud AI on, the photo is uploaded to read the amount and merchant." |
| `permission.camera.bn-BD` | "রসিদ বোতাম চাপলেই কেবল ক্যামেরা চালু হয়। ক্লাউড এআই চালু থাকলে অ্যামাউন্ট ও দোকানের নাম পড়তে ছবিটি আপলোড হয়।" |

**Pre-permission card, four lines** (mic; the camera card is the same shape):

1. What is recorded — only while recording, auto-stop after 2.5 s of silence, `{{audio_max_seconds}}` s cap (120 s in-app; the 60 s cap applies only to the P1 widget).
2. Where it goes — this device first, then our server, then our AI provider in `{{ai_region}}`.
3. How long we keep it — `{{audio_retention_days}}` days. Change this any time.
4. A link to turn cloud AI off entirely.

**Permissions requested in v1: microphone and camera only.** No Photo Library permission — captured
photos go to app-private storage and are **never** written to the system library, and the share-sheet
target receives an image the user already chose. If that ever changes, `NSPhotoLibraryAddUsageDescription`
and its Android equivalent must be added in the same PR as the code change.

### 12.4 Copy about AI mistakes

Never blames the user: *"I read ৳1,250 — check?"* not *"You entered the wrong amount."* Evidence is
always adjacent to the questioned field. Confidence is expressed as language, never as a percentage.
One-tap undo, retained 30 days in an activity log. Full strings in
[`../05-ux/copy-deck.md`](../05-ux/copy-deck.md).

---

## 13. Staff access to production

| Control | Detail |
|---|---|
| Backups are production | org MFA, exactly 2 admins, quarterly access review |
| **No prod restore into staging** | staging uses synthetic seed data only |
| `pg_dump` | only through a logged Edge Function |
| **No human reads prod tables directly** | support uses `support_lookup(user_id)` — `SECURITY DEFINER`, returns non-financial fields only |
| Break-glass for financial data | second-person approval, a 60-minute time-boxed role, every call appended to `admin_access_log` (insert-only, deny-all RLS, exported daily) |
| The user-facing statement | *"Our staff cannot see your amounts without a logged, time-limited, two-person approval."* This is only true while the controls above hold, which is why it appears in this document and not only in marketing |

---

## 14. Analytics, logs, telemetry

| Rule |
|---|
| **No C2 values, transcripts, or media to any third party.** Event names and counts only |
| Crash reporter: PII scrubbing on, screenshot capture off |
| Server logs carry `request_id`, never prompt bodies, transcripts, or amounts. 30-day retention |
| Telemetry is offline-buffered and PII-free; a telemetry failure never affects capture |
| **No advertising SDKs, ever** |
| `request_id` (UUIDv7, minted by `capture-intake`) propagates `X-Request-Id` → pgmq payload → worker → `audit_log.request_id` → provider call metadata, so an incident is reconstructible without logging content |

---

## 15. Regulatory posture

Written with confidence levels attached. Where I do not know, it says so rather than asserting.

### 15.1 Bangladesh

| Item | Position | Confidence |
|---|---|---|
| Payment licensing | We hold no funds and move no money, so no Bangladesh Bank PSP/PSO/MFS licence applies | **High on the principle. Not verified with counsel.** Verification is a pre-launch task |
| BB ICT Security Guideline | Binds regulated financial institutions, not us. Adopted voluntarily as a baseline | High |
| **Comprehensive data-protection statute** | **UNCERTAIN — and the source material in this project disagrees with itself.** One source treats a PDPA as enacted in 2026 with enforcement around May 2027; another states it is not confidently in force as of 2026, with drafts circulating since 2022 and contested data-localization clauses. **I cannot resolve this and will not assert either version.** | **Low. Treat as unresolved** |
| Consequence of that uncertainty | Design for the pessimistic case: storage region is a **config token**, never hardcoded; a full exportable-copy migration path is built in M2; `ai_region` is user-visible. If localization becomes mandatory, it is a migration, not a rewrite | — |
| Action | Commission Bangladeshi counsel by **2026-11-01** (`Q3`) to answer: statute status and commencement, localization obligations, breach-notification duties, and whether a spend tracker touching MFS screenshots attracts any BB attention | — |
| Trademarks | **Never** use bKash / Nagad / Rocket names or logos as branding. Nominative reference only ("reads the screenshot from your wallet app"). Trademark exposure plus reliable store rejection | High |
| Parsing a user's own screenshot | User-supplied data, not an integration. No agreement with the wallet operator is implied or claimed | High |

### 15.2 GDPR / CCPA readiness

Built now for expansion, not because a Bangladesh-only beta is in scope. Building it later means
retrofitting a deletion path into a live ledger.

| Item | Position | Confidence |
|---|---|---|
| Lawful bases | contract for the ledger; **explicit consent** for cloud AI on voice/images and for `improve_ai`; legitimate interest for security logging | High |
| Rights supported from day 1 | access/export, erasure, rectification (**the correction loop is rectification**), portability (CSV + JSON), objection/withdrawal (the toggles in §3), restriction | High |
| Response time | ≤ 30 days; target ≤ 72 h automated | High |
| ROPA and DPIA | Both required before any EU exposure — systematic financial processing plus voice recordings that are biometric-adjacent and capture bystanders is squarely DPIA territory. **My reading, not legal advice.** Not required for a BD-only beta, but the data inventory in §1–§2 is the raw material for both | **Medium** |
| Voice as biometric data | A voice recording is not automatically Article 9 biometric data unless used for identification, which we never do. **But it is close enough that treating it as ordinary media would be wrong**, hence the shortest TTL in the product and the bystander note in §1 | **Medium** |
| Cross-border transfer | SCCs with the model provider; a transfer impact assessment if EU users appear | Medium |
| CCPA | Nothing sold, nothing shared. Stated explicitly, because "we do not sell your data" is a specific legal claim and it is true here | High |
| Age | 18+, asserted at signup. No children's data, no ad SDKs | High |

### 15.3 Apple and Google

| Item | Position | Confidence |
|---|---|---|
| Apple 5.1.1 purpose strings | Specific, ≤140 chars, accurate about upload (§12.3) | High |
| Apple 5.1.2 | No repurposing of collected data. `improve_ai` is a separate, off-by-default purpose with its own consent | High |
| Apple in-app account deletion | Mandatory. Ships in v1 | High |
| Apple privacy nutrition labels | Generated from `privacy/data-inventory.yaml`. **Label/reality mismatch is the most common rejection cause** | High |
| `PrivacyInfo.xcprivacy` | Required-reason API declarations (File Timestamp, UserDefaults, Disk Space, System Boot Time) plus `NSMicrophoneUsageDescription` and `NSCameraUsageDescription` | High |
| Apple IAP (3.1.1) | **Not applicable in v1** — v1 is free with no purchases of any kind. It becomes the central question at v1.1 (`Q7`) | High |
| Apple finance-app requirements | Apple requires the seller to be the entity providing the service; we are. Whether Apple applies any additional financial-services attestation to a non-custodial spend tracker, **I am not certain** — verify at first submission | **Low–Medium** |
| Google Data Safety form | Declares microphone, camera, financial info, background activity, third-party (non-BD) processing, encryption in transit. Generated from the same inventory | High |
| Google **Financial Features declaration** | Play requires a declaration for finance-category apps. The lending/banking sub-declarations should not apply to a non-custodial tracker, **but I am not certain of the current scope** — verify at submission and budget a clarification cycle | **Low–Medium** |
| Android 14 `foregroundServiceType` | `microphone` for recording, `dataSync` for upload, each with its matching manifest permission and user-visible justification | High |
| `READ_SMS` / `RECEIVE_SMS` | **Not requested in v1 and not on the v1.1 roadmap.** If SMS parsing is ever considered, it needs the Permissions Declaration Form and is frequently rejected — tracked as a roadmap risk now, not discovered later | High |
| Off-app deletion path | Google requires a web deletion URL in addition to in-app deletion. Both ship in v1 | High |
| Store-review risk in v1 | The v1 P0 capture surfaces — in-app capture screen, share-sheet target, manual entry — draw no unusual review. The **P1** widget / QS tile / Siri / Assistant work does; budget one rejection cycle when it ships, not now | Medium |

---

## 16. Where I am uncertain

Listed so nobody mistakes a plausible sentence for a verified fact.

| # | Uncertainty | Who resolves it | By when |
|---|---|---|---|
| 1 | **Status and commencement of a Bangladeshi data-protection statute, and whether data localization is or will be mandatory.** The sources here contradict each other and I did not resolve it | BD counsel (`Q3`) | 2026-11-01 |
| 2 | Whether Bangladesh Bank guidance reaches a non-custodial finance app at all | BD counsel | 2026-11-01 |
| 3 | Exact scope of Google Play's Financial Features declaration for a non-lending spend tracker | first submission | pre-beta |
| 4 | Whether Apple applies any financial-services attestation to a spend tracker | first submission | pre-beta |
| 5 | Whether a DPIA is required before any EU user exists (my reading: no, but the inventory is ready either way) | privacy counsel, only if EU expansion is approved | pre-expansion |
| 6 | Whether wallet apps set `FLAG_SECURE`, which decides whether 20–25% of the expected capture mix exists at all | EXP-02 — one hour on a real device | **2026-08-17** |
| 7 | STT vendor billing granularity, which is ~45% of variable COGS and therefore of the privacy-relevant retention of audio at the vendor | founder procurement (`Q2`) | pre-M2 |

---

## 17. NFR anchors

Canonical definitions live in
[`../02-requirements/non-functional.md`](../02-requirements/non-functional.md); these are the same
IDs restated with their control detail. Every one carries a number, a measurement method, and the
tool that measures it.

| NFR | Number | Measurement method | Tool |
|---|---|---|---|
| `NFR-SEC-001` | RLS completeness: 0 tables without `ENABLE` + `FORCE ROW LEVEL SECURITY`, 0 table/command pairs without a policy, 0 policies not referencing `auth.uid()`, 0 views without `security_invoker` | RLS/schema lint (§6.3 L1–L6) | CI SQL lint, merge-blocking |
| `NFR-SEC-002` | 0 cross-tenant reads or writes across every table | generated pgTAP suite, ≥11 assertions per table | pgTAP in PR CI |
| `NFR-SEC-003` | 0 `service_role` or provider keys in a shipped bundle | static scan of the release artifact | secret scanner in release CI |
| `NFR-SEC-004` | 0 public buckets; signed read URL TTL ≤ 60 s; upload ≤ 15 min | `select count(*) from storage.buckets where public` + config assertion + expiry integration test | CI SQL assertion + integration suite |
| `NFR-SEC-005` | 0 plaintext probe hits in the app data directory pulled off a rooted/jailbroken device; key accessibility class per §8.1 (`AfterFirstUnlockThisDeviceOnly` / device-bound Keystore) | seeded probe tokens + raw-byte scan + keychain attribute assertion | device test suite |
| `NFR-SEC-006` | 0 auto-commits and 0 schema escapes on the `AC-v1` injection corpus (≥40 cases, currently 47) | corpus replay | PR CI (`FixtureParser`) + nightly (live) |
| `NFR-PRIV-001` | 0 unmasked MSISDN / TrxID / PAN / balance in any outbound payload; 0 over-masked negative controls | detectors re-run on the serialised request at the `ParserPort` boundary; byte-identity check on negative controls | ≥35 CI fixtures (the floor) + a runtime assertion |
| `NFR-PRIV-003` | 0 amounts, transcripts, merchants, or media in logs, analytics events, or crash payloads | sampled log and payload scan against the C2/C3/C4 detectors | telemetry schema validation in CI + nightly log audit |
| `NFR-PRIV-004` | audio deleted at `max(parsed_at + TTL − paused, confirmed_at + 7 d)`, ±1 h; 0 unparsed captures auto-deleted, at any age; `objects_past_ttl` = 0 | clock-controlled integration tests + reaper query assertion + a 200-day simulation + hourly gauge from the reaper | integration suite + alerting (PAGE on 2 consecutive non-zero runs) |
| `NFR-PRIV-005` | 0 Storage objects and 0 user rows after account deletion | generated assertions over every bucket and every `user_id` table | integration suite + monthly production canary |
| NFR id: `<TBD-Q-008>` — needs a new NFR (export lockout) | export blocked for ≥600 s after an email or phone change | integration test | integration suite |
| NFR id: `<TBD>` — needs a new NFR (privacy copy vs config) | 0 mismatches between privacy copy and market config | render-and-compare over every `privacy.*` / `permission.*` key | CI copy check |
