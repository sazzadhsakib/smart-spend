---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: spikes
---

# SPK-4 — Cold launch to capture armed, per candidate mobile stack, on the LOW device

| Field | Value |
|---|---|
| **ID** | SPK-4 |
| **Owner** | Eng lead (mobile hat) |
| **Due** | **2026-08-24** |
| **Status** | not started — **highest priority after [EXP-02](./EXP-02.md)** |
| **Closes** | **[ADR-0003](../../04-architecture/adr/0003-mobile-stack.md) — the mobile stack decision. This spike is the evidence that closes it.** |
| **Blocks** | All application code. There is no `apps/mobile/` until ADR-0003 closes, by design. Also blocks M1 exit criteria 2–4. |
| **Tests** | [A-014](../assumptions.md) (a stack can hold the latency budget on LOW) |
| **Mitigates** | [R-005](../risk-register.md), [R-026](../risk-register.md) |

> **This spike differs from the reviewed source material.** The source measured **widget tap →
> database write**, because it treated the home-screen widget as a P0 surface. The founder ruled the
> widget out of v1 — P0 capture surfaces are the in-app capture screen, the share-sheet target and
> manual entry. **With no widget, the user's real path is "open the app and record", so the binding
> constraint is cold app launch → capture armed.** That is what this spike measures. The
> widget-to-database band from the earlier draft survives only as a v1.1 criterion, not as a v1 gate.

## 1. Hypothesis

At least one candidate mobile stack can hold all three canonical capture-latency metrics on the LOW
reference device, with the capture path implemented natively and no JavaScript or Dart runtime on
it:

| Metric | Target |
|---|---|
| **(a)** cold app launch → **capture armed** (microphone live or shutter ready) | **≤ 2 500 ms p90 on LOW**; warm launch **≤ 800 ms p90** |
| **(b)** capture tap/stop → **durable local write** | **≤ 150 ms p95** |
| **(c)** recording stop → **committed** (row sealed, UI dismissable) | **≤ 400 ms** |

These three are owned by [capture-spec.md](../../02-requirements/capture-spec.md). This spike does
not invent them; it measures whether they are reachable, and on which stack.

**Candidate stacks** — each must implement the identical harness:

| # | Stack | Capture path |
|---|---|---|
| S1 | Cross-platform UI runtime A (JS-based) | Native Kotlin / Swift capture modules, invoked without waiting on the JS runtime |
| S2 | Cross-platform UI runtime B (AOT-compiled) | Native platform-channel capture modules |
| S3 | Fully native | Kotlin (Android) + Swift (iOS) |

The non-negotiable disqualifier applies to all three: **no JS or Dart runtime may sit on the capture
path.** A stack that can only arm the microphone after its runtime has booted is measuring its
runtime's start-up, and that is exactly the failure this spike exists to catch.

## 2. Method

1. **Build the identical harness on every candidate.** Launch → arm capture → record 3 s → stop →
   encrypt and write the row locally → mint a UUIDv7 before any network call → dismiss. No network,
   no analytics, no remote config, no login. Same feature set, same assets, same encryption, same
   local store engine.
2. **Measure cold launch properly.** A cold launch means the process is dead:
   - Android: `am force-stop` the package, clear it from recents, wait for the device to settle,
     then launch. Record `adb shell am start -W` `TotalTime` **and** an in-app trace marker emitted
     at the exact instant capture is armed — the OS number and the product number are not the same
     thing, and the product number is the one that matters.
   - iOS: `os_signpost` interval from process start through the armed instant, sampled with the App
     Launch instrument.
   - **Exclude the first launch after install** from the main sample and report it separately; it is
     a different distribution and users experience it once.
3. **Measure with release builds only.** Production optimisation on, no debugger attached, no
   development server, no hot-reload path present in the binary.
4. **Control the device state.** Screen on and at rest, battery above 50% and not charging where
   thermal behaviour is being observed, a fixed set of background apps, airplane mode on (the
   capture path must be network-independent, and running in airplane mode proves it rather than
   asserting it), and the device rebooted between stacks.
5. **Sample enough to have a p90 that means something** (§3), and report the full distribution, not
   just the percentile — a stack that passes p90 with a long tail is a different product than one
   that passes p90 tightly.
6. **Measure (b) and (c) as separate instrumented intervals**, not by inference from (a). Metric (b)
   ends at `fsync`-equivalent durability, not at "the write function returned".
7. **Run the ancillary measurements** that decide the stack when latency is close:
   - install size and binary size delta per platform
   - peak resident memory during capture on LOW
   - thermal behaviour and latency drift across **20 consecutive captures**
   - cold launch **after a device reboot** and **under low free storage**
   - cold launch on the **minimum supported OS**: Android 10 (API 29) and iOS 17.0
   - whether the harness survives `force-stop` and reboot with zero data loss
   - locale/number-formatting completeness on each stack, since South-Asian digit grouping
     (`1,00,000`) is a known stack-dependent trap and may require a bundled ICU payload
8. **Audit the call graph** on each stack to confirm the runtime is genuinely off the capture path,
   rather than merely appearing to be.

## 3. Sample size

| Measurement | Iterations |
|---|---|
| Cold launch → armed | **30 per stack per device**, process fully killed between each |
| Warm launch → armed | **30 per stack per device** |
| Capture → durable local write, metric (b) | **200 per stack per device** |
| Stop → committed, metric (c) | **200 per stack per device** |
| Thermal / drift run | **20 consecutive captures**, latency recorded per capture |
| Force-stop and reboot durability | **20 runs**, zero-loss assertion |
| First-launch-after-install | **5 per stack per device**, reported separately |

Three stacks × three devices for the launch metrics = **270 cold launches** and **270 warm
launches** minimum, plus 1 800 durability-write measurements.

## 4. Devices and networks

| Role | Device | Use |
|---|---|---|
| **Gate device** | **LOW** — 2 GB RAM, Android 11, Snapdragon 439 class (Redmi 9A tier) | **All p90 gates are decided here.** A stack that fails on LOW is disqualified, whatever it does elsewhere. |
| Reference | **MID** — 4 GB Android 12 | Reported for context and for headroom |
| iOS floor | **iPhone SE 2020** | Metric (a) must also hold here. iOS has no LOW-tier reference device; see [device-matrix.md](../../02-requirements/device-matrix.md) |
| Minimum-OS check | Any device on Android 10 (API 29) and any on iOS 17.0 | The harness must launch and arm; numbers reported, not gated |
| **Networks** | **Airplane mode for the gated runs.** | The capture path is network-independent by contract; measuring it with a network available would hide a dependency. A separate run with 4G present must produce statistically indistinguishable numbers — if it does not, something on the capture path is touching the network and that is a blocking finding. |

Emulators and simulators are excluded entirely. They mis-model storage latency, thermal behaviour
and process death, which are the three things being measured.

## 5. Pass bar

A stack passes only if every row holds on the **LOW** device unless stated otherwise.

| # | Criterion | Bar |
|---|---|---|
| 1 | Metric **(a)** cold launch → capture armed | **≤ 2 500 ms p90** |
| 2 | Metric **(a)** warm launch → capture armed | **≤ 800 ms p90** |
| 3 | Metric **(a)** cold, on the **iOS floor** device | **≤ 2 500 ms p90** |
| 4 | Metric **(b)** capture → durable local write | **≤ 150 ms p95** |
| 5 | Metric **(c)** stop → committed | **≤ 400 ms** |
| 6 | No JS or Dart runtime on the capture path in the shipped configuration | Verified by call-graph audit |
| 7 | Zero data loss across 20 force-stop and 20 reboot runs | **20/20 each** |
| 8 | No low-memory-kill events during 20 consecutive captures on LOW | **0 events** in the system log |
| 9 | Latency drift across the 20-capture thermal run | Metric (a) must still meet row 1 on the final capture |
| 10 | Harness launches and arms on the minimum supported OS versions | Android 10 and iOS 17.0 |
| 11 | Airplane-mode and network-present runs statistically indistinguishable on (a), (b), (c) | Required — a difference means a network dependency exists on the capture path |
| 12 | South-Asian digit grouping renders correctly, and the cost of achieving it (bundled ICU payload or equivalent) is recorded | Recorded, and counted against install size |

**Selection rule when more than one stack passes**, in order: (1) margin against row 1 on LOW,
because that is the metric with the least engineering headroom and the most user impact; (2) install
size on LOW-tier devices; (3) the cost of writing and maintaining native capture modules twice
versus writing the whole app twice; (4) hiring and maintenance reality. Developer preference is not
a criterion and does not appear in the ADR.

## 6. Result

_Not yet run. Fill on completion, then close
[ADR-0003](../../04-architecture/adr/0003-mobile-stack.md) citing this file, and write metrics
(a)/(b)/(c) into [non-functional.md](../../02-requirements/non-functional.md), clearing the
`<TBD-SPK-4>` markers._

| Stack | Device | (a) cold p90 | (a) warm p90 | (b) p95 | (c) | Peak RSS | Install size | Runtime off capture path | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| S1 | LOW | | | | | | | | |
| S1 | iOS floor | | | | | | | | |
| S2 | LOW | | | | | | | | |
| S2 | iOS floor | | | | | | | | |
| S3 | LOW | | | | | | | | |
| S3 | iOS floor | | | | | | | | |

**Chosen stack:** _(empty)_ · **ADR-0003 closed on:** _(empty)_ · **Date run:** _(empty)_ ·
**Harness commit:** _(empty)_

## 7. Consequence if it fails

**If no candidate stack clears metric (a) on LOW**, this escalates to the founder the same day. It is
not an engineering trade-off to be absorbed quietly, because it attacks the founder ruling that
removed the widget. Options, each recorded as a `D-nnn` with the reasoning preserved:

1. **Raise the LOW device floor.** Cheapest technically, but it cuts off part of the target market
   and requires re-checking [A-022](../assumptions.md) (device mix) before it can be justified. The
   personas most affected are the ones we are most trying to serve.
2. **Relax metric (a) with evidence.** Only acceptable with data about what users actually tolerate,
   not with an argument that 3 s "feels fine". If (a) moves, [brief.md §5](../brief.md),
   `capture-spec.md` and [non-functional.md](../../02-requirements/non-functional.md) all move with
   it in the same change.
3. **Re-introduce a widget or Quick Settings tile as a P0 surface** to bypass cold launch entirely.
   This **reverses a founder ruling** and re-adds the App Intents and lock-screen store-review work
   that funds the iOS build ([R-025](../risk-register.md)). It must be an explicit decision, never a
   drift back to the old plan.
4. **Split the stacks per platform** — native on the platform that fails, cross-platform on the other.
   Doubles maintenance; only justified if the margin difference is large.

**If a stack passes (a) but fails (b) or (c):** the durability guarantee is broken, which is worse
than a slow launch. The row is not safe before the user walks away. No stack is selectable on this
basis.

**If row 11 fails** — airplane-mode and network-present runs differ — stop and find the network
dependency before choosing anything. Something on the capture path is waiting on the network, which
violates the invariant that outranks every other requirement in this product
([R-018](../risk-register.md)).

**If the spike simply slips past 2026-08-24:** M1 slips with it. No application code may be written
against an unclosed ADR-0003, so a late spike is a late milestone whether or not anyone says so
([roadmap.md](../roadmap.md), "How dates behave").

## 8. Related

[ADR-0003](../../04-architecture/adr/0003-mobile-stack.md) ·
[capture-spec.md](../../02-requirements/capture-spec.md) ·
[non-functional.md](../../02-requirements/non-functional.md) ·
[device-matrix.md](../../02-requirements/device-matrix.md) · [SPK-5](./SPK-5.md) ·
[A-014](../assumptions.md) · [A-022](../assumptions.md) · [R-005](../risk-register.md) ·
[R-018](../risk-register.md) · [R-025](../risk-register.md) · [R-026](../risk-register.md) ·
[brief.md §5](../brief.md) · [roadmap.md](../roadmap.md)
