---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 3-architecture
---

# ADR-0008 — Media residency and retention

| | |
|---|---|
| **Status** | **Proposed** |
| Deciders | founder |
| Related | [ADR-0001](./0001-backend-supabase.md), [ADR-0004](./0004-asr-provider.md), [`../../06-quality/security-privacy.md`](../../06-quality/security-privacy.md) |
| Open questions | Q-003 (residency posture) |

## Context

Captures are the most sensitive data the product holds. A voice note is biometric-adjacent and often
contains bystander speech. A wallet screenshot contains an MSISDN, a transaction id and frequently an
account balance. Both leave the device and both reach a US-headquartered model provider.

Four forces pull against each other:

1. **Residency.** No mainstream provider offers Bangladesh residency (high confidence). Bangladesh's
   data-protection statute has circulated in draft since 2022 with contested localization clauses; I
   am **not** confident it is in force as of 2026, and enforcement of a 2026-era statute would
   realistically land around mid-2027. Local counsel is required before launch.
2. **Review needs evidence.** A review card without its evidence is unusable — the user cannot judge
   "I read ৳1,250" without seeing where it came from.
3. **Privacy promises are legal commitments.** The permission strings and the pre-mic card state a
   retention period. That copy binds us.
4. **The offline queue can hold a capture for weeks.** A retention clock started at capture would
   delete unparsed captures before they were ever parsed.

## Options considered

**Residency**

| Option | For | Against |
|---|---|---|
| Bangladesh residency | Regulator-proof | Does not exist at any provider we could use |
| **Singapore now, portable** | Nearest mature region; low latency to Dhaka; available at every candidate vendor | Cross-border transfer must be disclosed plainly rather than buried |
| India (`asia-south1`) now | Lowest latency; Google STT v2 Chirp is there | BD–IN data transfer is politically and commercially sensitive in this market in a way Singapore is not |
| Wait for counsel before choosing | Maximally cautious | Blocks the beta on a legal opinion that may take months; the region is portable anyway |

**Retention clock**

| Option | For | Against |
|---|---|---|
| Clock starts at capture | Simplest | Deletes queued captures before they are parsed. Fatal |
| Clock starts at successful parse | Never deletes unparsed work | Needs a suspend rule for rows still under review |
| **Clock starts at parse, suspended while `needs_review`, floor of 7 days after confirmation** | The only formulation where a queued capture cannot be deleted before it is parsed **and** a review card is never evidence-less | Three rules instead of one |

## Decision

**Region: Singapore now, stored as a config token, with a full exportable-copy path built in M2.**
Never hardcoded. Commission Bangladesh counsel by **2026-11-01**. If localization becomes mandatory,
moving is a migration, not a rewrite.

**Retention:**

| Class | Default | User-settable | Clock |
|---|---|---|---|
| C0 unparsed capture | until parsed, or 90 days from capture | — | **Never auto-deleted.** 14-day in-app warning, 90-day user-**confirmed** discard |
| C3 audio | **7 days** | 30 days / Off | starts at successful parse |
| C3 images | **180 days** | 30 / 180 / Off | starts at successful parse |
| C4 derived (transcript, cropped amount region, extraction JSON) | **life of the entry** | deleted with the entry | — |
| C2 financial rows | account life | per-entry delete; full export | — |

Three rules govern every clock:

1. It starts at **successful parse**, never at capture.
2. It is **suspended** while the row is `needs_review` or provisional.
3. It never expires sooner than **7 days after confirmation**.

**Derived data outlives the original.** When audio or an image expires, the transcript, the cropped
amount region and the extraction JSON remain, and the review card renders with an explicit
"original expired" label. `Keep recordings = Off` therefore still leaves a reviewable entry — the
setting copy says so: *"You'll still see what we heard, just not hear it back."*

**Mechanism.** Supabase Storage has **no lifecycle rules**, so retention is a `pg_cron` job we own —
`retention-reaper`, hourly, 500 objects per batch, idempotent, deleting the Storage object before the
row and writing a `deletion_tombstone`. Page when `objects_past_ttl > 0` on two consecutive runs.

**Deletion order and honest SLAs.** `ON DELETE CASCADE` does not touch Storage, so account deletion is
a job: tombstone → delete the Storage prefix `{user_id}/` → delete rows → write a deletion receipt.
**PITR does not cover Storage objects**, so storage deletes are irreversible. Published numbers:
**Storage ≤24 h, database ≤30 days, backup horizon 7 days.** Never promise instant erasure.

**Vendor posture — hard gates, not preferences.** Zero-retention endpoint; written no-training
commitment; DPA with SCCs; named subprocessor list with change notice; breach notice ≤72 h. Status
tracked per vendor in [`../../07-ops/dpa-status.md`](../../07-ops/dpa-status.md). A provider without
these is not shipped.

**Training corpora contain no user media by default.** The golden set and the red-team corpus are
synthetic or staff-generated. User media enters only under a separate `improve_ai` opt-in (default
Off), lives in a distinct bucket with its own 365-day TTL, is excluded from the CI repo, and is
revocable.

## Consequences

**Positive**

- No formulation of the retention rules can delete a capture before it is parsed or leave a review
  card without evidence — the two failure modes that would each be user-visible and unrecoverable.
- Region portability makes a localization mandate a scheduled migration rather than an emergency.
- Published SLAs match the platform's real behaviour, so the privacy policy is defensible.

**Negative / accepted**

- Images at 180 days dominate storage and egress. Bounded by the 1568 px / q80 / ≤300 KB media budget.
- A suspended clock means a user who never clears their review queue accumulates media indefinitely.
  Mitigated by the weekly "N entries to check" nudge and the 14-day C0 warning — and accepted, because
  the alternative deletes evidence the user still needs.
- Cross-border transfer must be stated plainly in the pre-permission card and the privacy policy,
  which costs a line of copy and some conversion.
- The reaper is a piece of infrastructure we own and must monitor. A silently failing reaper is a
  silent breach of a published promise, which is why `objects_past_ttl > 0` pages rather than warns.

**Neutral**

- The `ai_region` config token also selects the STT region, so ADR-0004 and this ADR must agree at
  close.

## Evidence needed

| # | Evidence | When |
|---|---|---|
| E1 | Reaper integration test: objects past TTL are deleted, tombstones written, nothing `needs_review` is touched | M2 |
| E2 | Account-deletion test leaves **zero** Storage objects under `{user_id}/` | M2 |
| E3 | Expired-media review card renders from derived data with the "original expired" label | M2 |
| E4 | DPA / ZDR / no-training status recorded per vendor, dated | before beta |
| E5 | BD counsel opinion on residency and the statute's status | 2026-11-01 |
| E6 | Region-portability rehearsal: a staging project stood up in a second region from config alone | M3 |
