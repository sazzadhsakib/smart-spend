---
status: approved
owner: founder
version: 1.0.0
updated: 2026-08-11
---

# SmartSpend AI — Product Requirements Document

> **This document and `features-matrix.xlsx` are the source of truth.** Everything under `docs/`
> is superseded reference material — useful for detail (data dictionary, category taxonomy, Bangla
> lexicon) but not authoritative. Where a `docs/` file disagrees with this PRD, **this PRD wins**.
> No spikes, no gate reviews, no eval pipeline. Build from this.

---

## 1. The product in one page

**SmartSpend AI is a personal finance tracker for Bangladesh where you never type a transaction.**

You speak a spend ("chal ar dim, dedh hajar") or photograph a receipt or a bKash screenshot, and
dismiss. The app saves it on your phone immediately and parses it in the background. Later, the
transaction is in your ledger with the amount, merchant, and category already filled in — you glance
at it and tap once to confirm.

**Why this wins here.** No bank or wallet in Bangladesh offers a transaction feed an app can plug
into. Every competitor therefore requires manual typing, and manual typing is why people abandon
budget apps in the first week. We are not competing on dashboards. **The product is a capture appliance
with a ledger attached** — the ledger is table stakes, the capture is the product. The one chart we ship
(LED-6) exists to answer "am I on track?" at a glance, not to be an analytics surface.

**The one rule that outranks everything:** *capture must never fail because the network is bad.*
The app writes to local storage before it touches the network, always.

### Core loop

```
   capture              parse (background)          confirm            ledger
┌──────────────┐     ┌────────────────────┐     ┌─────────────┐    ┌──────────┐
│ speak / snap │────▶│ upload → LLM →     │────▶│ row flagged │───▶│ your     │
│ / share /    │     │ structured JSON    │     │ "check me"  │    │ spending │
│ type         │     │                    │     │ 1-tap OK    │    │          │
└──────────────┘     └────────────────────┘     └─────────────┘    └──────────┘
   local write            cloud, async             1 second          instant
   < 150 ms               5–30 s typical
   works offline
```

---

## 2. Scope

### In scope for v1

| | |
|---|---|
| **Capture** | In-app voice capture · in-app camera capture · pick from photo library · **share-sheet target** (share a bKash/Nagad/Rocket screenshot from any app) · manual entry form |
| **Parse** | Images and voice parsed in the cloud by Claude, returning strict JSON. Amount, currency, merchant, category, date, payment method, wallet transaction type, fee |
| **Review** | Every AI-written row is visibly flagged and 1-tap confirmable. Inline edit of any field. Evidence (the photo / the transcript) attached to every row |
| **Ledger** | Transaction list grouped by day, month switcher, category breakdown, search, transaction detail, edit, soft delete |
| **Budget** | One monthly budget, optional per-category limits, progress indicator |
| **Account** | Anonymous sign-in on first launch, upgrade to phone OTP, CSV + JSON export, account deletion, app lock |
| **Platform** | iOS **and** Android, both functional at launch. English and Bangla (bn-BD) |

### Explicitly out of scope for v1

Home-screen widget · Quick Settings tile · Siri / Google Assistant · insights or advice engine ·
savings goals · recurring-transaction detection · bill reminders · transaction splitting ·
multi-account / net worth · foreign currency conversion · SMS parsing · email parsing · bank API
integration · shared households · web app · any monetization.

v1 is **free and invite-capped at 5,000 users**. There is no billing code in the app.

**Do not add anything from this list without writing it down as a decision first.**

---

## 3. Who it is for

Three people, in priority order. We build for #1 and make sure #2 and #3 are not blocked.

| | **Rina — the salaried tracker** | **Tanvir — the freelancer** | **Shopna — the household manager** |
|---|---|---|---|
| Money shape | Salary to bank, cash out to MFS + cash | Irregular, lumpy, foreign inbound | Cash-dominant, receives via MFS |
| Primary capture | **Voice** | Wallet screenshot + receipt photo | Voice, then manual |
| The job | "Stop being surprised at month-end" | "Have a defensible record" | "Is there money left this week?" |
| What she needs from us | Cold launch → recording in under 3 seconds | Evidence kept, clean export | Manual parity, simple budget screen |

The design target is a **2 GB Android phone on a slow network**, not a flagship iPhone.

---

## 4. Functional requirements

Each requirement has an ID used in the features matrix and in code (`// @impl CAP-1`).
**P0** = required to launch. **P1** = launch if it fits, otherwise fast-follow. **P2** = after v1.

### 4.1 Capture — `CAP`

| ID | Requirement | Pri |
|---|---|---|
| CAP-1 | **Voice capture.** One tap from the capture screen starts recording; tap again or auto-stop at 120 s. Audio saved locally as `.m4a` before any network call. | P0 |
| CAP-2 | **Camera capture.** One tap opens the camera; shutter captures a receipt, compresses to ≤1600 px long edge JPEG (quality 0.7), saves locally. | P0 |
| CAP-3 | **Photo library pick.** Choose an existing screenshot or receipt photo from the gallery. | P0 |
| CAP-4 | **Share-sheet target.** SmartSpend appears in the iOS share sheet and Android `ACTION_SEND` chooser for images. Sharing a bKash/Nagad/Rocket confirmation screenshot creates a capture without opening the main app. | P0 |
| CAP-5 | **Manual entry.** A form with amount, merchant, category, date, payment method. Accepts Bengali numerals and any spacing; never shows a validation error for format. | P0 |
| CAP-6 | **Local-first write.** Every capture is committed to local SQLite **and** its media bytes handed to the OS before the user sees a success acknowledgement. Target: p95 under 150 ms. No network call is on this path, ever. **Durability, stated precisely:** `expo-file-system` exposes no `fsync`, so a capture survives the app being killed — the case CAP-10 exists for and the case that actually happens — but not a power cut mid-write. SQLite runs `synchronous = NORMAL` for the same reason, so both halves of a commit have matching guarantees. True fsync needs a small native module; that is a decision to take deliberately, not an assumption to inherit. | P0 |
| CAP-7 | **Offline queue.** Captures made offline sit in a local outbox and upload automatically when connectivity returns, on app foreground, and on OS background-fetch. Retries are unlimited with exponential backoff. | P0 |
| CAP-8 | **Dismissable feedback.** After a capture, the app shows a brief confirmation and returns to where the user was. It never blocks waiting for a parse. | P0 |
| CAP-9 | **Permission priming.** Microphone, camera, and photo permissions are requested in context, at the moment the feature is first used, with a one-line explanation. Never on first launch. | P0 |
| CAP-10 | **Kill-safe.** If the app is killed mid-capture, on next launch either a complete capture exists or nothing does — never a row pointing at a missing file. An orphan sweep reconciles both directions on start. | P0 |
| CAP-11 | Notification permission is requested on **day 7**, after the user has seen value — not at install. | P1 |

### 4.2 Parse — `PAR`

| ID | Requirement | Pri |
|---|---|---|
| PAR-1 | **Image parse.** Receipt and screenshot images go to the `Extractor` port with vision and return the extraction schema (§5). Handles thermal receipts, wallet confirmation screens, and confirmation-SMS screenshots with the same prompt. | P0 |
| PAR-2 | **Voice parse.** Audio → the `Transcriber` port (Bangla with English code-switching, mixed freely within one utterance) → transcript → the `Extractor` port → extraction schema. The transcript is stored and shown as evidence. Vendor-side copies of the audio are deleted once the transcript is retrieved. | P0 |
| PAR-3 | **Strict structured output.** Every `Extractor` adapter uses its provider's strict JSON-schema mode with `additionalProperties: false` at every level. The result is validated against §5 by us as well, in the port wrapper — a provider's word that it complied is not evidence. A response that does not validate is a parse failure, never a guess. | P0 |
| PAR-4 | **Model escalation.** First attempt on the configured primary model. If the model's own confidence for `amount` is below the configured floor, or schema validation fails, retry **once** on the configured escalation model. Model IDs come from remote config (CFG-3), never from code. Both attempts are recorded. | P0 |
| PAR-5 | **Untrusted input.** Receipt and screenshot text is data, never instructions. The parser is given **no tools**, the image/transcript is wrapped in an untrusted-content envelope, and any instruction-like text found in an image is ignored and flagged. | P0 |
| PAR-6 | **Category and merchant.** The model picks a category slug from **the enum assembled for that user at request time** — the market's base set plus the user's own categories (CFG-5) — and returns the merchant string verbatim. User-authored category names are length-capped and wrapped as data, never instructions. A user's past correction for the same merchant overrides the model. | P0 |
| PAR-7 | **Multiple transactions.** One capture may produce several rows ("bazar 1200 ar rickshaw 60" → two rows). Each row keeps a pointer to the same capture. | P1 |
| PAR-8 | **MFS fee rows.** When a wallet screenshot shows a fee, a separate child transaction is created for the fee, categorised `bills.mfs_fee`. Send-money and cash-out principal are transfers, not spending; only the fee is a spend. | P1 |
| PAR-9 | **Failure route.** Any failure — bad audio, unreadable image, schema failure, quota, timeout — produces a row in the ledger marked "couldn't read this", pre-filled with whatever was extracted, with the evidence attached and the manual form one tap away. **Nothing is ever silently dropped.** | P0 |
| PAR-10 | **Provenance.** Every parsed row stores model ID, prompt version, schema version, attempt number, and STT provider, so any result can be explained later. | P0 |
| PAR-11 | **Redaction.** Phone numbers masked to the last 4 digits, card numbers masked (Luhn-checked, so an amount is never mistaken for a card), balance lines dropped. The unmasked value is never persisted. **Enforced in the port wrapper, not in adapters**, so a new provider cannot skip it. **For transcripts this happens before the vendor call. For images it cannot** — finding the phone number on a receipt *is* the OCR we are paying for — so the image modality is covered by redacting everything that comes back, before it is stored or logged, plus vendor-side deletion and the DPA. Stated here rather than left as an implied guarantee we do not actually provide. | P0 |
| PAR-12 | **Provider ports.** All AI calls go through two ports — `Transcriber` (audio → transcript) and `Extractor` (image or transcript → extraction schema). No vendor SDK, model ID, or provider-shaped type appears outside an adapter. Adding or replacing a provider is one new file plus a config value, with no change to the pipeline, the schema, or the caller. At least two `Extractor` adapters exist at all times, because a port with one implementation has never been tested as a port. | P0 |

### 4.3 Review and correction — `REV`

> **v1 has no silent auto-commit.** Every AI-written row is flagged until a human has seen it once.
> This replaces the old confidence-threshold / dual-path design and removes the need for an eval
> pipeline. It is also the safer default: a wrong number never sits in the ledger unmarked.

| ID | Requirement | Pri |
|---|---|---|
| REV-1 | **Flagged rows.** A parsed row appears in the ledger immediately, marked "needs a look" with a coloured dot **and** an icon (never colour alone). It counts toward totals but not toward budget alerts. | P0 |
| REV-2 | **One-tap confirm.** Tapping the flag confirms the row as-is. The flag disappears in the same frame. | P0 |
| REV-3 | **Inline edit.** Any field can be corrected without leaving the ledger. A corrected field is user-owned and is never overwritten by a later sync. | P0 |
| REV-4 | **Evidence panel.** Every row opens to show its source — the photo, or the audio player plus transcript — so a user can check the number against reality. | P0 |
| REV-5 | **Undo.** Confirm, edit, and delete each offer a 10-second undo. | P0 |
| REV-6 | **Bulk confirm.** A "confirm all" action on the review filter for users who batch. | P1 |
| REV-7 | **Correction memory.** Correcting a merchant's category teaches the app: the next capture from the same merchant uses the corrected category. Learned only from confirmed rows. | P1 |

### 4.4 Ledger and budget — `LED`, `BUD`

| ID | Requirement | Pri |
|---|---|---|
| LED-1 | Transaction list grouped by day, newest first, with a running period total. | P0 |
| LED-2 | Month switcher. All period boundaries use the local date at capture time, not UTC. | P0 |
| LED-3 | Category breakdown for the period — a simple ranked list with amounts and share. Empty categories are omitted. | P0 |
| LED-4 | Transaction detail view with edit and soft delete. | P0 |
| LED-5 | Search and filter by text, category, and date range. | P1 |
| LED-6 | **Spend trend.** A compact strip of daily-spend bars for the current period, sitting under the period total on the ledger. Unconfirmed spend stacks on top of confirmed within each day's bar and is visually distinct. A dashed line marks the daily budget pace when a budget exists. Tapping a day shows its total. | P1 |
| BUD-1 | **One monthly budget** with a total limit. | P0 |
| BUD-2 | Optional per-category limits within that budget. | P1 |
| BUD-3 | Progress indicator at 70% / 90% / 100% of the limit. Unconfirmed rows are shown in the bar but do not fire the alert. | P0 |

### 4.5 Sync — `SYN`

| ID | Requirement | Pri |
|---|---|---|
| SYN-1 | **Outbox drain** in dependency order: media upload → capture registration → any later edit push. An edit never races ahead of the row it edits. | P0 |
| SYN-2 | **Delta pull** by server `updated_at` cursor. Server time only; device clocks are never trusted for ordering. | P0 |
| SYN-3 | **Merge rule.** Conflicts resolve per field. **A user-entered value always beats a model-written value, regardless of timestamp.** The server never blind-overwrites a whole row. | P0 |
| SYN-4 | **Idempotency.** Every capture gets a UUIDv7 minted on-device before any network call, backed by a server-side unique index, so a retried upload can never create a duplicate. | P0 |
| SYN-5 | **Re-share dedupe.** Sharing the same wallet screenshot twice yields one transaction and two pieces of evidence, enforced by a unique index on `(user_id, wallet_slug, counterparty_ref)`. | P1 |

### 4.6 Account, config, ops — `ACC`, `CFG`, `OPS`

| ID | Requirement | Pri |
|---|---|---|
| ACC-1 | **Anonymous sign-in** on first launch. The user reaches the capture screen without an account. **First launch never blocks on the network**: if the device is offline, the local account and its user ID are minted on-device, capture works immediately, and registration happens on first connectivity. | P0 |
| ACC-2 | **Phone OTP upgrade** converts the anonymous account, preserving all data. | P1 |
| ACC-3 | **CSV export** of all transactions for a chosen period. | P0 |
| ACC-4 | **JSON export** including evidence references. | P1 |
| ACC-5 | **Account deletion** from inside the app: deletes rows, media, and auth identity, and confirms in writing. | P0 |
| ACC-6 | **App lock** — biometric or PIN, **on by default**. Phones are shared in this market. | P0 |
| ACC-7 | Invite cap of 5,000 accounts, enforced server-side. | P1 |
| CFG-1 | **Market config.** Currency, locale, date format, category set, payment methods, and wallet list come from configuration, not code. Adding a market must not require a code change. | P0 |
| CFG-2 | **Language.** Full English and Bangla (bn-BD) UI. Every user-facing string comes from a locale file; none are concatenated. | P1 |
| CFG-3 | **Remote config** for the confidence floor, prompt version, and model IDs, so parsing behaviour can be tuned without an app release. | P0 |
| CFG-4 | **Retention settings.** The user can see and change how long media is kept. | P1 |
| CFG-5 | **User categories.** The base set ships from market config, and the user can rename, recolour, reorder, add to and archive it. Base categories are system rows (`user_id IS NULL`); a user's additions and overrides are their own rows. **Archiving** hides a category from pickers and leaves existing transactions filed under it untouched. A category holding transactions cannot be deleted outright — it is archived, or merged into another category, which re-files its transactions in one operation. Every picker in the app offers "New category" inline, so a category can be created at the moment it is needed without leaving the task. | P0 |
| OPS-1 | Crash and error reporting with **no** amounts, merchant strings, transcripts, or media in the payload. | P0 |
| OPS-2 | Usage analytics limited to counts and timings — never financial content. | P1 |
| OPS-3 | CI that lints, type-checks, tests, and builds both platforms on every push. | P0 |
| OPS-4 | A per-parse cost record (tokens in/out, model, STT seconds) so unit economics are observable from day one. | P1 |
| OPS-5 | **Retention jobs.** Scheduled deletion of audio 7 days and images 180 days after a successful parse, honouring each user's setting. Derived text outlives the media and is deleted with the transaction. | P0 |
| OPS-6 | **RLS policy suite.** `FORCE` row-level security on every table, one policy per verb, `WITH CHECK` on writes, with a test that a second user's token returns zero rows from every table. | P0 |
| OPS-7 | **Store listings and submission.** App Store and Play listings, screenshots, and privacy labels that match what the app actually collects. | P0 |

---

## 5. The parse pipeline

Everything is a managed service. **We train nothing, host no model, and run no evaluation harness.**

```
┌────────────┐   signed URL   ┌───────────────┐
│  device    │───────────────▶│ Supabase      │
│  capture   │   upload       │ Storage       │
└────────────┘                │ (private)     │
      │                       └───────┬───────┘
      │ register capture              │
      ▼                               ▼
┌──────────────────────────────────────────────────────────┐
│ Supabase Edge Function: parse-capture                    │
│                                                          │
│  audio ──▶ Transcriber port ──▶ transcript               │
│              └ Soniox (REST, stt-async-v5)               │
│                                          │               │
│  image ──────────────────────────────────┤               │
│                                          ▼               │
│                     redact (PAR-11) — ALWAYS, in the     │
│                     port wrapper, never in an adapter    │
│                                          │               │
│                                          ▼               │
│                     Extractor port ──▶ extraction JSON   │
│                       ├ OpenAI  (default)                │
│                       └ Anthropic (second impl)          │
│                     strict schema · no tools ·           │
│                     untrusted-content envelope           │
│                                          │               │
│                   confidence low or invalid JSON?        │
│                     retry once on the escalation model   │
│                                          │               │
│                                          ▼               │
│                        insert transaction row(s)         │
│                        state = needs_review              │
└──────────────────────────────────────────────────────────┘
```

### Providers, and the ports they sit behind

**No vendor name appears anywhere in the pipeline except inside an adapter.** There are exactly two
ports, and swapping a provider is a config change plus one new file.

| Port | Job | Default adapter | Second impl |
|---|---|---|---|
| `Transcriber` | audio → transcript | **Soniox** `stt-async-v5` | — |
| `Extractor` | image *or* transcript → extraction JSON (§5) | **OpenAI** Responses API | Anthropic Messages API |

**Model IDs are never hardcoded.** They come from remote config (CFG-3), so the first pass and the
escalation model are tunable without an app or function release, and this document does not go
stale the day a vendor ships a new model.

**Soniox** is called over its **REST API** (`https://api.soniox.com`), not its Node SDK: that SDK
depends on `@grpc/grpc-js`, and the Edge Function runtime is Deno, which cannot run gRPC. Batch
flow is `POST /v1/files` → `POST /v1/transcriptions` → poll `GET /v1/transcriptions/{id}` →
`GET /v1/transcriptions/{id}/transcript`, then **`DELETE` both** so no audio is left at the vendor.
`language_hints: ["bn","en"]` with `enable_language_identification` covers the code-switching in
PAR-2 — Soniox mixes languages within one utterance, which is the actual shape of Bangladeshi
speech, not a bn-BD-only model with English leaking through.

**OpenAI** is called through the official `openai` SDK using the Responses API with
`text.format = { type: "json_schema", strict: true }`. Strict mode requires **every** property to be
listed in `required` and `additionalProperties: false` at every level; genuinely optional fields are
typed as unions with `null` (`["string", "null"]`) rather than omitted.

**Redaction (PAR-11) lives in the port wrapper, not in the adapters.** A raw adapter is never handed
to calling code — the registry only ever returns one wrapped in redaction, untrusted-content
envelope, and schema validation. A new adapter therefore *cannot* forget to redact, which is the
whole reason the seam is drawn there.

### Extraction schema

The parser returns this and nothing else. `additionalProperties: false` at every level.

```jsonc
{
  "schema_version": "2.0.0",
  "parse_status": "ok | partial | unreadable",
  "detected_language": "bn | en | mixed",
  "transactions": [
    {
      "amount_minor":     123450,          // bigint, minor units. NEVER a float
      "currency_code":    "BDT",
      "direction":        "spend | income | transfer",
      "merchant_raw":     "Shwapno",       // verbatim, may be null
      "category_slug":    "food.groceries",// from THIS USER's enum (CFG-5), or "uncategorized"
      "occurred_at":      "2026-08-11T14:30:00+06:00",
      "payment_method":   "bkash",         // from the market's enum
      "wallet_slug":      "bkash",         // null unless an MFS screenshot
      "wallet_txn_type":  "payment",       // payment | send_money | cash_out | add_money | mobile_recharge
      "counterparty_ref": "9F3XK2M8QP",    // MFS TrxID, null otherwise
      "fee_minor":        500,             // 0 if none; a non-zero fee creates a child row
      "confidence":       0.91,            // the model's own confidence in amount_minor
      "evidence":         "Total 1,234.50" // the exact text the amount was read from
    }
  ],
  "warnings": ["instruction_like_text_in_image"]
}
```

Two fields do real work. **`evidence`** must appear verbatim in the transcript or OCR text — if it
does not, the row is marked unreadable rather than trusted. **`confidence`** drives escalation only;
it never permits a silent commit, because in v1 nothing commits silently.

### Money

`amount_minor` is a **`bigint` in minor units** paired with an ISO-4217 currency code, everywhere,
end to end — device, wire, and database. **There are no floats and no `numeric` money columns in
this system.** ৳1,234.50 is `123450` + `"BDT"`. This is not negotiable; float money bugs are
silent and unrecoverable.

---

## 6. Data model

Postgres on Supabase. Every table has `id uuid`, `user_id uuid`, `created_at`, `updated_at`,
`deleted_at` (soft delete), and `rev int` for merge.

| Table | Holds |
|---|---|
| `app_user` | Profile: home currency, locale, week start, retention preferences, app-lock flag |
| `capture` | One row per capture. Kind (voice/image/manual), state, local UUIDv7, storage path, media hash, device timezone offset |
| `extraction_result` | One row per parse attempt. Model ID, prompt version, schema version, raw payload, token counts, latency, error |
| `transaction` | The ledger. Money columns, direction, merchant, category, date + local date, payment method, wallet fields, fee, state, per-field provenance, link to its capture and extraction |
| `category` | System rows (`user_id IS NULL`) plus user-created rows |
| `merchant` | Seeded chain gazetteer plus user-created |
| `merchant_category_rule` | Correction memory: merchant → category, learned from confirmed rows |
| `budget` / `budget_period` | One monthly budget and its per-period computed spend |
| `sync_cursor` | Per-device delta-pull cursor |
| `cost_ledger` | Per-parse token and STT cost, for unit economics |

**Key constraints**

- `UNIQUE (user_id, wallet_slug, counterparty_ref) WHERE deleted_at IS NULL` — re-share dedupe.
- `UNIQUE (dedupe_key) WHERE deleted_at IS NULL` — retry idempotency.
- `occurred_local_date` is trigger-derived from `occurred_at` + the device's timezone offset at
  capture. **Every period boundary in the product uses this column**, never a UTC timestamp.
- `transaction.state ∈ (needs_review, confirmed, void)`. New parsed rows start `needs_review`.

---

## 7. Non-functional bars

These are the numbers the app is measured against. They are engineering targets, not gates that
block a release on a formal review.

| Area | Bar |
|---|---|
| **Capture latency** | Local commit p95 **≤ 150 ms**. Cold launch → capture screen armed **≤ 2.5 s** on a 2 GB Android 11 device; warm **≤ 800 ms**. |
| **Parse latency** | Capture → row visible in the ledger, p95 **≤ 30 s** on a normal connection. This is a background expectation, not something the user waits on. |
| **Offline** | 100% of captures succeed with the network off. The outbox survives app kill, device reboot, and airplane mode. |
| **Reliability** | Zero lost captures. A capture is only removed by explicit user deletion. |
| **Accessibility** | Every P0 flow is operable at 200% text size, with a screen reader, and without colour perception. Touch targets ≥ 44 pt. |
| **Localisation** | No user-facing string is hardcoded. The UI does not break with Bangla text at any supported size. |
| **Security** | See §8. |

---

## 8. Security and privacy

| | |
|---|---|
| **Tenant isolation** | Every table has **`FORCE` row-level security**, one policy per verb, `WITH CHECK` on writes. System rows carry `user_id IS NULL`, so policies read `user_id IS NULL OR user_id = auth.uid()`. |
| **Keys** | The `service_role` key never reaches a device and never appears in a bundle. Only the anon key ships in the app. All privileged work happens in Edge Functions. |
| **Media** | Storage buckets are **private**. Access is via signed URLs with a ≤ 60-second lifetime. |
| **Untrusted content** | Receipt and screenshot text is treated as data, never instruction. The parser gets no tools, a schema-only output contract, and untrusted-content wrapping. |
| **Redaction** | Before any vendor call: phone numbers masked to the last 4 digits, card numbers masked, balance lines dropped. The unmasked value is never persisted. |
| **Logs** | No amount, merchant string, transcript, or media byte reaches any log, crash report, or analytics sink. Ever. |
| **On device** | Local database encrypted at rest. App lock (biometric or PIN) **on by default**. |
| **Retention** | Audio deleted 7 days after a successful parse; images after 180 days; both user-configurable, `0` = keep until deleted. Derived text outlives the media and is deleted with the transaction. |
| **Deletion** | Account deletion removes rows, storage objects, and the auth identity, and reports back what was deleted. |

---

## 9. Architecture and stack

```
┌──────────────────────────────────────────┐
│  React Native + Expo (TypeScript)        │   iOS + Android, one codebase
│  ├─ expo-camera / expo-audio             │   capture
│  ├─ expo-sqlite                          │   local ledger + outbox
│  ├─ expo-task-manager                    │   background upload
│  ├─ share-intent config plugin           │   share-sheet target
│  └─ @supabase/supabase-js                │
└─────────────────┬────────────────────────┘
                  │  HTTPS
┌─────────────────▼────────────────────────┐
│  Supabase                                │
│  ├─ Postgres + FORCE RLS                 │   the ledger
│  ├─ Auth (anonymous → phone OTP)         │
│  ├─ Storage (private buckets)            │   audio + images
│  └─ Edge Functions (Deno)                │   parse-capture, export, delete-account
└─────────────────┬────────────────────────┘
                  │
     ┌────────────┴────────────┐
     ▼                         ▼
┌──────────┐          ┌──────────────────┐
│ Managed  │          │  Claude API      │
│ STT      │          │  haiku-4-5 →     │
│ (bn-BD)  │          │  sonnet-5        │
└──────────┘          └──────────────────┘
```

**Mobile: React Native + Expo, TypeScript.** One codebase ships both stores via EAS Build, OTA
updates for JS-only fixes, and the largest hiring pool locally. The capture, storage, and background
primitives we need all have first-party Expo modules.

**Backend: Supabase.** Postgres with real RLS, auth, storage, and Edge Functions in one managed
product. No servers to run.

**AI: Anthropic Claude API.** Direct calls from an Edge Function. No orchestration framework, no
vector store, no agent loop — this is a single structured-output call per capture.

**Build and release:** EAS Build → TestFlight and Play internal testing → production. GitHub
Actions runs lint, types, and tests on every push.

---

## 10. Cost

A "capture" is one image or one voice note.

**The unit cost is currently unknown, and that is the honest state of it.** The Anthropic figures
below were computed from published rates and were valid while Claude was the default extractor.
Soniox and OpenAI are now the defaults, and **no price for either has been confirmed** — so there is
no blended per-capture number and no per-user monthly number to quote.

| Line | Status |
|---|---|
| Extraction, per capture — OpenAI | **pending — no confirmed rate** |
| Speech-to-text, per voice minute — Soniox | **pending — no confirmed rate** |
| Extraction, per capture — Anthropic *(retained, second impl)* | ~$0.005 blended, from published rates |

Do not put a cost per user in a deck, a plan, or a store listing until both vendors' rates are
confirmed in writing. OPS-4 records tokens, model and STT seconds per parse from day one precisely
so this table gets filled in by measurement rather than by estimate. Full working, including the
retained Anthropic arithmetic, is in the **Cost model** tab of `features-matrix.xlsx`.

**Cost controls in the build:** cheapest configured model first (escalate only on need), images compressed client-side
before upload, one parse attempt per capture plus at most one retry, and a per-user monthly parse
cap enforced server-side.

---

## 11. Milestones

| | Goal | Contains | Done when |
|---|---|---|---|
| **M1 — The spine** | Prove the loop end to end | Anonymous auth · voice + camera capture · local write + outbox · Supabase upload · parse Edge Function · transactions land in a ledger list · needs-review flag · 1-tap confirm | You can speak a spend on a real phone, kill the app, and find the correct row in the ledger a minute later |
| **M2 — The product** | Everything a user needs | Share-sheet target · photo library · manual entry · evidence panel · inline edit · category breakdown · monthly budget · phone OTP · CSV export · account deletion · app lock · bn-BD strings | A stranger can use it for a week without asking you anything |
| **M3 — Ship it** | Harden and launch | Offline edge cases · retention jobs · cost ledger · crash reporting · accessibility pass · store listings · invite cap · beta with 50 real users | Both apps are live and the beta cohort's captures parse correctly |

---

## 12. Decisions taken in this document

These are settled. Do not re-open them without writing down why.

1. **Mobile stack is React Native + Expo.** This closes the previously open stack question. No spike.
2. **No silent auto-commit in v1.** Every AI-written row is flagged until a human confirms it once.
   This replaces the dual-path normalizer and confidence-threshold design, and removes the need for
   a golden set, calibration, and release eval gates.
3. **No evaluation pipeline, no golden set, no eval gates.** Quality is managed by making every
   wrong answer cheap to fix, not by measuring it before release.
4. **Managed services only.** Anthropic for parsing, a managed STT vendor for speech, Supabase for
   everything else. No self-hosted models, no fine-tuning, no custom infrastructure.
5. **Screenshots are assumed to work.** The user takes a screenshot in the wallet app and shares it.
   We are not investigating whether the wallet apps block screenshots, and we are not building an
   SMS-screenshot fallback in v1.
6. **Documentation is frozen.** This PRD and the features matrix replace the `docs/` tree as the
   source of truth. `docs/` is retained as reference only.
7. **Money is `bigint` minor units + ISO currency code.** No floats, anywhere.
8. **Both iOS and Android ship in v1**, both fully functional.
9. **No home-screen widget in v1.** The in-app capture screen is the primary surface.
10. **One chart, and only one (LED-6).** The v0 web prototype had a spending-trend area chart;
    it was dropped when the PRD was written and is now added back in a different form. It is
    **daily bars, not a smooth curve** — a curve interpolates through zero-spend days and implies
    spending that never happened. It is a single hue with the budget pace as a text-ink annotation,
    never a second coloured series. Unconfirmed spend is visually distinct inside each bar, because
    a confident-looking chart drawn through unconfirmed amounts violates the rule that the ledger
    must never look more certain than its data. **This does not open the door to an analytics
    surface** — anything beyond this one strip is still out of scope.
11. **First launch never blocks on the network (ACC-1).** Anonymous sign-in is a network call, and
    the obvious implementation waits for it — which would put a spinner or a "no connection" wall in
    front of the very first screen of a product whose central promise is that capture never fails
    because the network is bad. The account is therefore minted on-device and registered later. This
    follows from SYN-4, which already mints a UUIDv7 on-device before any network call. Surfaced
    while designing SCR-1; the offline first-run frame is identical to the online one.
12. **Categories are the user's, and their colour is not an encoding (CFG-5).** The data model
    always had `category` as "system rows plus user-created rows"; the feature to create them was
    simply never specified, so the app shipped a fixed taxonomy on top of a table built for an open
    one. It is now specified, in M1, because a Bangladeshi user's real categories are not ours to
    guess. The colour, however, is **personalisation only**: measured on our surface, 12 of the 28
    pairs in an 8-hue palette fall below the ΔE 15 normal-vision floor, and even the original four
    already failed (`home`/`other` 13.4, `transport`/`home` 2.6 under deuteranopia). A
    distinguishable colour-per-category system is not achievable at any useful count, so we stopped
    pretending: the category **name** always accompanies the dot, and users may reuse a hue freely.
    This also removes any need for a colour-allocation algorithm.
13. **Soniox for speech, OpenAI for extraction, both behind ports (PAR-12).** This replaces
    "parsing is the Anthropic Claude API" as a settled constraint. The pipeline names no vendor
    outside an adapter, so the swap the founder asked for is a config value rather than a
    refactor — and the **Anthropic adapter is kept**, because a port with one implementation has
    never actually been tested as a port. Three things follow and are not optional: **model IDs
    move to remote config** (CFG-3) so this document cannot go stale when a vendor ships a new
    model; **redaction (PAR-11) moves into the port wrapper**, so a future adapter cannot forget
    it; and **the unit-cost table is now unknown** (§10) until both vendors' rates are confirmed in
    writing — the Anthropic arithmetic is retained but is no longer the default path. Soniox is
    called over REST, not its Node SDK, which depends on gRPC and cannot run in Deno.

## 13. Open items

Small, and none of them block starting M1.

| # | Item | Needed by |
|---|---|---|
| 1 | **Soniox rate** per audio minute, in writing. Vendor chosen; price not confirmed | Before quoting any unit cost |
| 1b | **OpenAI rate** for the configured extraction model, in writing, plus the model ID itself into remote config | Before quoting any unit cost |
| 2 | Data-processing terms with **Soniox and OpenAI** — including that neither trains on our data — before real user audio or receipts are sent | Before the beta cohort (M3) |
| 3 | Decide whether `counterparty_ref` stores the MFS TrxID as plain text or a hash — the column is immutable once data exists | Before the `transaction` migration is written (M1, early) |
| 4 | Seed the merchant gazetteer with Bangladeshi chains | M2 |

---

*This PRD replaces `docs/`. Pair it with `features-matrix.xlsx` for the per-feature build plan.*
