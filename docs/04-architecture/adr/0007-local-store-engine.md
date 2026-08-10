---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 3-architecture
---

# ADR-0007 — Local store engine

| | |
|---|---|
| **Status** | **Proposed** |
| Deciders | founder |
| Related | [ADR-0002](./0002-hybrid-offline-capture.md), [ADR-0003](./0003-mobile-stack.md), [ADR-0006](./0006-sync-and-conflict-model.md) |

## Context

The device is the first and, for a while, the only home of a user's financial record. The local store
must:

- Commit a capture durably in **≤150 ms p95 on a 2 GB device**, including the filesystem work that
  precedes it.
- Survive a process kill or a reboot at any instruction with no partial state.
- Hold financial data **encrypted at rest**, because device loss and shared household devices are
  both normal in the target market.
- Serve the ledger, the review queue and budget aggregates **entirely from local data** — the app must
  be fully usable offline, not merely capable of queueing.
- Support a hand-rolled outbox with the `rev`/`field_rev` semantics of ADR-0006.
- Later (P1) be readable and writable from a widget process, which on both platforms is a **separate
  process** from the app.

## Options considered

| Option | For | Against |
|---|---|---|
| **SQLite + SQLCipher, WAL, hand-rolled outbox** | Relational queries for ledger and budget aggregates; transactional multi-row commits; page-level encryption with a hardware-backed key; WAL supports one writer with concurrent readers; the same engine under every candidate mobile stack, so it does not pre-judge ADR-0003 | A native dependency in every stack; key management must be done correctly; multi-process access needs care |
| **Plain SQLite + application-layer field encryption** | No native crypto dependency | Encrypting individual columns leaves indexes, WAL frames and query plans in the clear; makes range queries on amounts and dates impossible; more code and worse security |
| **Realm / MMKV / key-value store** | Fast writes, simple API | No relational queries — budget aggregation and the ledger become application-side scans; weaker story for the field-level merge; MMKV is not a database |
| **WatermelonDB / PowerSync / ElectricSQL** | Sync comes in the box | The merge policy is the product decision (ADR-0006) and would be delegated to a vendor; adds a runtime on the capture path, which the settled constraints forbid; harder to reason about durability at the `fsync` level |
| **Files-on-disk queue (JSON per capture)** | Trivially durable, no dependency | No queries, no transactions across the capture row and the outbox row, no ledger. Would need a database beside it within a week |

## Decision

**Encrypted SQLite (SQLCipher) with WAL, plus a hand-rolled outbox. No ORM sync engine.**

1. **SQLCipher** with a 256-bit key stored in the platform keystore:
   - iOS Keychain with `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`
   - Android Keystore / StrongBox where available

   `ThisDeviceOnly` blocks iCloud Keychain propagation and costs nothing. `AfterFirstUnlock` rather
   than `WhenUnlocked` is required so a background drain can run while the device is locked; the
   accepted tradeoff is that a warm-locked stolen device is not protected by the DB key alone, which
   is why app lock (biometric/PIN, default on) is a separate control.
2. **WAL mode**, with one writer and concurrent readers. The ledger reads while the drain writes.
3. **The durability write order is part of this decision**, not an implementation detail: media
   `fsync`ed and atomically renamed *before* the row is inserted, and the row committed *before* the
   user is acknowledged. See [`../sync-protocol.md`](../sync-protocol.md) §3.
4. **Hand-rolled outbox** with the shapes in `sync-protocol.md` §2. No sync library.
5. **Backups exclude the queue and media directories** (`allowBackup=false` /
   `dataExtractionRules` on Android, `isExcludedFromBackup` on iOS). A restored device has no pending
   captures and says so once, rather than restoring a half-state.
6. **Multi-process access is designed for now, implemented at P1.** When the widget lands it shares an
   App Group container (iOS) with the DB key in a Keychain access group, or a `ContentProvider` over
   the same DB (Android). Multi-process SQLite writes without WAL and a provider are a corruption
   hazard, so the constraint is recorded before the code exists.

Stack binding is deliberately deferred: `op-sqlite` + SQLCipher if RN, `sqflite_sqlcipher`/drift if
Flutter, SQLCipher directly if native. The requirement is stack-neutral so this ADR does not
pre-decide ADR-0003.

## Consequences

**Positive**

- One transaction covers the capture row and its outbox rows, so a capture is never enqueued without
  existing and never exists without being enqueued.
- The ledger, review queue and budget aggregates are all SQL over local data — the app is fully
  functional offline, not merely capable of queueing.
- Encryption is page-level, so indexes and WAL frames are covered, not just column values.
- The engine choice does not constrain ADR-0003.

**Negative / accepted**

- A native dependency under every stack, including the key-storage flags, which must be asserted in
  tests rather than assumed.
- The `fsync(dir)` primitive is not exposed by RN's or Flutter's filesystem APIs, so a small native
  module is required under those stacks (recorded in ADR-0003 §3).
- Key loss means data loss for anything not yet synced. Accepted — the alternative is a recoverable
  key, which means a key we can be compelled to produce.
- SQLCipher adds binary size and a small per-page CPU cost, both of which land on the 150 ms budget
  on the LOW device and are measured by SPK-4.

**Neutral**

- Schema migrations on device are forward-only and versioned alongside the server migrations, but the
  two are independent — the local schema is a cache plus an outbox, not a mirror.

## Evidence needed

| # | Evidence | When |
|---|---|---|
| E1 | Tap → durable local write ≤150 ms p95 on LOW, **including both fsyncs on a cold page cache** | SPK-4 |
| E2 | Process kill at each step of the write order leaves either a complete capture or a cleanable orphan | M1 |
| E3 | Keychain / Keystore flags asserted in an integration test — `AfterFirstUnlockThisDeviceOnly`, non-syncable, hardware-backed where available | M1 |
| E4 | Backup exclusion verified: a restored device shows the "couldn't be restored" state and does not brick | M2 |
| E5 | Ledger query p95 at 10 000 local transactions on LOW | M2 |
| E6 | (P1) Widget process reads and writes the shared DB without corruption across 100 alternating writes | P1 |
