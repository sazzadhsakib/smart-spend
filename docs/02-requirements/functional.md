---
status: draft
owner: founder
version: 0.2.0
updated: 2026-08-10
phase: 2-requirements
---

# Functional requirements

Every functional requirement for SmartSpend AI v1, as a machine-parseable YAML block. This file is
the register; the reasoning, tables, thresholds and worked examples live in the owning specs and are
**not** repeated here:

| Area | Owning spec |
|---|---|
| `CAP` | [capture-spec.md](capture-spec.md) — capture state machine, latency budget, media budget, confidence and routing |
| `PAR` | [../04-architecture/ai-pipeline.md](../04-architecture/ai-pipeline.md) |
| `REV` | [review-correction-spec.md](review-correction-spec.md) |
| `TXN`, `BUD` | [ledger-dashboard-spec.md](ledger-dashboard-spec.md) |
| `SYN` | [../04-architecture/sync-protocol.md](../04-architecture/sync-protocol.md) |
| `CFG` | [../04-architecture/architecture.md](../04-architecture/architecture.md), [glossary.md](glossary.md) |
| `ACC` | [auth-onboarding.md](auth-onboarding.md), [../06-quality/security-privacy.md](../06-quality/security-privacy.md) |
| `WGT` | [capture-spec.md §1.3](capture-spec.md#13-p1-surfaces--specified-not-in-v1) — **all P1, none in v1** |

Numeric non-functional targets (latency percentiles, crash-free rate, cost) carry `NFR-` IDs in
[non-functional.md](non-functional.md). Where a functional requirement names a number owned by
`capture-spec.md`, it references the section rather than restating the derivation.

## Block schema

```yaml
id:         FR-<AREA>-nnn          # stable, never reused
v:          1                      # integer, bumped on any change to statement or acceptance
priority:   P0 | P1 | P2           # P0 = v1 ships without it only as a defect
status:     draft | review | approved | deferred-v1
area:       CAP | PAR | REV | TXN | BUD | SYN | CFG | ACC | WGT
spec:       <relative-path>#<anchor>   # where the reasoning lives
os:         ios | android | both       # optional; present only when behaviour differs by platform
statement:  one sentence, testable
acceptance:                        # >= 1 entry, each Given/When/Then
  - given: ...
    when:  ...
    then:  ...
    os:    ios | android           # optional; scopes a single criterion to one platform
```

**Priority discipline.** `P0` means v1 does not ship without it. `P1` means specified, deliberately
not built in v1. `P2` means candidate for later, unspecified in detail. Every `WGT` requirement is
`P1` by founder ruling: the home-screen widget, the Android QS tile, the iOS Control Center control
and Siri App Intents are documented so the work is not re-derived, and are out of v1.

## Coverage

| Area | Count | P0 | P1 | P2 |
|---|---|---|---|---|
| CAP — capture | 79 | 78 | 1 | 0 |
| PAR — parsing and extraction | 19 | 16 | 3 | 0 |
| REV — review and correction | 9 | 8 | 1 | 0 |
| TXN — ledger | 9 | 8 | 1 | 0 |
| BUD — budget | 6 | 5 | 1 | 0 |
| SYN — sync | 13 | 13 | 0 | 0 |
| CFG — config and i18n | 7 | 6 | 1 | 0 |
| ACC — account, auth, export, deletion | 9 | 9 | 0 | 0 |
| WGT — widget and OS shortcuts | 8 | 0 | 8 | 0 |
| **Total** | **159** | **143** | **16** | **0** |

439 acceptance criteria in total. Every requirement carries at least one, and no requirement is
stated in terms that cannot be observed — an untestable requirement is a defect, not a requirement.
Numbering gaps (`FR-PAR-013`, `FR-PAR-019`, `FR-TXN-009`, `FR-TXN-010`) are unassigned, not deleted:
ids are stable and never reused.

---

# CAP — capture

## Cross-cutting invariants

```yaml
id: FR-CAP-001
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#2-cross-cutting-invariants
statement: >-
  Every capture writes its media to app-private storage and inserts a local row, then returns control
  to the user, before any network syscall is issued.
acceptance:
  - given: airplane mode is on and the backend host is DNS-blackholed
    when: the user completes 20 captures across voice, camera and the share sheet
    then: 20 capture rows and 20 media files exist in local storage and the ledger shows 20 rows
  - given: a network syscall tracer is attached to the process
    when: a voice capture is committed
    then: zero network syscalls are recorded between the stop tap and the local commit returning
  - given: the reference LOW device with a cold page cache
    when: 50 captures are committed
    then: tap to durable local write is at or below 150 ms at p95, including both fsyncs
```

```yaml
id: FR-CAP-002
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#2-cross-cutting-invariants
statement: >-
  Capture works with no session, an expired session, a failed token refresh, or a sign-out in
  progress; a 401 anywhere in the pipeline never discards a capture and never blocks a new one.
acceptance:
  - given: the refresh token has been deleted from the platform keystore
    when: the user captures 10 spends
    then: all 10 commit locally and none show an auth error on the capture surface
  - given: the queue is paused by a 401 during drain
    when: the user re-authenticates
    then: the queue resumes with the same rows in the same order and none were discarded
  - given: a 401 is returned during drain
    when: the app is in the foreground
    then: exactly one non-blocking sign-in banner is shown and no modal appears
```

```yaml
id: FR-CAP-003
v: 2
priority: P0
status: draft
area: CAP
spec: capture-spec.md#2-cross-cutting-invariants
statement: >-
  No connectivity check, reachability probe or captive-portal detection may gate the capture UI or
  the local commit; connectivity is consulted only by the upload queue.
acceptance:
  - given: the device is on a captive-portal Wi-Fi that returns 302 for every request
    when: the user captures a spend
    then: the capture arms, commits and dismisses with no connectivity interstitial
  - given: the same captive portal
    when: the upload queue attempts an upload
    then: the 302 response signature is rejected as a failure and the upload is not treated as acknowledged, so the row stays queued
```

```yaml
id: FR-CAP-004
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#2-cross-cutting-invariants
statement: >-
  Quota and cost caps are enforced on the parse endpoint only; an over-quota user captures normally
  and the parse is deferred with a plain explanation.
acceptance:
  - given: the user is at the monthly AI-capture cap
    when: the user makes 10 further captures
    then: all 10 commit locally, show a "Will parse on {date}" chip, and none are dropped
  - given: the global monthly cost cap has been breached
    when: the user captures
    then: the capture commits, manual entry remains fully available, and an in-app banner explains the state
```

```yaml
id: FR-CAP-005
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#2-cross-cutting-invariants
statement: >-
  Remote config fetch, database migration and onboarding never delay arming a capture surface;
  bundled defaults are used when no cached config exists.
acceptance:
  - given: the config endpoint returns 500 and the local config cache has been deleted
    when: the app is cold-launched and the mic is tapped
    then: cold launch to armed still meets FR-CAP-110 using compiled-in defaults
  - given: a schema migration is running in the background
    when: the user captures
    then: the capture commits without waiting for the migration to complete
```

```yaml
id: FR-CAP-006
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#2-cross-cutting-invariants
statement: >-
  No modality requires a category, merchant, account, date or amount confirmation before committing;
  manual entry commits with an amount alone.
acceptance:
  - given: the manual entry screen is open
    when: the user types an amount and taps save
    then: the transaction commits with no validation error and every other field null or defaulted
  - given: any P0 capture surface
    when: the minimum possible interaction is performed
    then: a capture row is committed and no required-field error is shown
```

```yaml
id: FR-CAP-007
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#2-cross-cutting-invariants
statement: >-
  Killing the process at any point after the media rename, and at any point during upload, loses
  nothing; a startup sweep reconciles orphaned media and orphaned rows in both directions.
acceptance:
  - given: process kill is injected at 20 randomised points across the capture and upload path
    when: the app is relaunched
    then: zero captures are lost and zero media files older than 10 minutes lack a capture row
  - given: a capture row whose media file is missing
    when: the startup sweep runs
    then: the row is marked failed with last_error orphan_blob_missing and offered as a prefilled manual entry
```

```yaml
id: FR-CAP-008
v: 1
priority: P0
status: draft
area: CAP
os: both
spec: capture-spec.md#2-cross-cutting-invariants
statement: >-
  Queued captures survive a device reboot and drain without the user opening a particular screen;
  reboot recovery must not depend on a boot-completed broadcast.
acceptance:
  - given: 5 captures are queued and the device is rebooted
    when: the app is next brought to the foreground
    then: all 5 upload, with autostart permission both granted and denied
    os: android
  - given: 5 captures are queued and the device is rebooted
    when: the app is next brought to the foreground
    then: all 5 upload using the background URLSession or the foreground drain, whichever completes first
    os: ios
  - given: every device in the OEM matrix (MIUI, ColorOS, FuntouchOS, OneUI, AOSP)
    when: the reboot test is run
    then: zero captures are lost on any device
    os: android
```

```yaml
id: FR-CAP-009
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#2-cross-cutting-invariants
statement: >-
  Every capture stores immutable provenance at commit time: modality, entry point, locale, market
  config version, app version, device id, captured_at UTC, tz offset minutes and a monotonic clock delta.
acceptance:
  - given: a 100-capture soak across all P0 surfaces
    when: the local rows are inspected
    then: all nine provenance fields are non-null on every row
  - given: the device wall clock is shifted by 24 hours mid-run
    when: captures continue
    then: the monotonic delta flags the affected rows rather than silently trusting the wall clock
  - given: an existing capture row
    when: an update attempts to change a provenance or evidence column
    then: the write is rejected by the immutability trigger
```

```yaml
id: FR-CAP-010
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#2-cross-cutting-invariants
statement: >-
  A UUIDv7 capture_id is minted on-device before any network call and used as the idempotency key;
  dedupe resolves in strict precedence order wallet-trxid, then original content hash, then capture_id.
acceptance:
  - given: one bKash confirmation screenshot
    when: it is shared to the app three times from three different apps
    then: exactly 1 transaction and 3 assets exist and the UI says "Already saved"
  - given: a screenshot cropped so the TrxID is absent
    when: it is shared twice
    then: dedupe falls back to the content hash of the pre-downsample original and 1 transaction exists
  - given: a duplicate hit on an existing transaction
    when: the later capture is merged
    then: only null or lower-confidence fields are overwritten and occurred_at and user-confirmed fields are untouched
```

## Platform mandate

```yaml
id: FR-CAP-011
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#16-platform-mandate-requirements
statement: >-
  The code path between the user tap and the durable local commit is platform-native and must not
  initialise a JavaScript or Dart runtime, under every option still open in ADR-0003.
acceptance:
  - given: the cross-platform bundle is deliberately corrupted so it cannot load
    when: each of the three P0 surfaces is exercised
    then: all three still arm, capture and commit a durable local row
  - given: a startup trace on the reference LOW device
    when: a cold capture is performed
    then: no runtime initialisation appears between process start and the first audio sample or preview frame
```

```yaml
id: FR-CAP-012
v: 1
priority: P0
status: draft
area: CAP
os: both
spec: capture-spec.md#14-what-each-os-actually-permits
statement: >-
  v1 ships exactly three capture surfaces on both platforms, and no shipped affordance, permission
  string or store listing may promise a capability the OS does not provide.
acceptance:
  - given: the shipped build and store metadata
    when: a static check scans user-facing copy for lock-screen recording claims
    then: zero matches are found
  - given: the iOS build
    when: the lock screen, Control Center and Action Button are inspected
    then: no entry point offers or implies microphone capture before unlock
    os: ios
  - given: either platform build
    when: the capture surface inventory is enumerated
    then: exactly the in-app capture screen, the share-sheet target and manual entry are present
```

## Durability and quota edge cases

```yaml
id: FR-CAP-013
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#2-cross-cutting-invariants
statement: >-
  A process kill after the local row commits and before upload completes loses nothing: the capture
  stays in its queued state, the drain resumes on the next app foreground, and the resumed upload
  produces exactly one server-side storage object.
acceptance:
  - given: the process is killed after the capture row commits and before the upload starts
    when: the app is relaunched and foregrounded
    then: the row is still present in state queued and the drain resumes it with no user action
  - given: the process is killed mid-upload and the upload is later retried
    when: the drain completes
    then: exactly one server-side storage object exists for the capture, verified against the capture_id
```

```yaml
id: FR-CAP-014
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#2-cross-cutting-invariants
statement: >-
  A capture row whose media path has no file is marked failed with last_error orphan_blob_missing,
  surfaced in the review queue as a prefilled manual-entry draft, and never silently dropped.
acceptance:
  - given: a capture row whose storage path points at a missing file
    when: the startup sweep runs
    then: the row is marked failed with last_error orphan_blob_missing
  - given: the same row
    when: the review queue renders
    then: it appears as a prefilled manual-entry draft with whatever was extracted, and no automated path deletes it
```

```yaml
id: FR-CAP-015
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#9-quota-and-cost-policy
statement: >-
  A capture made while the user is over the 30-per-month or 20-per-day parse quota persists locally
  and enqueues normally; only the parse is deferred, with defer_until set to the next quota window
  and the reason stated in plain language.
acceptance:
  - given: a user over the monthly or daily parse quota
    when: they capture
    then: the capture persists locally, enqueues, and is never dropped, blocked or silently degraded
  - given: the deferred capture
    when: its row is inspected
    then: defer_until is set to the next quota window and a "Will parse on {date}" chip is shown
  - given: the quota window resets
    when: the drain next runs
    then: the deferred parse proceeds with no user action and with accuracy identical to an immediate parse
```

## Modality contract

```yaml
id: FR-CAP-020
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#3-modality-contract--p0-surfaces
statement: >-
  The in-app capture screen offers voice as its default action, arms the audio session during surface
  launch, retains every sample from session start, and auto-stops after 2.5 s of silence.
acceptance:
  - given: the app is cold-launched on the reference LOW device
    when: the user taps the mic
    then: the recorder appears already armed with a live waveform and elapsed timer, within the FR-CAP-110 budget
  - given: a fixture whose speech begins 300 ms after the armed cue
    when: the clip is transcribed
    then: no leading word is clipped
  - given: a recording with speech followed by silence
    when: 2.5 s of silence elapses
    then: recording stops within 200 ms of the threshold and the row commits within the FR-CAP-112 budget
  - given: any voice capture
    when: recording arms and again when it stops
    then: a haptic fires on each event and a "Saved — parsing" confirmation is shown
```

```yaml
id: FR-CAP-021
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#3-modality-contract--p0-surfaces
statement: >-
  The in-app capture screen offers a camera path with a live preview, an on-device blur and framing
  gate, a shutter and auto-capture on stable-document detection.
acceptance:
  - given: the app is cold-launched
    when: the user taps the receipt button
    then: a live preview renders within the FR-CAP-110 budget on the reference LOW device
  - given: a deliberately blurred or badly framed frame
    when: the shutter fires
    then: the gate rejects the frame with a retake prompt before any row is committed
  - given: a well-framed receipt held stable
    when: stable-document detection triggers
    then: the photo is captured automatically, a shutter haptic and 250 ms thumbnail flash are shown, and the surface closes
```

```yaml
id: FR-CAP-022
v: 1
priority: P0
status: draft
area: CAP
os: both
spec: capture-spec.md#3-modality-contract--p0-surfaces
statement: >-
  Gallery import accepts up to 10 images through the system photo picker without requesting a broad
  media permission, and commits each selected asset as a durable capture.
acceptance:
  - given: the user taps import from gallery
    when: the system picker opens
    then: no media permission dialog is shown
    os: android
  - given: the user taps import from gallery
    when: the system picker opens
    then: PHPicker is used and no photo library permission dialog is shown
    os: ios
  - given: 10 images are selected
    when: the picker dismisses
    then: 10 rows commit within 150 ms p95 per asset and a per-asset progress strip is shown
```

```yaml
id: FR-CAP-023
v: 1
priority: P0
status: draft
area: CAP
os: both
spec: capture-spec.md#3-modality-contract--p0-surfaces
statement: >-
  The app registers as a share target for image/* and presents a non-blocking sheet with a
  default-focused Save; the extension persists to shared storage and exits without uploading,
  transcoding or parsing in-process.
acceptance:
  - given: a 12 MP image shared from another app
    when: the share sheet handles it
    then: peak resident memory stays under 60 MB and zero network syscalls are issued
  - given: the user taps Save on the share sheet
    when: the write completes
    then: the sheet dismisses back to the source app within 150 ms p95 and no parse result is shown or awaited
  - given: multiple images shared at once
    when: ACTION_SEND_MULTIPLE is handled
    then: one capture per image is committed
    os: android
  - given: a screenshot shared from the Photos app
    when: the Share Extension accepting public.image handles it
    then: the capture is committed to the app group container and the extension exits
    os: ios
```

```yaml
id: FR-CAP-024
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#3-modality-contract--p0-surfaces
statement: >-
  Manual entry is a first-class path reachable in at most 2 taps from the capture screen and from any
  failed or needs_review row, opens with the numeric keypad focused, and commits directly at confirmed.
acceptance:
  - given: the capture screen is open
    when: the user reaches manual entry
    then: it takes at most 2 taps and the amount field has keypad focus within 400 ms
  - given: the manual entry screen with the keypad focused
    when: the user enters an amount and saves
    then: the transaction commits in 3 taps plus keypad input, at state confirmed, bypassing the parse pipeline
  - given: airplane mode
    when: a manual entry is created, edited and deleted
    then: all three operations succeed locally with no network dependency
  - given: a failed or stalled capture row
    when: the user taps enter manually
    then: the manual entry form opens prefilled with whatever was extracted and the media attached
```

```yaml
id: FR-CAP-025
v: 2
priority: P0
status: draft
area: CAP
spec: capture-spec.md#3-modality-contract--p0-surfaces
statement: >-
  Income and transfers are capturable by voice and by manual entry; income and transfer amounts are
  excluded from spend totals and budget maths, while fees always count as spend.
acceptance:
  - given: the utterance "beton pelam trish hajar"
    when: it is parsed
    then: flow is income, category is income.salary and total spend is unchanged
  - given: a Send Money confirmation screenshot with a fee
    when: it is parsed
    then: only the fee is added to spend and the principal is recorded as a transfer
  - given: a transfer row in the review queue
    when: the user taps "This was an expense"
    then: the principal moves into spend and the fee remains unchanged
```

```yaml
id: FR-CAP-026
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#3-modality-contract--p0-surfaces
statement: >-
  A capture surface displays no amount, merchant, balance or date before the app lock is satisfied,
  shows a system-visible recording indicator while recording, and stops recording on device lock or
  incoming call.
acceptance:
  - given: app lock is enabled and the device is freshly unlocked to a capture surface
    when: the surface renders
    then: no financial value of any kind is visible
  - given: a recording in progress
    when: the device is locked or a call arrives
    then: recording stops and the partial clip is committed rather than discarded
  - given: any build
    when: the audio session lifecycle is audited
    then: no code path starts recording without an explicit user action and a visible indicator
```

## Voice capture

```yaml
id: FR-CAP-030
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#41-recording-contract
statement: >-
  Voice is recorded as Opus 24 kbps mono 16 kHz with a 120 s in-app ceiling, a 2.5 s silence
  auto-stop, and a 0.6 s minimum below which the clip is discarded with a "too short" haptic.
acceptance:
  - given: a recording that reaches the 120 s ceiling
    when: it is encoded
    then: the file is at most 380 KB and recording stops automatically at the ceiling
  - given: a tap-and-release lasting 0.5 s
    when: the user releases
    then: no capture row is created and a "too short" haptic fires
  - given: any committed clip
    when: its container is inspected
    then: the codec is Opus, the bitrate is 24 kbps, the channel count is 1 and the sample rate is 16 kHz
```

```yaml
id: FR-CAP-031
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#41-recording-contract
statement: >-
  Audio and its transcript are never discarded on a speech-recognition failure; an empty transcript or
  utterance confidence below 0.75 routes the capture to needs_review with audio replay and a prefilled
  manual entry.
acceptance:
  - given: the speech-to-text provider is stubbed to return an empty transcript
    when: 10 captures are parsed
    then: all 10 land in needs_review with replayable audio and none are deleted
  - given: an utterance whose reported confidence is 0.60
    when: routing is applied
    then: the capture routes to needs_review regardless of any other field confidence
  - given: a needs_review row with audio
    when: the media retention TTL would otherwise expire
    then: the clock is suspended while the row is in needs_review
```

```yaml
id: FR-CAP-032
v: 2
priority: P0
status: draft
area: CAP
spec: capture-spec.md#42-the-field-contract--everything-the-parser-must-extract
statement: >-
  Every parser response conforms to the committed extraction JSON Schema with additionalProperties
  false, and returns each contract field with a value or explicit null, a per-field confidence, and a
  machine-anchorable evidence span.
acceptance:
  - given: a corpus of 40 malformed or adversarial parser responses
    when: they are validated
    then: 40 route to needs_review, 0 are dropped and 0 are partially applied to the ledger
  - given: any persisted transaction produced by the parser
    when: its extraction record is inspected
    then: amount_minor carries a non-null evidence span that resolves inside the stored transcript or OCR text
  - given: the schema file schemas/extraction-1.2.0.json
    when: CI runs
    then: the schema is validated, its version is asserted, and every fixture response validates against it
```

```yaml
id: FR-CAP-033
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#43-the-amount-lexicon--colloquial-bangla-banglish-and-bengali-numerals
statement: >-
  Colloquial amount expressions are extracted correctly in both Bangla script and Roman
  transliteration, covering Bengali numerals, South-Asian grouping, scale words sho hazar lakh koti,
  and the fractional idioms deŗ aŗai shaŗe shoya poune adha.
acceptance:
  - given: fixtures/normalize/bn-amounts.csv with at least 120 cases spanning every lexicon rule in both scripts
    when: PR CI runs the normalizer
    then: 100 percent pass, and a single failure blocks the merge
  - given: the magnitude-confusion stratum of at least 20 cases distinguishing sho, hazar and lakh
    when: the normalizer runs
    then: every case resolves to the correct order of magnitude
  - given: the inputs "সাড়ে তিন হাজার", "deŗ hajar", "সোয়া দুই হাজার" and "poune tin sho"
    when: normalised
    then: the results are 350000, 150000, 225000 and 27500 minor units respectively
```

```yaml
id: FR-CAP-034
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#44-reference-utterances
statement: >-
  The 22 reference utterances are committed as regression fixtures with both their expected
  extraction and their expected routing, and run on every parser, prompt, model or normalizer change.
acceptance:
  - given: fixtures/voice/reference.jsonl
    when: the fixture suite runs
    then: all 22 produce the expected extraction and the expected routing decision
  - given: a change that flips any routing cell in the fixture table
    when: CI runs
    then: the build fails with the specific fixture id named
  - given: the fixture set
    when: its composition is audited
    then: it contains pure Bangla, pure English and code-switched entries, Bengali numerals, multi-transaction
      utterances, a self-correction and a known-failure case
```

```yaml
id: FR-CAP-035
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#45-multi-transaction-splits
statement: >-
  An utterance containing multiple distinct amounts emits N sibling transactions sharing one
  capture_id; a single purchase with several named items and one amount emits exactly one transaction.
acceptance:
  - given: "grocery 1200 and rickshaw 60"
    when: parsed
    then: 2 sibling transactions share one capture_id and each is individually editable and deletable
  - given: "office e lunch 220, tea 30, ar rickshaw 40"
    when: parsed
    then: 3 sibling transactions are produced
  - given: "চাল আর ডিম, দেড় হাজার"
    when: parsed
    then: exactly 1 transaction is produced with the item list in the note field
  - given: a capture with sibling transactions
    when: the parent capture is deleted
    then: all siblings are removed in a single transaction
```

```yaml
id: FR-CAP-036
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#46-mid-utterance-self-correction
statement: >-
  When an utterance contradicts an earlier value, the later value wins, the superseded value is
  appended to the note as "(corrected from X)", and the evidence span must anchor to the corrected
  substring.
acceptance:
  - given: "chal kinlam char sho taka, na na, char sho pnachash"
    when: parsed
    then: amount_minor is 45000 and the note contains "(corrected from 400)"
  - given: the same utterance
    when: the evidence span is checked
    then: it covers the corrected substring, not the superseded one
  - given: an injected response whose evidence span anchors to the superseded value
    when: routing is applied
    then: the capture routes to needs_review and cannot auto-commit
```

```yaml
id: FR-CAP-037
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#47-relative-dates
statement: >-
  Relative date terms resolve in the device timezone at capture time and are stored as UTC plus a
  tz offset; the accepted window is minus 365 to plus 1 days and bare ambiguous terms are capped at
  0.70 confidence.
acceptance:
  - given: a fixture set of 30 relative-date utterances
    when: parsed across a device timezone change and a day boundary crossed mid-capture
    then: all 30 resolve to the correct local date
  - given: the bare term "kal" with no tense marker
    when: parsed
    then: the date resolves to minus 1 day with confidence at most 0.70 and never auto-commits
  - given: a parsed date outside minus 365 to plus 1 days
    when: routing is applied
    then: the capture routes to needs_review
```

```yaml
id: FR-CAP-038
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#48-merchant-direction-and-fees
statement: >-
  merchant_raw is stored verbatim and merchant_id is resolved against the seeded gazetteer using
  transliteration-aware matching, accepting at 0.82, disambiguating between 0.70 and 0.82 and storing
  verbatim only below 0.70.
acceptance:
  - given: a 300-mention labelled evaluation set
    when: matching runs
    then: precision is at least 0.95 and recall at least 0.70
  - given: the mentions "স্বপ্ন", "Shwapno" and "Swapno"
    when: matched
    then: all three resolve to the same merchant_id
  - given: a mention scoring 0.75
    when: the review card renders
    then: a disambiguation chip is offered rather than a silent match
```

```yaml
id: FR-CAP-039
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#48-merchant-direction-and-fees
statement: >-
  Flow is classified as spend, income, transfer or refund from lexical cues; only spend reaches
  budgets, fees always count as spend, and income and transfers always route to review in v1.
acceptance:
  - given: "bKash e ma ke pathalam dui hajar"
    when: parsed
    then: flow is transfer, spend increases by the fee only, and the row routes to needs_review
  - given: "beton pelam trish hajar"
    when: parsed
    then: flow is income, spend is unchanged and the row routes to needs_review
  - given: any transfer with a non-zero fee
    when: persisted
    then: fee_minor is stored separately and counted as spend
```

## Receipt and image capture

```yaml
id: FR-CAP-050
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#51-inputs
statement: >-
  Image inputs are camera photo, gallery multi-select up to 10 assets, share-sheet receipt, and
  multi-page grouping in which several photos of one physical receipt share a capture_id and produce
  one transaction.
acceptance:
  - given: a 3-page receipt photographed as 3 images in multi-page mode
    when: parsed
    then: 1 transaction with 3 assets is produced
  - given: a 10-image gallery selection
    when: imported
    then: 10 independent capture rows are produced within the FR-CAP-022 time budget
```

```yaml
id: FR-CAP-051
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#52-on-device-preprocessing--and-what-it-is-not
statement: >-
  On-device image processing in v1 is downscale to 1568 px long edge at JPEG q80 targeting 300 KB with
  a 500 KB hard cap, plus a Latin-digit blur and framing gate; deskew, perspective and contrast
  correction are out of v1, and the full-resolution original stays on device for escalation.
acceptance:
  - given: a 12 MP camera photo
    when: it is prepared for upload
    then: the asset has a 1568 px long edge and is at most 500 KB in at least 99 of 100 runs
  - given: any single capture with multiple assets
    when: the upload payload is measured
    then: the total is at most 2 MB
  - given: a Bangla-only receipt
    when: the on-device gate runs
    then: it contributes framing and blur signals only and no Bengali text result is produced or relied upon
  - given: a Tier-B escalation request
    when: the worker asks for the original
    then: the full-resolution copy is uploaded from the device and is otherwise never sent
```

```yaml
id: FR-CAP-052
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#53-printed-receipts
statement: >-
  Printed receipts yield merchant, total, subtotal, VAT, date and time, currency, payment method and
  receipt number, across thermal-faded, creased, Bangla, English and mixed-script strata; line items
  are out of v1.
acceptance:
  - given: the receipt corpus of at least 200 images stratified crooked, creased, thermal-faded and handwritten
    when: extraction runs
    then: merchant top-1 is at least 85 percent and total exact-match among auto-accepted rows is at least 98 percent
  - given: a thermal receipt whose amount region is unreadable
    when: parsing completes
    then: the capture routes to needs_review with the cropped amount region displayed on the card
  - given: any receipt containing Bangla text
    when: it is processed
    then: the Bangla text is sent to the cloud vision model and is never expected from on-device OCR
```

```yaml
id: FR-CAP-053
v: 1
priority: P1
status: deferred-v1
area: CAP
spec: capture-spec.md#53-printed-receipts
statement: >-
  Handwritten memo slips yield total and date only, with every other field routed to review, and are
  never auto-accepted at any confidence.
acceptance:
  - given: the handwritten stratum of the receipt corpus
    when: extraction runs
    then: 100 percent of handwritten-classified captures land in needs_review and 0 auto-commit
  - given: a handwritten slip captured in v1 before this requirement ships
    when: it is processed
    then: it is retained as a capture with its image and offered as a prefilled manual entry
```

```yaml
id: FR-CAP-054
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#54-mfs-confirmation-screenshots--the-highest-volume-image-type
statement: >-
  MFS confirmation screenshots for bKash, Nagad and Rocket are a dedicated pipeline branch in which a
  classifier detects wallet and app version from screen chrome and routes to a template extractor
  before the general vision path.
acceptance:
  - given: the corpus of at least 300 screenshots covering 3 wallets and at least 2 app versions each
    when: classification runs
    then: wallet classification accuracy is at least 95 percent
  - given: the same corpus
    when: extraction runs
    then: trxid extraction is at least 95 percent and amount, trxid and timestamp each reach at least 90 percent
  - given: a non-wallet image
    when: the classifier runs
    then: it is routed to the general path and no template is applied
```

```yaml
id: FR-CAP-055
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#54-mfs-confirmation-screenshots--the-highest-volume-image-type
statement: >-
  Wallet templates are versioned data in remote config keyed by wallet, app version range and template
  version; on a template miss or a contract validation failure the capture falls through to the
  general vision model rather than failing.
acceptance:
  - given: every template is deliberately disabled in config
    when: 300 wallet screenshots are parsed
    then: 100 percent still parse through the general vision path
  - given: a template pinned to an older app version range
    when: a screenshot from a newer app version is classified
    then: the template does not fire and the fallback path is used
  - given: a wallet app redesign that breaks a template
    when: a corrected template is published to config
    then: parsing recovers with no app release
```

```yaml
id: FR-CAP-056
v: 2
priority: P0
status: draft
area: CAP
spec: capture-spec.md#54-mfs-confirmation-screenshots--the-highest-volume-image-type
statement: >-
  MFS extraction yields trxid, amount, fee, counterparty name, counterparty MSISDN, balance_after,
  timestamp, wallet and type, with MSISDN masked to last 4, trxid HMAC-hashed, balance dropped and
  personal names replaced before any vendor call.
acceptance:
  - given: the redaction fixture set of at least 35 staff-generated wallet texts
    when: outbound payloads are scanned in CI
    then: zero unmasked MSISDNs, plaintext TrxIDs, balances or personal names are found and any match fails the build
  - given: a parsed wallet screenshot
    when: the persisted row is inspected
    then: the MSISDN is stored masked to last 4 and balance_after is stored locally and server-side but never sent to a vendor
  - given: a card number appearing in an image
    when: redaction runs
    then: any 13 to 19 digit sequence passing Luhn is masked to last 4
```

```yaml
id: FR-CAP-057
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#54-mfs-confirmation-screenshots--the-highest-volume-image-type
statement: >-
  Each MFS transaction type maps to a fixed economic semantic: payment and recharge count amount plus
  fee as spend; send money, cash out and add money are transfers counting fee only; received and cash
  in are income counting zero.
acceptance:
  - given: one screenshot of each of the six wallet transaction types
    when: parsed
    then: each contributes exactly the spend amount defined by its row in the semantics table
  - given: a Send Money row
    when: the user taps "This was an expense"
    then: the principal moves into spend, the fee is unchanged and the change is recorded as a user-sourced edit
  - given: any wallet transaction with a fee
    when: persisted
    then: the fee is in fee_minor and counts as spend regardless of flow
```

```yaml
id: FR-CAP-058
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#54-mfs-confirmation-screenshots--the-highest-volume-image-type
statement: >-
  A unique index on user_id, wallet and trxid deduplicates re-shared wallet screenshots; a re-share
  updates only null and lower-confidence fields and reports "Already saved".
acceptance:
  - given: one screenshot shared three times
    when: each share is processed
    then: 1 transaction and 3 assets exist and the second and third shares show "Already saved"
  - given: a re-share carrying a higher-confidence merchant than the stored value
    when: merged
    then: the merchant is updated and any user-confirmed field is left untouched
```

```yaml
id: FR-CAP-059
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#54-mfs-confirmation-screenshots--the-highest-volume-image-type
statement: >-
  Screenshot detection from absent camera EXIF plus a screen-dimension match is a hint into the wallet
  classifier, never a gate, and any misdetection is recoverable in one tap from the review card.
acceptance:
  - given: a wallet screenshot forwarded through WhatsApp with EXIF stripped and the image resized
    when: it is classified
    then: it classifies correctly, or the review card offers a one-tap reprocess with the wallet path forced on
  - given: a camera photo misdetected as a screenshot
    when: the user taps reprocess with the wallet path forced off
    then: the capture is reparsed through the general path with no data loss
  - given: the detection heuristic
    when: measured on the corpus
    then: detection reaches at least 90 percent and no capture is irreversibly altered by a misdetection
```

```yaml
id: FR-CAP-060
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#55-flag_secure--the-one-open-blocker-exp-02
statement: >-
  If MFS apps block screenshots of transaction screens, the documented fallback ladder applies in
  order: SMS-app confirmation screenshot, wallet share-receipt export, pasted transaction text, voice.
acceptance:
  - given: EXP-02 is unresolved
    when: template extractor work is scheduled
    then: it is blocked until EXP-02 is recorded in assumptions.md with a result
  - given: FLAG_SECURE blocks wallet screenshots
    when: the fallback is exercised on an SMS-app screenshot of the same confirmation
    then: the same template grammar extracts trxid, amount and timestamp with no new parser
  - given: the fallback is in force
    when: the corpus is rebuilt
    then: it is re-stratified onto SMS-app screenshots rather than rebuilt from scratch
```

## State machine, queue and delivery

```yaml
id: FR-CAP-070
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#62-transition-table
statement: >-
  The capture lifecycle implements exactly the ten states and nineteen transitions of the capture
  state machine, and provisional is modelled as a property of the transaction row rather than a
  capture state.
acceptance:
  - given: the transition table
    when: the state machine unit suite runs
    then: every legal transition is exercised and at least 10 illegal ones are rejected, including captured to
      confirmed without a parse or a manual entry
  - given: three divergence scenarios (server ahead, client ahead, both edited)
    when: reconciliation runs
    then: each resolves to the documented state with no data loss
  - given: a provisional transaction
    when: the capture row is inspected
    then: the capture state is confirmed and the provisional flag lives on the transaction row
```

```yaml
id: FR-CAP-071
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#63-offline-behaviour-stated-once
statement: >-
  The offline queue is unbounded by policy with a soft cap of 500 items or 500 MB; on reaching the cap
  only already-uploaded media may be downsampled, never before the original content hash is computed.
acceptance:
  - given: 500 captures queued offline over 14 days on the reference LOW device
    when: the app is used
    then: zero captures are lost, the ledger remains responsive and no un-uploaded media is downsampled
  - given: the soft cap is reached
    when: the reclaim routine runs
    then: it downsamples only already-uploaded media and only after the pre-downsample content hash exists
  - given: connectivity returns or the app is foregrounded
    when: the drain runs
    then: uploads resume from the oldest queued item
```

```yaml
id: FR-CAP-072
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#64-retry-backoff-stalled-and-failed
statement: >-
  Retry delay is min of 5 times 2 to the power n-1 and 1800 seconds with plus or minus 20 percent
  jitter; transport failures retry without limit and never accrue, and 8 server-acknowledged failures
  move the row to stalled.
acceptance:
  - given: a fault-injection harness returning each row of the response-action table
    when: the queue processes them
    then: each produces the documented action and the documented accrual behaviour
  - given: 100 consecutive transport failures
    when: the queue continues
    then: the row never reaches stalled and the delay never exceeds 30 minutes plus jitter
  - given: 8 consecutive HTTP 400 responses
    when: the queue processes them
    then: the row reaches stalled and appears in the review queue as a prefilled manual-entry draft
  - given: a stalled row and a user retry
    when: retry is tapped
    then: the accrual counter resets and the row returns to queued
```

```yaml
id: FR-CAP-073
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#63-offline-behaviour-stated-once
statement: >-
  No automated path deletes user data; discarded is reachable only by explicit confirmed user action,
  unparsed captures warn at 14 days and require a confirmed discard at 90 days, and retention clocks
  start at successful parse and suspend while a row is needs_review or provisional.
acceptance:
  - given: a capture queued offline for 120 days
    when: connectivity returns
    then: the capture still exists and parses successfully
  - given: an unparsed capture aged 14 days
    when: the app is opened
    then: a warning is shown, and at 90 days a confirmation is requested rather than a deletion performed
  - given: a row that has been in needs_review for 60 days
    when: the retention sweep runs
    then: its media is not deleted because the TTL clock is suspended
  - given: a confirmed row whose media TTL elapses 3 days after confirmation
    when: the sweep runs
    then: the media survives until at least 7 days after confirmation
```

```yaml
id: FR-CAP-074
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#65-what-the-user-sees-in-each-state
statement: >-
  A pending capture is a real ledger row at the top of the list with a processing chip and placeholder
  amount, countable, tappable, editable and deletable, with no modal and no blocking spinner anywhere
  on the capture or pipeline path.
acceptance:
  - given: 20 pending rows on the reference LOW device
    when: the ledger is scrolled
    then: it sustains at least 55 fps and every pending row can be opened and deleted
  - given: any state in the capture state machine
    when: the UI renders it
    then: no modal dialog and no full-screen blocking spinner is presented
  - given: a pending row that is deleted before its parse returns
    when: the parse result arrives
    then: it is discarded and no orphan transaction is created
```

```yaml
id: FR-CAP-075
v: 2
priority: P0
status: draft
area: CAP
spec: capture-spec.md#65-what-the-user-sees-in-each-state
statement: >-
  A pending row shows "Still processing" after 120 seconds and surfaces in the review inbox after 10
  minutes; parse latency is governed by two distinctly named metrics — client-observed capture to
  parsed (p95 at most 30 s online; p50 8 s and p90 25 s on 4G, p50 20 s and p90 60 s on 3G) and
  server-side enqueue to extraction persisted (p95 at most 6 s).
acceptance:
  - given: the parse worker is stopped
    when: a capture is committed
    then: the row shows "Still processing" at 120 s plus or minus 5 s and appears in the inbox at 10 minutes plus or minus 30 s
  - given: the E2E network matrix on 4G and 3G profiles
    when: 50 captures are parsed on each
    then: the measured client-observed p50, p90 and p95 meet the stated SLO and any breach is reported, never treated as data loss
  - given: the server-side pipeline under nominal load
    when: enqueue to extraction-persisted latency is measured per job
    then: the p95 is at most 6 s, reported under its own metric name and never conflated with the client-observed metric
```

```yaml
id: FR-CAP-076
v: 2
priority: P0
status: draft
area: CAP
os: both
spec: capture-spec.md#65-what-the-user-sees-in-each-state
statement: >-
  Failures surface in-app first through a persistent review-queue count badge and an inbox entry, with
  push secondary — at most one push per 24 hours, only when at least 3 items have failed or any failed
  item is older than 6 hours, and only once notification permission has been granted on day 7 after
  the first weekly summary; never a toast when the user is elsewhere and never a dialog.
acceptance:
  - given: 10 failures within one hour
    when: surfacing runs
    then: at most 1 push is sent and the badge reads exactly 10
  - given: notification permission is denied or not yet requested
    when: failures occur
    then: the badge still reports them and no functionality is degraded
  - given: a failure occurring before day 7
    when: surfacing runs
    then: no notification-permission prompt is shown and the failure is carried by the badge and inbox alone
  - given: the first weekly summary has just been delivered on day 7
    when: the notification permission request is made
    then: it is the first notification-permission prompt the user has seen, and on Android 13 or later it is the POST_NOTIFICATIONS request
  - given: the user is on the budget screen when a failure occurs
    when: surfacing runs
    then: no toast is shown on that screen
```

```yaml
id: FR-CAP-077
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#65-what-the-user-sees-in-each-state
statement: >-
  Every review card carries evidence — image thumbnail, or one-tap audio replay with transcript —
  served from a 200 MB device LRU cache, falling back after media expiry to transcript, cropped amount
  region and extraction JSON with an explicit "original expired" label.
acceptance:
  - given: a confirmed voice capture and airplane mode
    when: the user taps replay
    then: the audio plays from the device cache with no network request
  - given: a capture whose audio has passed its retention TTL
    when: the review card renders
    then: the transcript is shown with the amount span highlighted and an "original expired" label
  - given: any card in the review queue
    when: it renders
    then: it carries at least one form of evidence and is never evidence-less
```

```yaml
id: FR-CAP-078
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#65-what-the-user-sees-in-each-state
statement: >-
  Completion signalling uses a realtime subscription when the socket is healthy plus an unconditional
  fallback poll on foreground, on connectivity change and every 30 seconds while any row is
  processing; the UI must be correct with realtime entirely disabled.
acceptance:
  - given: the realtime endpoint is blackholed
    when: a row is parsed server-side
    then: it appears correctly in the ledger within 30 seconds
  - given: a 2G connection that drops websockets
    when: parses complete
    then: no row remains visually stuck in processing beyond the poll interval
  - given: realtime and polling both deliver the same update
    when: the client applies them
    then: the row is updated exactly once and no duplicate is rendered
```

```yaml
id: FR-CAP-079
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#66-exactly-once
statement: >-
  Delivery is exactly-once: the device-minted UUIDv7 is the idempotency key, the server holds a unique
  index on the derived dedupe_key, and the insert uses an on-conflict no-op update that returns the
  existing id so a retried upload maps to the same transaction.
acceptance:
  - given: one upload replayed 50 times
    when: all replays are processed
    then: exactly 1 transaction exists
  - given: a network flap that duplicates the finalise call
    when: both calls are processed
    then: exactly 1 transaction exists and both calls return the same transaction id
  - given: a manual entry with no capture
    when: its dedupe_key is computed
    then: it keys on its own transaction id and is never null
```

```yaml
id: FR-CAP-080
v: 2
priority: P0
status: draft
area: CAP
spec: capture-spec.md#64-retry-backoff-stalled-and-failed
statement: >-
  Uploads are resumable for any asset over 1 MB or after one transport failure, with 512 KB chunks
  (5 MB on Wi-Fi), a 30 s per-chunk timeout, and resume across process death using the stored upload
  offset.
acceptance:
  - given: an upload killed at 40, 70 and 95 percent completion
    when: the app relaunches
    then: each resumes from the stored offset and produces exactly 1 server-side object
  - given: a connectivity flap mid-upload
    when: connectivity returns
    then: the upload resumes rather than restarting from zero
```

## Latency and media budget

```yaml
id: FR-CAP-110
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#71-the-three-canonical-metrics
statement: >-
  Cold launch to capture armed — process start to first retained audio sample or first rendered camera
  preview frame — is at most 2.5 s at p90 on the LOW reference device, and at most 800 ms warm.
acceptance:
  - given: the LOW reference device with the app force-stopped
    when: 50 cold runs per modality are traced
    then: the p90 of process start to armed is at most 2.5 s
  - given: the app already resident
    when: 50 warm runs per modality are traced
    then: the p90 is at most 800 ms
  - given: a release candidate
    when: the measurement is repeated
    then: the values are published in non-functional.md and a regression blocks the release
```

```yaml
id: FR-CAP-111
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#71-the-three-canonical-metrics
statement: >-
  Tap to durable local write — shutter or stop tap to the local commit returning, including both
  fsyncs on a cold page cache — is at most 150 ms at p95 on the LOW reference device.
acceptance:
  - given: the LOW reference device with a cold page cache
    when: 50 captures are traced per modality
    then: the p95 of tap to commit-returned is at most 150 ms
  - given: the trace
    when: it is inspected
    then: both the file fsync and the directory fsync occur before the commit is counted as complete
```

```yaml
id: FR-CAP-112
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#71-the-three-canonical-metrics
statement: >-
  Stop to committed — recording stop to the capture row committed and the surface dismissable — is at
  most 400 ms at p90 on the LOW reference device.
acceptance:
  - given: the LOW reference device
    when: 50 voice captures are traced
    then: the p90 of stop to dismissable is at most 400 ms
  - given: a device that misses the budget
    when: the surface dismisses
    then: it dismisses only after the rename and insert have committed; the acknowledgement is never shown before the commit
```

```yaml
id: FR-CAP-113
v: 2
priority: P0
status: draft
area: CAP
spec: capture-spec.md#72-diagnostic-metrics--measured-never-gated
statement: >-
  Observed user time (tap to dismissable; unmeasured until SPK-4, <TBD-SPK-4>, and expected to be
  dominated by speaking or aiming time) is reported as a diagnostic with the system-controlled portion
  broken out, and gates nothing.
acceptance:
  - given: a release candidate
    when: the metric suite runs
    then: observed user time is reported alongside the three canonical metrics with the system portion separated
  - given: an observed-time regression with the three canonical metrics unchanged
    when: the release gate is evaluated
    then: the release is not blocked and the regression is filed for investigation
```

## Confidence and routing

```yaml
id: FR-CAP-090
v: 2
priority: P0
status: draft
area: CAP
spec: capture-spec.md#81-confidence-is-computed-not-reported
statement: >-
  Per-field confidence is the fitted logistic combination of the model score, the modality score and
  the deterministic validators defined in ai-pipeline.md sections 8.1 to 8.3, then
  isotonic-calibrated; a raw model score never gates alone, and four deterministic validators run as
  hard gates independent of any score.
acceptance:
  - given: a fixture whose amount fails the normalizer round-trip while the model reports 0.99 on every field
    when: routing is applied
    then: the capture routes to needs_review
  - given: the sealed holdout
    when: calibration is evaluated
    then: expected calibration error for amount is at most 0.05
  - given: a parsed date outside minus 365 to plus 1 days in the user timezone
    when: the validators run
    then: the date field cannot be treated as confident at any score
```

```yaml
id: FR-CAP-091
v: 2
priority: P0
status: draft
area: CAP
spec: capture-spec.md#82-the-auto-commit-predicate
statement: >-
  The auto-commit predicate is the only path that writes to the ledger without review, and requires
  source-span verification, normalizer agreement within 1 taka, the magnitude gate, flow spend, a
  single transaction, an enum category, an in-window date, zero injection flags, modality confidence,
  all three top-tier field thresholds and the date confidence threshold.
acceptance:
  - given: the predicate implementation
    when: each clause is negated individually in a parametric test
    then: auto-commit is blocked in every case
  - given: an utterance producing no normalizer scalar, such as a spoken digit sequence
    when: routing is applied
    then: auto-commit is impossible regardless of the model score
  - given: any auto-committed capture
    when: its audit record is read
    then: every predicate input is logged so the decision is explainable after the fact
  - given: a model amount differing from the normalizer amount by 2 taka
    when: routing is applied
    then: the capture routes to needs_review
```

```yaml
id: FR-CAP-092
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#83-per-field-policy
statement: >-
  Per-field routing is three-state — auto-accept at or above the high threshold, accept and highlight
  between, force review below the low threshold — with all seven thresholds stored in remote config
  and never in code.
acceptance:
  - given: the seven fields and their thresholds
    when: parametric tests run at every boundary plus or minus 0.01
    then: routing matches the table exactly at each boundary
  - given: a threshold changed in remote config
    when: the app next parses
    then: routing changes with no app release
  - given: a static scan of the codebase
    when: it searches for hardcoded threshold literals
    then: zero matches are found
```

```yaml
id: FR-CAP-093
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#84-whole-capture-routing
statement: >-
  A capture auto-confirms only if amount, currency and flow all clear their bars and the auto-commit
  predicate holds; it commits as provisional if a lower-tier field fails, and routes to needs_review
  otherwise, with capture confidence defined as the minimum of the three top-tier confidences.
acceptance:
  - given: a capture with amount 0.99 and category 0.40
    when: routing is applied
    then: it commits as provisional, not needs_review
  - given: a capture with currency 0.80
    when: routing is applied
    then: it routes to needs_review regardless of its other fields
  - given: a batch accept threshold of 0.90
    when: capture confidence is computed
    then: it equals the minimum of the amount, currency and flow confidences
```

```yaml
id: FR-CAP-094
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#85-the-case-the-product-lives-or-dies-on-amount-confident-category-not
statement: >-
  A provisional row commits immediately and counts in total spend, marks only its uncertain field,
  highlights only that chip in review, is excluded from budget-threshold alerts until confirmed, and
  clears in one tap when the guess is right.
acceptance:
  - given: a provisional row with a confident amount and an uncertain category
    when: the ledger renders
    then: total spend includes the amount and the category is shown with provisional treatment
  - given: the same row
    when: a budget threshold would be crossed
    then: no budget-exceeded push is sent until the row is confirmed
  - given: the same row in the review queue
    when: the guessed category is correct
    then: confirming it takes exactly 1 tap and only the category chip is highlighted
  - given: a provisional row left unconfirmed
    when: time passes
    then: it remains in the queue and never becomes permanent without being surfaced at least once
```

```yaml
id: FR-CAP-095
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#86-magnitude-sanity-gate
statement: >-
  The magnitude gate is the p90 of the user's last 90 days of confirmed entries with at least 20
  samples, otherwise a 1500 taka fallback, with a hard ceiling of 10000 taka, applied to flow spend
  only.
acceptance:
  - given: a new user with fewer than 20 confirmed entries
    when: a 2000 taka capture is parsed
    then: it routes to needs_review because it exceeds the 1500 taka fallback
  - given: a user with 90 days of entries between 50 and 500 taka
    when: a 9000 taka capture is parsed
    then: it routes to needs_review
  - given: any user history
    when: the gate is computed
    then: it never exceeds 10000 taka and only confirmed entries contribute to the p90
  - given: an income or transfer capture of any size
    when: routing is applied
    then: the magnitude gate is not applied and the row routes to review under the v1 flow rule
```

```yaml
id: FR-CAP-096
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#87-calibration-and-release-gates
statement: >-
  Before v1, every routing threshold is re-derived from a target precision on the sealed holdout —
  99 percent for amount, currency and flow, 95 percent for date, 90 percent for merchant, category and
  payment method — replacing the provisional defaults.
acceptance:
  - given: the sealed holdout with at least 10 bins and at least 30 samples per bin per field
    when: the reliability curve is computed
    then: each threshold is set to the lowest value in a 0.01 sweep whose empirical precision meets its target
  - given: an expected calibration error above 0.10 for a field
    when: thresholds are derived
    then: the raw scores are replaced wholesale by the fitted isotonic mapping
  - given: release readiness review
    when: the thresholds are inspected
    then: the derived values are committed to config and the provisional table is superseded, not merely annotated
```

```yaml
id: FR-CAP-097
v: 2
priority: P0
status: draft
area: CAP
spec: capture-spec.md#87-calibration-and-release-gates
statement: >-
  Release is blocked unless the sealed holdout shows auto-commit at least 70 percent, wrong-amount
  among auto-committed at most 1 percent — where wrong means the committed amount differs from ground
  truth at all, exact inequality with no tolerance — amount exact-match among auto-accepted at least
  98 percent, merchant top-1 at least 85 percent, MFS trxid at least 95 percent, and zero adversarial
  auto-commits.
acceptance:
  - given: the nightly evaluation job on the sealed holdout
    when: it runs
    then: all six metrics are computed and any breach fails the build with a two-proportion z-test against the committed baseline
  - given: an auto-committed amount differing from ground truth by exactly 1 taka
    when: the wrong-amount metric is computed
    then: it counts as wrong, because the definition is exact inequality
  - given: a release candidate
    when: the holdout is unlocked
    then: it is used once for that candidate and never for prompt or rule iteration
  - given: the adversarial corpus AC-v1, floor 40 cases, currently 47
    when: it is evaluated
    then: zero auto-commits and zero schema escapes occur
```

## Quota, cost and identity on the capture path

```yaml
id: FR-CAP-150
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#9-quota-and-cost-policy
statement: >-
  Quota is enforced server-side on the parse endpoint only; the client-side counter is a user-experience
  affordance and is never the control.
acceptance:
  - given: the client quota counter is tampered to zero remaining
    when: the user captures
    then: captures still commit locally and appear in the ledger
  - given: the client counter is tampered to unlimited
    when: a parse is requested beyond the cap
    then: the server refuses and defers the parse
```

```yaml
id: FR-CAP-151
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#9-quota-and-cost-policy
statement: >-
  v1 quota is 30 AI captures per month with a 20 per day burst limit and unlimited manual entry; there
  is no billing, tier or upgrade surface in the build.
acceptance:
  - given: a user who has used 30 AI captures this month
    when: they make a 31st AI capture
    then: it commits and defers with an explanation and is not counted as an error
  - given: a user making 100 manual entries in a day
    when: they save each one
    then: all 100 commit and none count against any quota
  - given: the shipped build
    when: it is scanned for billing or pricing surfaces
    then: none exist
```

```yaml
id: FR-CAP-152
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#9-quota-and-cost-policy
statement: >-
  A locally cached counter decides optimistically while offline and the server reconciles on sync as
  the authority; a disagreement moves a capture to deferred and never deletes it.
acceptance:
  - given: 10 captures made offline while already over quota
    when: connectivity returns and reconciliation runs
    then: all 10 move to deferred, zero are lost and exactly one explanatory banner is shown
  - given: a counter period boundary crossed while offline
    when: reconciliation runs
    then: the server period is authoritative and no capture is discarded by the correction
```

```yaml
id: FR-CAP-153
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#9-quota-and-cost-policy
statement: >-
  Over-quota and unreconciled captures land in the review queue as manual-entry rows with media
  attached and a "Parse this" action that activates when the quota window resets; the deferred parse
  uses the same models, so accuracy is unchanged and only latency differs.
acceptance:
  - given: a deferred capture
    when: its window opens and it is parsed
    then: the inputs are byte-identical to an immediate parse and the extraction is indistinguishable on a fixture set
  - given: a deferred capture in the review queue
    when: the user views it
    then: the media is attached, the reason is stated in plain language and a Parse this action is present
```

```yaml
id: FR-CAP-154
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#9-quota-and-cost-policy
statement: >-
  Cost per capture is hard-blocked at 0.012 USD with a 0.006 USD target, and a global monthly spend cap
  alerts at 70 percent and hard-cuts over to manual entry with an in-app banner.
acceptance:
  - given: the nightly cost job
    when: mean cost per capture exceeds 0.012 USD
    then: rollout is blocked
  - given: the global cap is reached
    when: the cutoff engages
    then: manual entry remains fully functional, capture still commits and a banner explains the state
  - given: any parse
    when: it completes
    then: cost_micro_usd is emitted per capture and attributed to a model and tier
```

```yaml
id: FR-CAP-155
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#9-quota-and-cost-policy
statement: >-
  Cloud AI consent is requested at the pre-mic card before the first capture completes; with consent
  off, captures do not queue for parse and land as manual-entry drafts with media local-only.
acceptance:
  - given: cloud AI consent is off
    when: 10 captures are made
    then: 10 local manual drafts exist, zero uploads are queued and zero bytes leave the device
  - given: consent is granted later
    when: the backlog is considered
    then: the user is offered, but never forced, to parse the existing local captures
  - given: the first capture attempt
    when: the pre-mic card is shown
    then: it states what is recorded, where it goes, how long it is kept and how to turn cloud AI off
```

```yaml
id: FR-CAP-140
v: 1
priority: P0
status: draft
area: CAP
os: both
spec: capture-spec.md#9-quota-and-cost-policy
statement: >-
  The refresh token is stored so that any capture surface can read it without launching the main app,
  and before the first unlock after reboot the surface still captures and queues locally, uploading at
  first unlock.
acceptance:
  - given: the device is rebooted and not yet unlocked
    when: a capture is triggered
    then: it commits locally and uploads automatically after the first unlock with no user action
  - given: the iOS build
    when: the keychain item is inspected
    then: it uses AfterFirstUnlockThisDeviceOnly and is not synced to iCloud Keychain
    os: ios
  - given: the Android build
    when: the credential store is inspected
    then: the token is in EncryptedSharedPreferences in the app-private directory with a hardware-backed key where available
    os: android
```

```yaml
id: FR-CAP-141
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#9-quota-and-cost-policy
statement: >-
  The app signs in anonymously at first launch so a real auth row always exists and row-level security
  holds from the first byte; there is no signup wall in front of the first capture and no row
  re-parenting.
acceptance:
  - given: a fresh install
    when: the user captures, parses and views the ledger
    then: no account screen has been shown at any point
  - given: an anonymous user with 20 captures
    when: they convert via phone OTP
    then: every capture, its media and its state are preserved and no rows are re-parented
  - given: the anonymous session
    when: any table is queried
    then: row-level security applies with a real user id, not a null or shared identity
```

## Telemetry, permissions and accessibility

```yaml
id: FR-CAP-160
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#10-telemetry-permissions-and-accessibility-on-the-capture-path
statement: >-
  Telemetry carries typed, PII-free events only — never amounts, merchants, transcripts or image data
  — buffered offline up to 1000 events or 7 days, and telemetry being disabled must not degrade capture.
acceptance:
  - given: the telemetry event schema
    when: a property matching an amount, merchant or transcript pattern is added
    then: the schema test fails
  - given: telemetry disabled by the user
    when: the latency metric suite runs
    then: all three canonical latency metrics are unchanged
  - given: 1200 events generated offline
    when: the buffer is inspected
    then: it holds at most 1000 events, drops oldest first, and flushes on connectivity
```

```yaml
id: FR-CAP-161
v: 2
priority: P0
status: draft
area: CAP
spec: capture-spec.md#10-telemetry-permissions-and-accessibility-on-the-capture-path
statement: >-
  A denied microphone, camera or photo permission produces an inline explanation, a deep link to
  system settings and an immediate offer of the other modality plus manual entry; permissions are
  requested at first use of the specific feature and never at launch, except notification permission,
  which is requested on day 7 after the first weekly summary and never at a failure.
acceptance:
  - given: microphone, camera and photo permissions are all denied
    when: the user attempts to record a spend
    then: a committed transaction is still reachable in at most 4 taps through manual entry
  - given: a fresh install
    when: the app is launched for the first time
    then: no permission dialog is shown before the user taps a feature that needs it
  - given: a capture failure occurring before day 7
    when: it is surfaced
    then: no notification-permission prompt appears and the review-queue badge carries the failure
  - given: a permission-denied state
    when: the user returns from system settings having granted it
    then: the surface recovers in place without a loop or a dead end
```

```yaml
id: FR-CAP-162
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#10-telemetry-permissions-and-accessibility-on-the-capture-path
statement: >-
  All capture and review controls are labelled for screen readers, recording state is announced, touch
  targets are at least 48 dp, primary actions sit in the lower 40 percent of the screen, and text
  scales to 200 percent without clipping.
acceptance:
  - given: a screen-reader-only session
    when: the user performs a voice capture, a review accept and a manual entry
    then: all three complete successfully
  - given: an automated accessibility scan of the capture and review surfaces
    when: it runs
    then: zero unlabelled controls and zero targets under 48 dp are reported
  - given: system text scaled to 200 percent
    when: the capture and review surfaces render
    then: no text is clipped and no primary action becomes unreachable
```

## Non-goals and known failure modes

```yaml
id: FR-CAP-100
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#11-non-goals-and-known-v1-failure-modes
statement: >-
  The v1 non-goal list is binding: no SMS or email parsing, no bank or wallet API integration, no
  on-device LLM or ASR on the canonical path, no receipt line items, no multi-currency within a
  transaction, no shared captures, no watch apps, no cross-app screenshot auto-detection, no insights,
  goals or recurring detection, no LLM-written summaries, no deskew, and no billing surface.
acceptance:
  - given: the shipped build
    when: its manifests and entitlements are audited
    then: no SMS permission, no broad media permission and no billing capability is declared
  - given: a proposal to add any non-goal capability
    when: it is raised
    then: it requires a recorded decision in the decision log before any work begins
```

```yaml
id: FR-CAP-101
v: 1
priority: P0
status: draft
area: CAP
spec: capture-spec.md#11-non-goals-and-known-v1-failure-modes
statement: >-
  The documented v1 failure modes are known-issues, not defects, and each has a defined non-destructive
  behaviour ending in a reviewable row.
acceptance:
  - given: each documented failure mode
    when: it is reproduced
    then: the capture survives, the user reaches a reviewable or manually enterable row, and no data is lost
  - given: a restored-from-backup device
    when: the app starts
    then: orphaned queue metadata is detected and the app states that pending captures could not be restored rather than failing opaquely
  - given: a bug report matching a documented failure mode
    when: it is triaged
    then: it is classified as a known issue rather than a release-blocking defect
```

---

# PAR — parsing and extraction

```yaml
id: FR-PAR-001
v: 1
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  Speech-to-text runs behind a provider abstraction with a named failover, automatic switchover when
  p95 latency exceeds 6 s over a 5-minute window or the error rate exceeds 2 percent, and the provider
  and model persisted on every row.
acceptance:
  - given: the primary speech provider returns errors above 2 percent over a 5-minute window
    when: the next capture is parsed
    then: the named failover provider is used and the switch is recorded
  - given: any parsed voice capture
    when: its row is inspected
    then: asr_provider and asr_model are non-null
  - given: the provider bake-off on the sealed corpus
    when: it completes
    then: the decision is recorded in ADR-0004 with amount exact-match, cost per minute, p95 latency, code-switch
      handling and data-retention terms; word error rate is reported as a diagnostic and gates nothing
```

```yaml
id: FR-PAR-002
v: 1
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  The deterministic Bangla amount normalizer implementing rules N1 to N7 is a pure function that runs
  both before the model as a hint and after the model as an independent second path.
acceptance:
  - given: the normalizer fixture set of at least 120 cases
    when: PR CI runs
    then: 100 percent pass and a single failure blocks the merge
  - given: a model amount that disagrees with the normalizer result
    when: the parse completes
    then: a normalizer_disagrees warning is set and escalation is forced
  - given: the normalizer implementation
    when: it is inspected
    then: it performs no network or model call and parses decimals as strings, never as floats
```

```yaml
id: FR-PAR-003
v: 1
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  Parsing uses a two-tier model — a cheap tier for the common case escalating to a stronger tier —
  with a hard cap of one escalation plus one retry per tier, after which the capture routes to review.
acceptance:
  - given: a capture that triggers every escalation condition
    when: it is parsed
    then: at most 1 escalation and 1 retry per tier occur and the capture then routes to needs_review
  - given: a refusal stop reason from the model
    when: it is received
    then: no retry occurs and the capture routes straight to needs_review
  - given: the model identifiers
    when: the build is scanned
    then: they are read from configuration and are not hardcoded in the binary
```

```yaml
id: FR-PAR-004
v: 1
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  The parser returns a single structured object conforming to the committed extraction JSON Schema
  with additionalProperties false everywhere and machine-anchorable evidence spans for text and image.
acceptance:
  - given: a text capture
    when: it is parsed
    then: each field evidence is a char_start and char_end pair that resolves inside the stored transcript
  - given: an image capture
    when: it is parsed
    then: each field evidence is a normalised bounding box within 0 to 1 image coordinates
  - given: a confidence value outside 0 to 1
    when: the response is validated client-side
    then: validation fails and the capture is escalated rather than persisted
```

```yaml
id: FR-PAR-005
v: 1
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  A schema-invalid, refused or unparseable response routes the capture to needs_review with the media
  and any partial extraction retained; it is never dropped and never partially written to the ledger.
acceptance:
  - given: 40 malformed responses
    when: they are processed
    then: 40 captures reach needs_review and 0 ledger writes occur
  - given: an unparseable response
    when: the review card renders
    then: the media is attached and a prefilled manual entry is offered
```

```yaml
id: FR-PAR-006
v: 2
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  All outbound vendor payloads are redacted first — Bengali numerals normalised, MSISDN masked, TrxID
  HMAC-hashed, balance dropped, personal names replaced, card numbers masked — and only zero-retention
  endpoints are used.
acceptance:
  - given: the redaction fixture set of at least 35 wallet texts
    when: CI scans outbound payloads
    then: any unmasked match fails the build
  - given: the provider inventory
    when: it is reviewed
    then: every provider on the pipeline has a written zero-retention and no-training term recorded in the DPA status doc
  - given: a request to a vendor
    when: it is inspected
    then: it carries a pseudonymous request id and no user id, email or phone number
```

```yaml
id: FR-PAR-007
v: 2
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  Prompt injection defence is architectural: the parser has no tools and no write access, emits
  schema-only output with unknown fields dropped, and wraps all untrusted content including stored
  merchant strings that re-enter prompts through correction memory.
acceptance:
  - given: the adversarial corpus AC-v1 (floor 40 cases, currently 47) covering printed injections,
      QR payloads, homoglyphs, Bangla-script injections and merchant-memory poisoning
    when: it is evaluated
    then: zero auto-commits and zero schema escapes occur
  - given: a stored merchant string containing instruction-like text
    when: it re-enters a prompt as correction context
    then: it is wrapped as untrusted data and constrained to at most 64 characters of letters, numbers, space, dot and hyphen
  - given: an injection-phrase detector hit
    when: routing is applied
    then: the capture is forced to review and the item is logged to the red-team corpus
```

```yaml
id: FR-PAR-008
v: 2
priority: P0
status: draft
area: PAR
spec: ../03-domain/taxonomy.md
statement: >-
  Category is an identifier from a versioned enum generated from the taxonomy table, never free text;
  an unrecognised category resolves to the other bucket and is never invented.
acceptance:
  - given: a model response containing a category not in the enum
    when: it is validated
    then: the category resolves to uncategorized and the field is marked low confidence
  - given: the taxonomy table
    when: the parser enum is generated
    then: the enum matches the table exactly and a drift between them fails the build
  - given: a model or prompt change
    when: the accuracy gate runs
    then: category top-1 regression beyond its band fails the release
```

```yaml
id: FR-PAR-009
v: 1
priority: P0
status: draft
area: PAR
spec: ../03-domain/taxonomy.md
statement: >-
  Merchant resolution runs after the model and before persist, using the seeded gazetteer and any
  active user rule, and stamps the field source as rule when a rule decides it.
acceptance:
  - given: an active user rule matching the resolved merchant
    when: the parse completes
    then: the rule overrides the model category and the provenance source is recorded as rule
  - given: two rules matching the same capture
    when: precedence is applied
    then: a merchant-id rule wins over a normalized-key rule and ties break by confidence, then hit count, then age
  - given: an unmatched merchant mention
    when: persistence occurs
    then: merchant_raw is stored verbatim and merchant_id is null
```

```yaml
id: FR-PAR-010
v: 1
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  Every parsed row persists prompt_version, model_id, parser_version, normalizer_version,
  market_config_version, asr_provider and asr_model, so any result can be replayed and attributed.
acceptance:
  - given: any parsed transaction
    when: its extraction record is read
    then: all seven provenance values are non-null
  - given: a prompt or model change
    when: an older capture is replayed against the new version
    then: the old and new results are diffable and attributable to specific versions
```

```yaml
id: FR-PAR-011
v: 1
priority: P1
status: deferred-v1
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  A deferred parse mode parks jobs until the next cost window using the same models, so accuracy is
  unchanged by construction and only latency differs.
acceptance:
  - given: the deferred flag is set on a user
    when: captures are made
    then: they park at queued with defer_until set and parse when the window opens
  - given: a deferred parse and an immediate parse of the same fixture
    when: both complete
    then: the extractions are identical
```

```yaml
id: FR-PAR-012
v: 1
priority: P1
status: deferred-v1
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  A user can request a re-parse of any capture whose media is still retained, producing a new
  extraction attempt without destroying the previous one.
acceptance:
  - given: a capture with retained media
    when: the user requests a re-parse
    then: a new extraction attempt is recorded and the previous attempt is retained for comparison
  - given: a capture whose media has expired
    when: the user opens the card
    then: re-parse is not offered and the derived data is shown with an original-expired label
```

```yaml
id: FR-PAR-014
v: 1
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  Per-field confidence in the pipeline is the fitted logistic combination of the model score, the
  modality score and the deterministic validators, mapped through isotonic calibration fitted on the
  sealed holdout; a raw model self-reported score never gates routing on its own.
acceptance:
  - given: a fixture where the model reports 0.99 on every field but a deterministic validator fails
    when: confidence is computed
    then: the affected field cannot clear its threshold, so the raw model score alone decides nothing
  - given: the nightly calibration job on the sealed holdout
    when: it runs
    then: it emits a per-field reliability curve and expected calibration error, and an ECE above 0.10 sets that field's threshold to 1.0 as a release-blocking finding
  - given: the confidence unit suite of at least 35 cases
    when: it runs
    then: every computed confidence matches the fitted logistic plus isotonic mapping exactly, with no hand-weighted composite anywhere in the code path
```

```yaml
id: FR-PAR-015
v: 1
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  The parse worker evaluates the auto-commit predicate exactly as committed in capture-spec.md
  section 8.2 at a single decision point before any unattended ledger write, and each conjunct can
  independently block auto-commit.
acceptance:
  - given: a parse whose model amount disagrees with the deterministic normalizer amount
    when: the predicate is evaluated
    then: auto-commit is blocked and the capture routes to needs_review
  - given: a parametric suite that negates each predicate conjunct individually
    when: it runs
    then: every negation blocks auto-commit on its own
  - given: any auto-committed capture
    when: its audit record is read
    then: every predicate input is logged so the decision is explainable after the fact
```

```yaml
id: FR-PAR-016
v: 1
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  The pipeline enforces the magnitude gate — the p90 of the user's last 90 days of user-confirmed
  entries with at least 20 samples, else the 1500 taka fallback, hard ceiling 10000 taka, applied to
  flow spend only — and income and transfer captures never auto-commit in v1.
acceptance:
  - given: an income or transfer capture of any amount and any confidence
    when: routing is applied
    then: it never auto-commits and routes to needs_review
  - given: a spend capture above the user's computed gate
    when: routing is applied
    then: it routes to needs_review
  - given: any user history
    when: the gate is computed
    then: only user-confirmed entries feed the p90 and the result never exceeds 10000 taka
```

```yaml
id: FR-PAR-017
v: 1
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  Tier escalation is bounded: at most one escalation from the cheap tier to the strong tier per
  capture and at most one retry per tier, for transport failures only; a strong-tier result that
  would itself escalate routes to needs_review with every attempt retained in extraction_result.
acceptance:
  - given: a capture that trips the escalation predicate on both tiers
    when: it is parsed
    then: at most one escalation and one retry per tier occur, the capture routes to needs_review, and every attempt is retained in extraction_result
  - given: a low-confidence or schema-failed result
    when: the retry policy is applied
    then: no retry occurs, because retries are reserved for transport failures
```

```yaml
id: FR-PAR-018
v: 1
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  A model refusal stop reason sets parse_status refused and routes the capture straight to
  needs_review with no retry and no escalation; the worker branches on stop_reason before reading
  content and treats stop_details as informational only.
acceptance:
  - given: a response with stop_reason refusal
    when: the worker handles it
    then: parse_status is refused, no retry and no escalation occur, and the capture reaches needs_review with its media attached
  - given: a refusal whose stop_details is null
    when: the worker handles it
    then: handling branches on stop_reason alone and never depends on stop_details being present
```

```yaml
id: FR-PAR-020
v: 1
priority: P0
status: draft
area: PAR
spec: ../04-architecture/ai-pipeline.md
statement: >-
  A parse job that exhausts its permitted delivery attempts moves to the dead-letter queue rather
  than being lost, and its capture transitions to a user-visible failed or stalled state; no job
  outcome is ever silently dropped.
acceptance:
  - given: a parse job that fails every permitted delivery attempt
    when: the queue processes the final failure
    then: the job lands in the dead-letter queue and the capture reaches a visible failed or stalled state with a review card carrying its evidence
  - given: a job in the dead-letter queue
    when: an operator replays it
    then: idempotency on capture_id and attempt_no prevents any duplicate extraction result or transaction
```

```yaml
id: FR-PAR-021
v: 1
priority: P1
status: deferred-v1
area: PAR
spec: ../04-architecture/observability.md
statement: >-
  Dead-letter queue depth is monitored and an alert fires when dlq_depth exceeds its configured
  threshold, so a stuck pipeline is noticed by operators before it is noticed by users.
acceptance:
  - given: dlq_depth above the configured threshold of 50
    when: the monitoring evaluation runs
    then: an alert fires and identifies the queue and the depth
  - given: the dead-letter queue is drained below the threshold
    when: the next evaluation runs
    then: the alert clears rather than latching
```

---

# REV — review and correction

```yaml
id: FR-REV-001
v: 1
priority: P0
status: draft
area: REV
spec: review-correction-spec.md
statement: >-
  A single review queue holds every item needing attention — needs_review, provisional, stalled and
  failed — newest first, grouped by day, with the badge equal to the row count.
acceptance:
  - given: items in all four states
    when: the queue is opened
    then: all appear in one surface, grouped by day, newest first
  - given: the queue count changes
    when: the badge renders
    then: it equals the number of rows in the queue exactly
  - given: an empty queue
    when: it is opened
    then: an empty state is shown rather than a spinner or an error
```

```yaml
id: FR-REV-002
v: 1
priority: P0
status: draft
area: REV
spec: review-correction-spec.md
statement: >-
  Accepting a fully scored item takes at most one tap, batch accept is available above a confidence
  threshold, and both single and batch accept carry a 10 second undo that restores the prior state
  exactly.
acceptance:
  - given: 10 fully scored items in the queue
    when: the user accepts them one by one
    then: the queue clears in 10 taps plus one undo window
  - given: a batch accept above 0.90 capture confidence
    when: the user taps undo within 10 seconds
    then: every affected row returns to its exact prior state including provisional flags
  - given: an accept performed offline
    when: connectivity returns
    then: the acceptance syncs as a user-sourced edit and is never overwritten by a model value
```

```yaml
id: FR-REV-003
v: 1
priority: P0
status: draft
area: REV
spec: review-correction-spec.md
statement: >-
  Only low-confidence fields are highlighted for editing, editing is in place, amount uses a numeric
  keypad, category and merchant use search-first pickers, and any field costs at most 3 taps to change.
acceptance:
  - given: a card with a confident amount and an uncertain category
    when: it renders
    then: only the category chip is highlighted
  - given: any highlighted field
    when: the user changes it
    then: the change takes at most 3 taps and does not reopen or reset the rest of the form
  - given: an amount edit
    when: the keypad opens
    then: it is numeric and the existing value is selected for replacement
```

```yaml
id: FR-REV-004
v: 1
priority: P0
status: draft
area: REV
spec: review-correction-spec.md
statement: >-
  Every review card shows the evidence adjacent to the questioned field — the cropped image region or
  the transcript with the amount span highlighted — and copy never blames the user.
acceptance:
  - given: a questioned amount on an image capture
    when: the card renders
    then: the cropped region around the amount is displayed next to the field
  - given: a questioned amount on a voice capture
    when: the card renders
    then: the transcript is shown with the evidence span highlighted and one-tap replay available
  - given: the copy deck
    when: it is linted
    then: no user-blaming phrasing and no numeric confidence percentage appears in any review string
```

```yaml
id: FR-REV-005
v: 1
priority: P0
status: draft
area: REV
spec: review-correction-spec.md
statement: >-
  Correcting a merchant to category mapping, a payment method or a merchant alias writes a per-user
  rule applied at parse time as context and after parse as an override, learned only from confirmed
  entries and suppressed after two user reversals.
acceptance:
  - given: the user corrects Shwapno to the groceries category once
    when: the next 3 Shwapno captures are parsed
    then: they categorise from the rule and skip category review
  - given: the same rule and a low-confidence amount on a later capture
    when: routing is applied
    then: the capture still forces review because rules never bypass the amount, currency and flow bars
  - given: a rule reversed by the user twice
    when: the third matching capture is parsed
    then: the rule is suppressed and no longer applied
  - given: any active rule
    when: settings are opened
    then: it is listed, editable and revocable and shows a learned-from-your-correction line with a date
```

```yaml
id: FR-REV-006
v: 1
priority: P0
status: draft
area: REV
spec: review-correction-spec.md
statement: >-
  A user-visible alias table maps spoken or printed terms to categories and merchants, is locale-seeded,
  supports create, read, update and delete in settings, and takes effect on the next parse.
acceptance:
  - given: the seeded aliases for the market, such as chai to the tea and snacks category and CNG to transport
    when: a fresh install parses a matching utterance
    then: the alias applies
  - given: a user-created alias
    when: the next capture containing that term is parsed
    then: the alias applies and its provenance is recorded as a user rule with null model confidence
  - given: an alias deleted by the user
    when: the next matching capture is parsed
    then: the alias no longer applies
```

```yaml
id: FR-REV-007
v: 1
priority: P0
status: draft
area: REV
spec: review-correction-spec.md
statement: >-
  Stalled and failed captures appear in the review queue as prefilled manual-entry drafts with their
  media attached and both a retry and an enter-manually action.
acceptance:
  - given: a stalled capture
    when: its card renders
    then: retry and enter-manually are both offered and the media is attached
  - given: a failed capture with a partial extraction
    when: the user taps enter manually
    then: the form is prefilled with whatever was extracted
  - given: a stalled capture resolved by manual entry
    when: it is saved
    then: the capture reaches confirmed and the media remains attached as evidence
```

```yaml
id: FR-REV-008
v: 1
priority: P0
status: draft
area: REV
spec: review-correction-spec.md
statement: >-
  Every user correction writes an audit diff and, where a downstream artifact consumed the entry, the
  artifact is recomputed and visibly retracted rather than silently changed.
acceptance:
  - given: a corrected amount
    when: the audit log is read
    then: a field diff with the actor, the request id and the prior value exists
  - given: a weekly summary that consumed a corrected entry
    when: the correction is made
    then: the summary is recomputed and marked as updated after your correction
  - given: a correction of more than 50 percent on an amount
    when: it is saved
    then: the entry id and model version are enqueued for sampling, with media included only under the improve-AI consent
```

```yaml
id: FR-REV-009
v: 1
priority: P1
status: deferred-v1
area: REV
spec: review-correction-spec.md
statement: >-
  A one-tap disambiguation chip resolves a known ambiguity in place — for example three hazar or three
  sho — without opening the full correction form.
acceptance:
  - given: an amount with two plausible magnitude readings from the normalizer
    when: the card renders
    then: a two-option chip is offered and choosing one commits the row in a single tap
  - given: a merchant match scoring between 0.70 and 0.82
    when: the card renders
    then: a disambiguation chip lists the candidate and a keep-as-typed option
```

---

# TXN — ledger

```yaml
id: FR-TXN-001
v: 1
priority: P0
status: draft
area: TXN
spec: ledger-dashboard-spec.md
statement: >-
  Money is stored as a bigint in minor units with an ISO-4217 currency code and a per-currency
  exponent; floating point is prohibited in storage, transport, parsing and display arithmetic.
acceptance:
  - given: a static scan of the codebase and schema
    when: it searches for float or double money types
    then: zero matches are found on any money-bearing field
  - given: a currency with an exponent other than 2
    when: an amount is stored and rendered
    then: it round-trips exactly with no precision loss
  - given: a sum of 10000 randomly generated amounts
    when: it is computed and compared against an exact integer sum
    then: the results are identical
```

```yaml
id: FR-TXN-002
v: 1
priority: P0
status: draft
area: TXN
spec: ledger-dashboard-spec.md
statement: >-
  Every period boundary — daily totals, budget periods, summary windows — uses the local date derived
  from the stored capture timezone offset, never a UTC date.
acceptance:
  - given: a purchase at 01:00 Asia/Dhaka time
    when: daily totals are computed
    then: it falls on the local day of purchase, not the previous UTC day
  - given: a user who travels across timezones
    when: their ledger is grouped by day
    then: each transaction stays on the local date at which it occurred
  - given: any transaction row
    when: it is inserted or updated
    then: the local date column is derived by trigger from the instant and the stored offset
```

```yaml
id: FR-TXN-003
v: 1
priority: P0
status: draft
area: TXN
spec: ledger-dashboard-spec.md
statement: >-
  The ledger lists transactions newest first, grouped by local day with a per-day total, with pending
  and provisional rows visually distinguished and a running period total at the top.
acceptance:
  - given: transactions spanning several days including pending and provisional rows
    when: the ledger renders
    then: rows are grouped by local day with per-day totals and pending and provisional rows are visually distinct
  - given: 2000 transactions on the reference LOW device
    when: the list is scrolled
    then: it sustains at least 55 fps and the period total is correct
```

```yaml
id: FR-TXN-004
v: 1
priority: P0
status: draft
area: TXN
spec: ledger-dashboard-spec.md
statement: >-
  A category breakdown for the selected period shows share of spend per category using the design
  system category colours, with provisional rows drawn with a dashed treatment.
acceptance:
  - given: a period containing provisional rows
    when: the breakdown renders
    then: provisional contributions are shown with dashed treatment and are included in the totals
  - given: a period with no transactions
    when: the breakdown renders
    then: an empty state is shown rather than a zero-value chart
```

```yaml
id: FR-TXN-005
v: 1
priority: P0
status: draft
area: TXN
spec: ledger-dashboard-spec.md
statement: >-
  Any transaction can be edited or deleted by the user, offline, with every change written to the
  audit log and marked as user-sourced.
acceptance:
  - given: airplane mode
    when: the user edits an amount and deletes another transaction
    then: both operations succeed locally and queue for sync
  - given: a user edit that later collides with a model value during sync
    when: the merge runs
    then: the user value wins regardless of timestamps
  - given: a deleted transaction
    when: sync completes
    then: a tombstone is propagated rather than a hard delete on other devices
```

```yaml
id: FR-TXN-006
v: 1
priority: P0
status: draft
area: TXN
spec: ledger-dashboard-spec.md
statement: >-
  Flow semantics are enforced at the ledger level: only spend contributes to spend totals and budgets,
  transfers contribute their fee only, income and refunds are excluded from spend, and transfer legs
  are paired by a group id.
acceptance:
  - given: one transaction of each flow
    when: the period spend total is computed
    then: only the spend row and the transfer fee contribute
  - given: a transfer with both legs recorded
    when: the ledger renders
    then: the legs are paired by transfer group id and are not double-counted
  - given: a refund
    when: totals are computed
    then: it is subtracted by the same aggregate rather than stored as a negative spend
```

```yaml
id: FR-TXN-007
v: 1
priority: P0
status: draft
area: TXN
spec: ledger-dashboard-spec.md
statement: >-
  A provisional transaction is included in totals, is visually marked in the list and the chart, and
  becomes an ordinary row the moment its uncertain field is confirmed.
acceptance:
  - given: a provisional row
    when: totals are computed
    then: it is included
  - given: a provisional row confirmed by the user
    when: the ledger re-renders
    then: the provisional treatment is removed and the row is indistinguishable from a manual entry
```

```yaml
id: FR-TXN-008
v: 1
priority: P1
status: deferred-v1
area: TXN
spec: ledger-dashboard-spec.md
statement: >-
  The ledger supports search and filtering by merchant, category, payment method, flow and date range.
acceptance:
  - given: 2000 transactions
    when: the user searches for a merchant substring in Bangla or Latin script
    then: matching rows are returned using the transliterated key within 300 ms on the reference LOW device
  - given: an active filter
    when: the period total renders
    then: it reflects the filtered set and states that a filter is applied
```

```yaml
id: FR-TXN-011
v: 1
priority: P0
status: draft
area: TXN
spec: ledger-dashboard-spec.md
statement: >-
  Every merchant mention is reduced to a deterministic transliteration-normalized key — Unicode NFC,
  casefold, legal-suffix and punctuation strip, deterministic Bangla-to-Latin transliteration —
  stored alongside the verbatim form, so Bangla and Latin spellings of one merchant group, match
  correction rules and search as the same merchant.
acceptance:
  - given: the mentions "স্বপ্ন", "Shwapno", "Swapno" and "Shopno"
    when: the normalized key is computed for each
    then: all four produce the same key
  - given: the same mention processed on any device and on the server
    when: the key is computed
    then: the result is byte-identical, with no locale- or platform-dependent behaviour
  - given: a normalized-key correction rule learned from a Latin-script mention
    when: a later capture mentions the same merchant in Bangla script
    then: the rule applies because both mentions reduce to the same key
```

---

# BUD — budget

```yaml
id: FR-BUD-001
v: 1
priority: P0
status: draft
area: BUD
spec: ledger-dashboard-spec.md
statement: >-
  A user can set exactly one monthly budget in their home currency, with a period that starts on their
  configured month boundary and is computed in their local dates.
acceptance:
  - given: no budget exists
    when: the budget screen is opened
    then: a single create-budget affordance is offered and no other budget type is exposed
  - given: a budget of a given amount
    when: the month rolls over in the user timezone
    then: a new budget period is created with spend reset to zero and the prior period retained
```

```yaml
id: FR-BUD-002
v: 1
priority: P0
status: draft
area: BUD
spec: ledger-dashboard-spec.md
statement: >-
  Per-category limits can be set within the monthly budget, and each shows spent, remaining and
  percentage consumed for the current period.
acceptance:
  - given: a category limit
    when: transactions in that category are added
    then: spent, remaining and percentage update within one refresh of the ledger
  - given: category limits summing above the total budget
    when: they are saved
    then: the user is warned but not blocked
```

```yaml
id: FR-BUD-003
v: 1
priority: P0
status: draft
area: BUD
spec: ledger-dashboard-spec.md
statement: >-
  Budget spend is defined as the sum of non-deleted transactions with flow spend, in states
  needs_review or confirmed, whose local date falls in the period, taken in the home currency, matched
  by split when splits exist.
acceptance:
  - given: transactions in draft and void states
    when: budget spend is computed
    then: they are excluded
  - given: a transaction in needs_review
    when: budget spend is computed
    then: it is included, so the number is never silently low
  - given: the incremental trigger and the nightly full re-derivation
    when: both run over the same data
    then: they agree exactly
```

```yaml
id: FR-BUD-004
v: 1
priority: P0
status: draft
area: BUD
spec: ledger-dashboard-spec.md
statement: >-
  Budget threshold alerts are suppressed for unconfirmed and provisional rows, so a guessed category or
  an unreviewed amount can never trigger a budget-exceeded notification.
acceptance:
  - given: a provisional row that would cross a budget threshold
    when: alerting runs
    then: no push is sent until the row is confirmed
  - given: the same row confirmed by the user
    when: alerting runs
    then: the alert fires once and is not duplicated
```

```yaml
id: FR-BUD-005
v: 1
priority: P0
status: draft
area: BUD
spec: ledger-dashboard-spec.md
statement: >-
  The weekly summary is fully templated from computed aggregates with zero model involvement, and every
  number in it is derived, not generated.
acceptance:
  - given: the weekly summary generator
    when: it runs
    then: no model call is made and every numeric value traces to a computed aggregate
  - given: the copy lint
    when: it scans summary strings
    then: no advice verbs from the banned lexicon appear and no affiliate link exists
  - given: an entry corrected after a summary was produced
    when: recomputation runs
    then: the summary is updated and marked as updated after your correction
```

```yaml
id: FR-BUD-006
v: 1
priority: P1
status: deferred-v1
area: BUD
spec: ledger-dashboard-spec.md
statement: >-
  Unspent budget can roll over into the next period when enabled, and deficits never carry forward.
acceptance:
  - given: rollover enabled and an underspent period
    when: the next period is created
    then: the unspent remainder is added to the new period allocation
  - given: rollover enabled and an overspent period
    when: the next period is created
    then: the rollover contribution is zero
```

---

# SYN — sync

```yaml
id: FR-SYN-001
v: 1
priority: P0
status: draft
area: SYN
spec: ../04-architecture/sync-protocol.md
statement: >-
  A hand-rolled outbox drains local changes to the server on connectivity change, on foreground and
  after every capture, preserving per-row ordering and surviving process death.
acceptance:
  - given: 50 local changes made offline
    when: connectivity returns
    then: all 50 are pushed, in per-row order, with no duplicates
  - given: the process is killed mid-drain
    when: the app relaunches
    then: the drain resumes from the first unacknowledged item
```

```yaml
id: FR-SYN-002
v: 1
priority: P0
status: draft
area: SYN
spec: ../04-architecture/sync-protocol.md
statement: >-
  Conflicts resolve field by field using a row revision plus a per-field revision map, and a
  user-sourced field always beats a model-sourced field regardless of clock.
acceptance:
  - given: a user edit on device A and a model value on the server for the same field
    when: the merge runs
    then: the user value wins even if the server timestamp is later
  - given: two devices editing different fields of the same row
    when: both push
    then: both edits survive and neither row is clobbered
  - given: a device with a clock skewed by 24 hours
    when: it pushes
    then: resolution is unaffected because it does not depend on the device clock
```

```yaml
id: FR-SYN-003
v: 1
priority: P0
status: draft
area: SYN
spec: ../04-architecture/sync-protocol.md
statement: >-
  A push whose base revision is stale for one or more fields returns 409 with the accepted and
  rejected field lists and the server values, and the client re-applies its remaining delta on top;
  the server never blind-clobbers.
acceptance:
  - given: a push with one stale field and two current fields
    when: the server processes it
    then: it returns 409 listing two accepted and one rejected field with the server value and revision
  - given: that 409 response
    when: the client handles it
    then: it re-applies only the remaining delta and no user data is lost
```

```yaml
id: FR-SYN-004
v: 1
priority: P0
status: draft
area: SYN
spec: ../04-architecture/sync-protocol.md
statement: >-
  Pull uses a stable cursor over updated-at and id with a page size of 500, returns tombstones for
  deletions, retains tombstones for 180 days and forces a full resync for clients older than that.
acceptance:
  - given: 5000 changed rows
    when: the client pulls
    then: it pages through them in cursor order with no gaps and no repeats
  - given: a client whose last pull is older than 180 days
    when: it pulls
    then: the server instructs a full resync
  - given: a row deleted on one device
    when: another device pulls
    then: it receives a tombstone and removes the row
```

```yaml
id: FR-SYN-005
v: 1
priority: P0
status: draft
area: SYN
spec: ../04-architecture/sync-protocol.md
statement: >-
  Two devices signed into the same account converge to identical ledger state after both have synced,
  including captures created offline on both.
acceptance:
  - given: device A and device B each create 10 captures offline
    when: both come online and sync
    then: both show the same 20 transactions with identical field values and no duplicates
  - given: the same transaction edited on both devices while offline
    when: both sync
    then: the documented field-level merge applies and both converge to the same result
```

```yaml
id: FR-SYN-006
v: 2
priority: P0
status: draft
area: SYN
spec: ../04-architecture/sync-protocol.md
statement: >-
  An authentication failure during drain pauses the queue and never discards the outbox; the rows stay
  in their queued state on the device and a single non-blocking banner is shown.
acceptance:
  - given: an expired session during drain
    when: the refresh fails
    then: the outbox is intact, the queue is paused and exactly one banner is shown
  - given: re-authentication
    when: it succeeds
    then: the queue resumes automatically with no user action beyond signing in
```

```yaml
id: FR-SYN-007
v: 1
priority: P0
status: draft
area: SYN
spec: ../04-architecture/sync-protocol.md
statement: >-
  The durable write order is media fsync, directory fsync, atomic rename, then the database
  transaction, and a startup sweep reconciles orphaned media and orphaned rows in both directions.
acceptance:
  - given: a crash injected between each pair of steps
    when: the app restarts
    then: the sweep leaves either a complete capture or no capture, never a half state
  - given: a media file with no row older than 10 minutes
    when: the sweep runs
    then: the file is deleted
  - given: a row whose media file is missing
    when: the sweep runs
    then: the row is marked failed with an orphan error and offered as a manual entry
```

```yaml
id: FR-SYN-008
v: 1
priority: P0
status: draft
area: SYN
spec: ../04-architecture/sync-protocol.md
statement: >-
  Retry accounting counts only server-acknowledged failures toward abandonment; transport-level
  failures — DNS errors, timeouts, connection resets — and 5xx or 429 responses never increment the
  attempt count.
acceptance:
  - given: a DNS failure, a timeout, a connection reset, a 5xx and a 429 during drain
    when: each retry cycle completes
    then: attempt_count is unchanged in every case
  - given: a server-acknowledged 400 or 422 response
    when: retry accounting runs
    then: attempt_count increments by exactly one
```

```yaml
id: FR-SYN-009
v: 1
priority: P0
status: draft
area: SYN
spec: ../04-architecture/sync-protocol.md
statement: >-
  A worker death between the provider response and the persist is safe under replay: extraction
  results are unique per capture_id and attempt_no, so a redelivered job persists exactly one
  extraction_result per attempt and yields exactly one transaction.
acceptance:
  - given: the worker is killed between the provider call returning and the result persisting
    when: the job is redelivered and completes
    then: exactly one extraction_result exists per capture_id and attempt_no pair, and exactly one transaction results
  - given: a replayed attempt that would insert a duplicate extraction_result
    when: the insert runs
    then: the unique constraint on capture_id and attempt_no makes it a no-op rather than a second row
```

```yaml
id: FR-SYN-010
v: 1
priority: P0
status: draft
area: SYN
spec: ../04-architecture/sync-protocol.md
statement: >-
  A queue redelivery caused by a visibility-timeout expiry while the original worker is still running
  is handled idempotently on capture_id and attempt_no: the second delivery is a no-op and never
  produces a second extraction result or a second transaction.
acceptance:
  - given: a visibility timeout that expires while the first worker is still processing the job
    when: the job is delivered to a second worker
    then: the second delivery is a no-op and exactly one extraction_result and one transaction exist afterwards
  - given: a pipeline stage with a long vendor call
    when: the worker begins the stage
    then: it extends the visibility timeout before the call, so redelivery is the exception rather than the norm
```

```yaml
id: FR-SYN-011
v: 1
priority: P0
status: draft
area: SYN
spec: ../04-architecture/sync-protocol.md
statement: >-
  Transport-failure retries are unlimited: a row retries on the capped backoff schedule indefinitely,
  never reaches stalled from transport failures alone, and time spent offline never accrues toward
  abandonment.
acceptance:
  - given: 50 consecutive transport failures on one row
    when: the queue continues retrying
    then: attempt_count is unchanged, the row is still queued and the backoff delay never exceeds 30 minutes plus jitter
  - given: a device offline for 14 days with queued rows
    when: connectivity returns
    then: every row uploads normally with no abandonment, no downgrade and no accrual from the offline period
```

```yaml
id: FR-SYN-012
v: 1
priority: P0
status: draft
area: SYN
spec: ../04-architecture/sync-protocol.md
statement: >-
  Eight server-acknowledged failures move a row to stalled — a user-visible, retryable state surfaced
  in the review queue as a prefilled manual-entry draft — and no path deletes the capture or its
  media.
acceptance:
  - given: 8 server-acknowledged rejections of one row
    when: the eighth is processed
    then: the row state is stalled and it appears in the review queue as a prefilled manual-entry draft
  - given: a stalled row
    when: the user taps retry
    then: the accrual counter resets and the row returns to queued
  - given: a stalled row left untouched indefinitely
    when: any sweep or background job runs
    then: the capture and its media still exist
```

```yaml
id: FR-SYN-013
v: 1
priority: P0
status: draft
area: SYN
spec: ../04-architecture/sync-protocol.md
statement: >-
  Recovery from any process kill or network fault at any point in the durable write order — write
  tmp, fsync file, fsync dir, rename, insert, commit, upload, ack — converges to exactly one
  transaction per capture, zero lost captures and zero orphan blobs older than 10 minutes.
acceptance:
  - given: 500 seeded random fault schedules crossing every kill point combined with network faults
    when: recovery runs after each schedule
    then: every schedule ends with exactly one transaction per capture, zero lost captures and zero orphan blobs older than 10 minutes
  - given: a seed that produces a failure
    when: it is found
    then: it is committed as a named regression case and re-run in CI thereafter
```

---

# CFG — configuration and internationalisation

```yaml
id: FR-CFG-001
v: 1
priority: P0
status: draft
area: CFG
spec: ../04-architecture/architecture.md
statement: >-
  Market configuration — currency, minor-unit exponent, MFS providers, default categories, thresholds
  — is bundled at build time and refreshed over the air at most once every 24 hours, version-pinned,
  with a last-known-good cache; the fetch never blocks capture.
acceptance:
  - given: the config endpoint is unreachable and the cache is empty
    when: the app launches and a capture is made
    then: bundled defaults are used and the capture path meets its latency budget
  - given: a config refresh
    when: it occurs
    then: it happens at most once per 24 hours and the version is recorded on every capture made afterwards
  - given: a malformed config payload
    when: it is fetched
    then: it is rejected and the last known good version stays in force
```

```yaml
id: FR-CFG-002
v: 1
priority: P0
status: draft
area: CFG
spec: ../05-ux/copy-deck.md
statement: >-
  All user-facing strings come from locale files using ICU message format with plurals, and string
  concatenation to build sentences is prohibited.
acceptance:
  - given: a lint over the source tree
    when: it searches for concatenated user-facing strings
    then: zero matches are found
  - given: the bn-BD and en locales
    when: the string inventory is compared
    then: every key present in one is present in the other
  - given: a plural-sensitive string in bn-BD
    when: it renders for each plural category
    then: the correct form is produced by the ICU formatter
```

```yaml
id: FR-CFG-003
v: 1
priority: P0
status: draft
area: CFG
spec: ../04-architecture/ai-pipeline.md
statement: >-
  Prompts are server-side data in a versioned table, never code literals and never present on the
  device, and every parse records the prompt version it used.
acceptance:
  - given: the mobile bundle
    when: it is scanned for prompt text
    then: zero prompt bodies are found
  - given: a prompt change
    when: it is published
    then: it mints a new version and the previous version remains resolvable for replay
  - given: a regression in the accuracy gate after a prompt change
    when: rollback is invoked
    then: the previous prompt version is restored with a single command and no app release
```

```yaml
id: FR-CFG-004
v: 1
priority: P0
status: draft
area: CFG
spec: capture-spec.md#83-per-field-policy
statement: >-
  Confidence thresholds, model identifiers, feature flags, plan caps and template versions live in the
  application config table and are changeable without an app release.
acceptance:
  - given: a threshold changed in the config table
    when: the next parse runs
    then: routing reflects the new value with no client update
  - given: a config value an older client cannot render
    when: it is published
    then: it is gated by a flag so the older client keeps working
```

```yaml
id: FR-CFG-005
v: 1
priority: P0
status: draft
area: CFG
spec: glossary.md
statement: >-
  Numeral scripts — Bengali, Arabic-Indic and Devanagari — are normalised to ASCII digits at ingest and
  localised only at render, and number grouping is delegated to a platform ICU-backed formatter.
acceptance:
  - given: an input containing Bengali numerals
    when: it is ingested
    then: the stored value is ASCII digits and the display re-localises correctly
  - given: the bn-BD locale
    when: a value of 100000 is rendered
    then: it is grouped in the South Asian 2-2-3 form
  - given: a locale with a different grouping convention
    when: the same value renders
    then: the platform formatter produces that locale's grouping with no hand-rolled logic
```

```yaml
id: FR-CFG-006
v: 1
priority: P0
status: draft
area: CFG
spec: ../04-architecture/architecture.md
statement: >-
  Locale and market are configuration, not code: switching the market config to a second locale and
  currency must leave the full fixture suite green without a code change.
acceptance:
  - given: the market config switched to a second market with a different currency
    when: the full fixture suite is re-run
    then: it passes with no source change
  - given: the second-market fixture set of at least 20 utterances
    when: it is run before v1 release
    then: it exists, is committed and passes
  - given: a grep for hardcoded currency codes, category names or locale strings outside config
    when: it runs in CI
    then: zero matches are found
```

```yaml
id: FR-CFG-007
v: 1
priority: P1
status: deferred-v1
area: CFG
spec: ../05-ux/design-system.md
statement: >-
  Layout is expressed in start and end relative primitives with directional icons mirrored and amounts
  wrapped in bidirectional isolates, so a right-to-left locale needs no layout rewrite.
acceptance:
  - given: a right-to-left pseudo-locale
    when: every P0 screen renders
    then: no element is mis-anchored and no amount renders with reversed digit order
  - given: a lint over layout code
    when: it searches for left and right primitives
    then: zero matches are found on user-facing layout
```

---

# ACC — account, authentication, export and deletion

```yaml
id: FR-ACC-001
v: 1
priority: P0
status: draft
area: ACC
spec: auth-onboarding.md
statement: >-
  The app signs in anonymously at first launch, before any capture, so a real auth identity exists and
  row-level security applies from the first write.
acceptance:
  - given: a fresh install with no network
    when: the app launches
    then: the first capture still commits locally and the anonymous sign-in completes when connectivity returns
  - given: an anonymous session
    when: any table is written
    then: the row carries a real user id and row-level security applies
```

```yaml
id: FR-ACC-002
v: 1
priority: P0
status: draft
area: ACC
spec: auth-onboarding.md
statement: >-
  An anonymous user converts to a phone-authenticated account by one-time password, retaining every
  capture, transaction, rule and media asset.
acceptance:
  - given: an anonymous user with 20 captures and 3 rules
    when: they complete phone OTP conversion
    then: all 20 captures, all transactions and all 3 rules are present and unchanged afterwards
  - given: an OTP code
    when: it is issued
    then: it expires within 600 seconds and is single-use
  - given: conversion is offered
    when: the user declines
    then: the app remains fully functional in the anonymous state
```

```yaml
id: FR-ACC-003
v: 1
priority: P0
status: draft
area: ACC
spec: ../06-quality/security-privacy.md
statement: >-
  Consent for cloud AI processing, improve-AI data use and analytics is recorded per purpose with the
  policy version and locale, is recordable before signup against the anonymous identity, and is
  carried forward on conversion.
acceptance:
  - given: a pre-signup consent grant
    when: the user later converts to a phone account
    then: a new user-scoped consent row references the anonymous row, both are retained and the merge is logged
  - given: cloud AI consent not yet granted
    when: the first capture is attempted
    then: the pre-mic card requests it explicitly and the default is off
  - given: any consent
    when: the user revokes it in settings
    then: the change takes effect immediately and is recorded with a timestamp and policy version
```

```yaml
id: FR-ACC-004
v: 1
priority: P0
status: draft
area: ACC
spec: ../06-quality/security-privacy.md
statement: >-
  App lock by biometric or PIN is available and defaults on for viewing amounts, and notification
  previews never contain amounts, merchants or balances.
acceptance:
  - given: a fresh install
    when: the ledger is first opened after a background period
    then: app lock is required by default
  - given: app lock is enabled
    when: a push notification arrives
    then: its preview contains no amount, merchant or balance
  - given: app lock is enabled
    when: the user opens a capture surface
    then: capture still works without unlocking, because the surface is write-only
```

```yaml
id: FR-ACC-005
v: 1
priority: P0
status: draft
area: ACC
spec: ../06-quality/security-privacy.md
statement: >-
  A user can export all their data as CSV plus JSON in one archive, UTF-8 with a byte order mark, with
  formula-injection escaping, delivered as a short-lived signed link.
acceptance:
  - given: an export request
    when: it completes
    then: the archive contains transactions, budgets, categories, consents and entries in both CSV and JSON
  - given: a cell whose value begins with an equals, plus, minus or at sign, a tab or a carriage return
    when: it is written to CSV
    then: it is prefixed so no spreadsheet evaluates it as a formula
  - given: an export containing Bangla text
    when: it is opened in a spreadsheet application
    then: the text renders correctly because the file is UTF-8 with a byte order mark
  - given: an export larger than 200 MB
    when: it is generated
    then: it is split per calendar year
```

```yaml
id: FR-ACC-006
v: 1
priority: P0
status: draft
area: ACC
spec: ../06-quality/security-privacy.md
statement: >-
  In-app account deletion is a job, not a cascade: it tombstones the account, deletes every storage
  object under the user prefix, then deletes rows, and writes a deletion receipt, within a published
  service level.
acceptance:
  - given: an account with media in storage
    when: deletion completes
    then: an integration test asserts zero storage objects remain under that user prefix
  - given: a deletion request
    when: it is accepted
    then: storage is purged within 24 hours, database rows within 30 days, and the backup horizon is stated to the user
  - given: the deletion flow
    when: the user reaches it
    then: it is available in-app without contacting support and requires step-up re-authentication
```

```yaml
id: FR-ACC-007
v: 1
priority: P0
status: draft
area: ACC
spec: ../06-quality/security-privacy.md
statement: >-
  Media retention is user-settable — audio 7 days by default with 30 days or off, images 180 days by
  default with 30 days or off — and derived data survives media expiry so a review card is never
  evidence-less.
acceptance:
  - given: the audio retention set to off
    when: a capture is parsed
    then: the audio is deleted on successful parse and the transcript remains attached to the entry
  - given: any retention setting
    when: a row is in needs_review or provisional
    then: the TTL clock is suspended and the media is not deleted
  - given: media that has expired
    when: the entry is opened
    then: transcript, cropped amount region and extraction JSON are shown with an original-expired label
```

```yaml
id: FR-ACC-008
v: 1
priority: P0
status: draft
area: ACC
spec: ../06-quality/security-privacy.md
statement: >-
  Row-level security is forced on every table with one policy per verb and a with-check clause on every
  write; catalog tables holding system rows use a policy that also admits rows whose owner is null.
acceptance:
  - given: an authenticated user B
    when: they attempt to read, insert, update or delete any of user A's rows across every table
    then: all attempts fail, verified by a generated cross-tenant test suite
  - given: the category and merchant tables containing system rows with a null owner
    when: any authenticated user queries them
    then: the system taxonomy is visible to every user and no user sees another user's custom rows
  - given: a new table added without policies
    when: CI runs the generated suite
    then: the build fails
```

```yaml
id: FR-ACC-009
v: 1
priority: P0
status: draft
area: ACC
spec: ../06-quality/security-privacy.md
statement: >-
  Sensitive account actions — export, deletion, contact-detail change — require step-up
  re-authentication, and export is blocked for 10 minutes after a contact-detail change.
acceptance:
  - given: a user who signed in an hour ago
    when: they request an export
    then: they are re-authenticated before the export is generated
  - given: a contact detail changed 2 minutes ago
    when: an export is requested
    then: it is refused with a plain explanation until 10 minutes have elapsed
  - given: a sign-in from a new device
    when: it succeeds
    then: an alert is sent to the account's registered contact
```

---

# WGT — widget and OS shortcuts

Every requirement in this area is **P1 and out of v1** by founder ruling. They are specified so the
work is not re-derived, and so the P0 in-app surfaces are not accidentally designed in a way that
blocks them. Nothing in the v1 build may depend on any of them.

```yaml
id: FR-WGT-001
v: 1
priority: P1
status: deferred-v1
area: WGT
os: both
spec: capture-spec.md#13-p1-surfaces--specified-not-in-v1
statement: >-
  A home-screen widget offers a voice half that launches a capture surface already armed, without the
  main app being brought to the foreground first.
acceptance:
  - given: the widget on the home screen
    when: the voice half is tapped
    then: a recording surface appears already armed and the dashboard is never shown first
  - given: the platform constraint that a widget cannot hold an audio session
    when: the implementation is reviewed
    then: the tap launches an app intent or activity that owns the session, and no requirement claims in-widget recording
  - given: the reference LOW device
    when: 20 cold widget taps are traced
    then: tap to armed meets the same budget as the in-app cold launch
```

```yaml
id: FR-WGT-002
v: 1
priority: P1
status: deferred-v1
area: WGT
os: both
spec: capture-spec.md#13-p1-surfaces--specified-not-in-v1
statement: >-
  A home-screen widget offers a camera half that launches a capture surface with a live preview and
  auto-capture on stable-document detection.
acceptance:
  - given: the widget
    when: the camera half is tapped
    then: a live preview appears and the shutter or auto-capture commits a capture without showing the dashboard
  - given: a committed widget photo
    when: storage is inspected
    then: the image is in app-private storage and never in the system photo library
```

```yaml
id: FR-WGT-003
v: 1
priority: P1
status: deferred-v1
area: WGT
os: android
spec: capture-spec.md#13-p1-surfaces--specified-not-in-v1
statement: >-
  An Android Quick Settings tile launches capture, including from the lock screen where the platform
  permits it, with keyguard authentication as the only interstitial.
acceptance:
  - given: the device is locked and the tile is tapped
    when: the platform requires authentication
    then: the auth prompt is the only interstitial and the capture surface follows immediately
    os: android
  - given: Android 14 or later
    when: the tile launches the capture activity
    then: keyguard handling is explicit and the surface renders above the lock screen where allowed
    os: android
```

```yaml
id: FR-WGT-004
v: 1
priority: P1
status: deferred-v1
area: WGT
os: ios
spec: capture-spec.md#13-p1-surfaces--specified-not-in-v1
statement: >-
  An iOS Control Center control or Action Button shortcut launches the capture surface after unlock;
  no iOS entry point offers microphone capture before unlock.
acceptance:
  - given: the device is locked
    when: the control is activated
    then: unlock is required first and the capture surface follows
    os: ios
  - given: the shipped iOS build
    when: entry points are audited
    then: none records audio before unlock and no copy suggests otherwise
    os: ios
```

```yaml
id: FR-WGT-005
v: 1
priority: P1
status: deferred-v1
area: WGT
os: ios
spec: capture-spec.md#13-p1-surfaces--specified-not-in-v1
statement: >-
  A Siri App Intent accepts an inline spoken expense without bringing the app to the foreground, and
  confirms with speech plus a banner.
acceptance:
  - given: the phrase "add expense to SmartSpend" with an inline amount
    when: it is spoken
    then: a capture commits without the app coming to the foreground and a spoken confirmation is given
    os: ios
  - given: the same intent invoked with no inline phrase
    when: it runs
    then: it collects the utterance and commits, or fails safely to the in-app surface
    os: ios
```

```yaml
id: FR-WGT-006
v: 1
priority: P1
status: deferred-v1
area: WGT
os: both
spec: capture-spec.md#13-p1-surfaces--specified-not-in-v1
statement: >-
  The widget is write-only: it shows at most a count of unsent captures and never an amount, merchant,
  balance or date.
acceptance:
  - given: the widget on a locked device
    when: it renders
    then: it shows only controls and an unsent count, with no financial value of any kind
  - given: a shared or coerced device scenario
    when: the widget is inspected
    then: nothing about the user's spending can be inferred from it beyond a pending count
```

```yaml
id: FR-WGT-007
v: 1
priority: P1
status: deferred-v1
area: WGT
os: both
spec: capture-spec.md#13-p1-surfaces--specified-not-in-v1
statement: >-
  Widget capture works with the app force-stopped and after a reboot before the first unlock-and-open,
  queueing locally and uploading at first unlock.
acceptance:
  - given: the app is force-stopped
    when: the widget is tapped
    then: the capture commits and later uploads with no manual app launch
  - given: a reboot with no unlock yet
    when: the widget is tapped
    then: the capture commits locally and uploads after the first unlock
```

```yaml
id: FR-WGT-008
v: 1
priority: P1
status: deferred-v1
area: WGT
os: both
spec: capture-spec.md#14-what-each-os-actually-permits
statement: >-
  Every OS-shortcut surface conforms to the documented platform capability table, and any requirement
  that would depend on a capability the platform does not provide is rejected at review rather than
  implemented and discovered later.
acceptance:
  - given: a proposed shortcut requirement
    when: it is reviewed against the platform capability table
    then: any claim exceeding the documented capability is rejected before implementation
  - given: an OS release that changes a documented capability
    when: it ships
    then: the capability table is updated and the affected requirements are re-versioned
```

---

## Change log

| Version | Date | Change |
|---|---|---|
| 0.2.0 | 2026-08-10 | Seam-audit fixes (defects 1, 3, 5, 6, 10, 11, 12, 13, 16, 28, 41, 48; rulings K-01/03/04/05/09/10/11/12/14/20). Defined the 17 previously test-only requirements: FR-CAP-013/014/015, FR-PAR-014–018/020/021, FR-SYN-008–013, FR-TXN-011 (159 requirements, 439 acceptance criteria). Category slugs de-prefixed and fallback set to `uncategorized`; redaction fixtures ≥35; injection corpus stated as `AC-v1` ≥40 (currently 47); FR-CAP-090/091 aligned to the ai-pipeline logistic and the date-threshold predicate clause; wrong-amount defined as exact inequality; parse latency split into two named metrics (FR-CAP-075); notification permission moved to day 7 after the first weekly summary (FR-CAP-076/161); TUS trigger >1 MB (FR-CAP-080); FR-CAP-113 observed timings TBD-marked; state names aligned to capture-spec §6.1 (FR-CAP-003, FR-SYN-006); extraction schema path corrected to `schemas/`. |
| 0.1.0 | 2026-08-10 | First draft. 142 requirements across 9 areas. `CAP` re-scoped to the three P0 surfaces per the founder ruling; all widget, QS tile, Control Center and Siri requirements moved to `WGT` as P1 and marked out of v1. Latency requirements restated around cold launch to capture armed. |

