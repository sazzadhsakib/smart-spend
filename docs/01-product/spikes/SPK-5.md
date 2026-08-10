---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: spikes
---

# SPK-5 — Offline queue drain on 2G and other hostile networks

| Field | Value |
|---|---|
| **ID** | SPK-5 |
| **Owner** | Eng lead (mobile hat), with Backend for the server-side assertions |
| **Due** | **2026-09-10** |
| **Status** | not started — needs the stack chosen by [SPK-4](./SPK-4.md) |
| **Blocks** | The reliability NFRs; M1 exit criterion 6 |
| **Tests** | [A-025](../assumptions.md) (the queue drains reliably on real BD networks) |
| **Mitigates** | [R-015](../risk-register.md), [R-017](../risk-register.md), [R-018](../risk-register.md), [R-033](../risk-register.md), [R-035](../risk-register.md) |

## 1. Hypothesis

The outbox drains **without loss, duplication or corruption** on 2G/EDGE-class links, high-latency
links, lossy links and captive portals, and recovers correctly from process death, device reboot and
clock skew — while never blocking, delaying or failing a capture.

This is the spike that tests the one invariant that outranks everything else in the product:
**capture never fails, and no capture is ever silently lost.** A failure here is not a performance
finding; it is the product not working.

## 2. Method

1. **Shape the network deliberately**, using a controllable proxy or link shaper, and cross-check the
   headline conditions on a real 2G/EDGE cell where one is reachable. A shaped link that behaves too
   politely is the usual reason this class of bug survives to production.
2. **Queue a backlog first, then open the tap.** Capture with the network fully unavailable, confirm
   every row is durable locally, then enable each condition and observe the drain. Captures continue
   throughout the drain — a queue that only drains when idle is not the real workload.
3. **Assert on the response signature, never on a status code alone.** A captive portal returning a
   302 to a login page must **never** be recorded as a successful upload. This is the single most
   common false-success in this class of system and it silently destroys user data.
4. **Verify durability at both ends.** Every media object gets a checksum computed on device before
   upload and verified after download; a mismatch is a failure, not a retry.
5. **Verify idempotency under retry.** UUIDv7 is minted on device before any network call; the server
   enforces a unique index on the dedupe key, and a separate unique constraint on
   `(user_id, wallet, trxid)` for re-shared wallet screenshots. Force duplicate deliveries by
   killing the app after the request leaves and before the response lands.
6. **Verify the retry policy exactly as specified**, because "retries with backoff" hides two
   different rules:
   - transport failures retry **without limit** and **do not accrue** toward abandonment;
   - **8 server-acknowledged failures** move the row to `stalled`, and it appears in the review queue
     as a prefilled manual-entry draft — never deleted, never hidden;
   - backoff is 5 s doubling, capped at 30 min, with ±20% jitter — verify the jitter is actually
     applied, because unjittered backoff produces synchronised retry storms that show up as cost in
     [SPK-3](./SPK-3.md).
7. **Verify reboot recovery without `BOOT_COMPLETED`.** Reboot the device, do not open the app, then
   open it. The drain must begin promptly on foreground. Repeat by triggering a capture directly.
   Nothing may depend on a broadcast that OEM battery managers routinely suppress.
8. **Verify clock skew tolerance.** Set the device clock ±24 h and confirm ordering, conflict
   resolution and the `occurred_local_date` derivation all remain correct. Conflict resolution is
   field-level with **user-source beating model-source regardless of clock** — a skewed device must
   not be able to clobber a user's correction.
9. **Verify the storage-full and low-storage paths.** Capture must still succeed or fail loudly with
   a user-visible message; it must never appear to succeed and then lose the row.
10. **Watch the battery and wake-lock behaviour.** A drain that holds a wake lock after finishing is
    a battery-drain bug report and, on some OEM skins, an app-kill trigger.

## 3. Sample size

**12 conditions × 50 queued captures each = 600 upload attempts**, mixed 30 audio / 20 image per
condition, plus a **200-capture soak over 24 hours** on the EDGE profile with intermittent
connectivity.

| # | Condition |
|---|---|
| 1 | Airplane mode throughout (capture-only; queue must persist) |
| 2 | EDGE profile, ~40 kbps up/down |
| 3 | High latency, RTT 500 ms |
| 4 | High latency, RTT 2 s |
| 5 | 20% packet loss |
| 6 | Captive portal returning a 302 to a login page |
| 7 | App killed mid-upload |
| 8 | Device reboot with a non-empty queue |
| 9 | Clock skew ±24 h |
| 10 | Storage full / near-full |
| 11 | Network switching Wi-Fi ↔ cellular mid-upload |
| 12 | Carrier NAT idle timeout / silently dropped connection |

## 4. Devices and networks

| | Detail |
|---|---|
| Devices | **LOW** (2 GB / Android 11 / Snapdragon 439 class) — the gate device; **MID** (4 GB Android 12); **iOS floor** (iPhone SE 2020). All twelve conditions run on LOW; conditions 1, 2, 6, 7, 8, 11 run on all three. |
| OEM coverage | At least one heavily customised Android skin (aggressive background-process management) in addition to a near-stock build, since background execution policy is the usual cause of a queue that never drains. |
| Networks | Shaped link for reproducibility, plus a real 2G/EDGE cell in Dhaka for conditions 2 and 12 where reachable. Wi-Fi with a captive portal for condition 6. |
| Media budget under test | Images 1568 px long edge, JPEG q80, target ≤ 300 KB, hard cap 500 KB; audio Opus 24 kbps mono 16 kHz. Upload behaviour on a 40 kbps link is dominated by these numbers. |

## 5. Pass bar

| # | Criterion | Bar |
|---|---|---|
| 1 | **Captures lost**, any condition | **0** |
| 2 | **Duplicate transactions** created, any condition | **0** — including a wallet screenshot re-shared twice |
| 3 | **Corrupted media** after drain (checksum mismatch) | **0** |
| 4 | Captive-portal 302 recorded as a successful upload | **0** — must fail and retry |
| 5 | Capture succeeds while the queue is draining on the EDGE profile, still meeting metrics (b) and (c) | **100%** of attempts |
| 6 | Drain begins after reboot on next app foreground, with no dependence on `BOOT_COMPLETED` | Verified on every device, including the customised skin |
| 7 | Backoff schedule observed: 5 s doubling, 30 min cap, ±20% jitter present | Verified from timestamps |
| 8 | Transport failures do not accrue toward abandonment; **8 server-acknowledged** failures produce exactly one `stalled` row surfaced in the review queue | Verified |
| 9 | No row reaches a terminal state without explicit user action; **unparsed captures are never auto-deleted** | **0** violations |
| 10 | Clock skew ±24 h: ordering, conflict resolution and `occurred_local_date` all correct; no user correction overwritten by a model value | **0** violations |
| 11 | Storage full: capture either succeeds or fails with a visible message; never a silent loss | **0** silent losses |
| 12 | Wake locks held after drain completes | **0** |
| 13 | p95 drain time for a 60-capture backlog on the EDGE profile | **Measured and reported**, then used to set the queue-age alert threshold. No target is invented in advance — the alert is derived from the measurement. |

## 6. Result

_Not yet run. Fill on completion, then write the reliability numbers and the derived queue-age alert
threshold into [non-functional.md](../../02-requirements/non-functional.md) and
[observability.md](../../04-architecture/observability.md)._

| # | Condition | Captures lost | Duplicates | Corrupt | False success | Notes |
|---|---|---|---|---|---|---|
| 1 | Airplane mode | | | | | |
| 2 | EDGE ~40 kbps | | | | | |
| 3 | RTT 500 ms | | | | | |
| 4 | RTT 2 s | | | | | |
| 5 | 20% packet loss | | | | | |
| 6 | Captive portal 302 | | | | | |
| 7 | Killed mid-upload | | | | | |
| 8 | Reboot with queue | | | | | |
| 9 | Clock skew ±24 h | | | | | |
| 10 | Storage full | | | | | |
| 11 | Wi-Fi ↔ cellular switch | | | | | |
| 12 | NAT idle timeout | | | | | |
| — | 24 h soak, 200 captures | | | | | |

**p95 drain time, 60-capture backlog on EDGE:** _(empty)_ · **Derived queue-age alert threshold:**
_(empty)_ · **Date run:** _(empty)_ · **Build:** _(empty)_

## 7. Consequence if it fails

**Any failure on rows 1, 2, 3, 4 or 9 stops M1.** These are not tuning problems:

- **A lost capture** breaks the invariant the entire product is built on. Nothing else ships until
  it is fixed and the condition that produced it is added to the permanent regression matrix.
- **A duplicate transaction** is a wrong ledger, which is the same class of damage as a wrong amount
  ([R-003](../risk-register.md)) — the user's month total is wrong and they cannot tell why.
- **A captive-portal false success** deletes user data while reporting success. It is the worst
  outcome in this list because it is silent.
- **An auto-deleted unparsed capture** breaks the retention contract in
  [R-008](../risk-register.md) and [R-017](../risk-register.md), which is also a legal commitment
  through the permission-string copy.

**If drain does not recover after reboot on a customised OEM skin (row 6):** that skin goes on the
pre-beta OEM blocker list, and the drain trigger set widens — every foreground, every capture
invocation, and any other user-initiated entry point. The fix is never "ask the user to whitelist
the app in battery settings"; that is a support burden disguised as a solution.

**If the EDGE drain p95 (row 13) is long enough that a typical user's queue is hours deep:** the
product is still correct but the user experience of "it will parse later" needs to be honest in the
UI, and the pending-count surface becomes more important than planned. This also raises the value of
the deterministic template paths in [SPK-2](./SPK-2.md), which produce a usable row without a round
trip to a model.

**If retry storms appear** (row 7 jitter missing, or unlimited transport retries hammering a dead
endpoint): the cost consequence lands in [SPK-3](./SPK-3.md) and the mitigation is backoff
correctness, not a lower retry limit — lowering the limit trades a cost problem for a data-loss
problem.

## 8. Related

[SPK-3](./SPK-3.md) · [SPK-4](./SPK-4.md) · [A-025](../assumptions.md) ·
[R-015](../risk-register.md) · [R-017](../risk-register.md) · [R-018](../risk-register.md) ·
[R-033](../risk-register.md) · [R-035](../risk-register.md) ·
[sync-protocol.md](../../04-architecture/sync-protocol.md) ·
[capture-spec.md](../../02-requirements/capture-spec.md) ·
[test-strategy.md](../../06-quality/test-strategy.md) ·
[device-matrix.md](../../02-requirements/device-matrix.md)
