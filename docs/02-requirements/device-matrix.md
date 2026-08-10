---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 2-requirements
---

# Device matrix

The supported surface, the devices every gate is measured on, and the OEM behaviours that will break
a naive offline queue. Both iOS and Android ship in v1, both fully functional.

Numeric gates referenced here are defined in [non-functional.md](./non-functional.md).

## 1. Supported platforms

| Platform | Minimum | Target | Rationale |
|---|---|---|---|
| **iOS** | **17.0** | latest | 17.0 gives a modern `SwiftData`/observation baseline, `XCUIApplication.performAccessibilityAudit()` for the A11Y gates, and covers the iPhone SE 2020 and every device the diaspora and paying segment actually hold. Going to 16 buys little and costs a second audio-session and permission code path. |
| **Android** | **10 (API 29)** | 35 | API 29 is where scoped storage is enforced and background activity starts are restricted — below it, the security and storage model is materially different and the queue would need a second implementation. It also still covers a meaningful share of the BD mass tier. |

Distribution is Google Play and the App Store. **Devices without Google Play services are not
supported in v1** (Huawei post-2019 in particular): FCM is the push transport for failure surfacing,
and the Photo Picker back-port ships through Play services. The app is not broken on such a device,
but it is not a supported configuration and is not tested.

## 2. Reference devices

Every p90 gate is measured on `DEV-LOW` unless the requirement says otherwise. A pass on a mid-tier
device is not evidence of anything.

| Profile | Specification | Role |
|---|---|---|
| **`DEV-LOW`** | **2 GB RAM, Android 11, Snapdragon 439 class (Redmi 9A tier), 32 GB eMMC, 720×1600** | **The gate device.** If it does not hold here, it does not hold. |
| `DEV-MID-A` | 4 GB RAM, Android 12, mid-tier SoC | Regression comparison. Never relaxes a `DEV-LOW` target. |
| `DEV-MID-I` | iPhone SE 2020, iOS 17.0 | The iOS gate device. Smallest supported iOS screen at 375 pt. |
| `DEV-MIN-A` | Any Android 10 (API 29) handset | Compatibility only: installs, launches, captures, queues, drains. Not a performance gate. |

**Hardware realities of `DEV-LOW` that requirements must respect:**

- eMMC, not UFS. A durable write is genuinely slow; this is why `NFR-PERF-003` is a p95 of 150 ms
  and not 50 ms, and why the write path must never do more work than one row plus one file.
- 2 GB RAM with a ~192 MB per-app heap cap. `NFR-PERF-012` sets 220 MB peak PSS for the main
  process and 60 MB for the capture and share surfaces. A 12 MP bitmap decoded at full size is
  roughly 48 MB — decode must always be subsampled.
- Camera2 hardware level is frequently `LIMITED` or `LEGACY`. Use the compatibility camera layer;
  do not assume `FULL`-level capabilities, and pre-warm the session because start-up is the
  dominant term in `NFR-PERF-001` for the photo modality.
- Thermal throttling arrives quickly. Runs that cross into throttling are discarded and re-run, and
  the discard rate is reported — a high discard rate is itself a finding.

**Screen and input floor:** 320 dp smallest width must render every P0 screen without horizontal
scroll, at 100% and 200% text scale, in `bn-BD` and `en`.

## 3. The reboot-recovery ruling

> **Reboot recovery must never depend on `BOOT_COMPLETED`. The queue drains on every foreground and
> on every capture invocation.**

This is not a defensive preference. Four independent mechanisms break `BOOT_COMPLETED`, and any one
of them is enough to strand a user's captures indefinitely:

1. **AOSP `FLAG_STOPPED`.** An app that has never been launched, or that the user has force-stopped,
   receives no broadcasts at all — including `BOOT_COMPLETED` — until it is manually launched again.
   This is baseline Android behaviour on every device, not an OEM quirk.
2. **OEM autostart managers.** On MIUI/HyperOS, ColorOS/realme UI, Funtouch/OriginOS and Transsion
   HiOS/XOS, autostart is **off by default** for a newly installed app. The broadcast is simply never
   delivered, silently, with no error and no callback.
3. **Android 15 (API 35) restrictions.** Several foreground-service types — including `dataSync` —
   **cannot be started from a `BOOT_COMPLETED` receiver at all.** The one thing we would want the
   broadcast for is the thing the platform now forbids.
4. **Battery optimisation and standby buckets.** Even where the broadcast arrives, an app in a
   restricted bucket gets no meaningful execution window, and several skins put a freshly installed
   app there by default.

### 3.1 The drain trigger contract

| Trigger | Guarantee | Role |
|---|---|---|
| **App foreground** (`onStart` / `willEnterForeground`) | **Guaranteed** | **Primary.** Drain is initiated unconditionally, before any other work, on every foreground. |
| **Any capture invocation** (in-app capture screen, share-sheet target, manual entry commit) | **Guaranteed** | **Primary.** Every capture path initiates a drain after its own local commit returns — never before it. |
| Connectivity change while the process is alive | Best effort | Accelerator. Reduces latency; carries no correctness weight. |
| Deferred background work (`WorkManager`, `BGProcessingTask`) | Best effort | Accelerator only. Opportunistic, OEM-throttled, disabled by Low Power Mode, and never granted on a restricted device. |
| `BOOT_COMPLETED` | **Not used** | **Not registered in v1.** Registering it costs a manifest permission that appears in store disclosures, cannot be relied on, and on API 35 cannot start the service we would want it for. It may only ever be reconsidered as an accelerator, never as a dependency. |

**The invariant:** *the maximum time a capture can remain unsent is bounded by the time until the user
next opens the app or makes another capture, and by nothing else.* Every OEM row below is verified
against exactly this statement.

**The consequence for UX:** because we cannot promise background delivery, we never imply it. The
pending count is always visible, and the copy is "we'll send these next time you open the app", not
"sending in the background".

### 3.2 iOS is not exempt

iOS has no `BOOT_COMPLETED` equivalent and its background task scheduling is explicitly
opportunistic: `BGProcessingTask` and `BGAppRefreshTask` may never run, are suppressed by Low Power
Mode, and are permanently withheld from an app the user has swiped away in the app switcher. The
same contract therefore applies unchanged on both platforms — which is convenient, because it means
one drain implementation and one set of tests.

## 4. Android OEM behaviour matrix

Behaviours below are ordered by BD market relevance. `A` = autostart, `B` = battery optimisation,
`X` = background execution, `R` = reboot/broadcast reliability.

| Skin (vendors) | A — autostart | B — battery optimisation | X — background execution | R — `BOOT_COMPLETED` | Our exposure and mitigation |
|---|---|---|---|---|---|
| **MIUI / HyperOS** (Xiaomi, Redmi, POCO) | **Off by default** for new installs; buried in Settings → Apps → Permissions → Autostart | Aggressive by default; "Battery saver → Restricted" common; MIUI Optimization layer sits above AOSP | Kills background processes shortly after screen-off; requires "Lock in recents" to survive; alarms and jobs frequently dropped | **Unreliable.** Not delivered without autostart | Highest-risk skin and a top-3 BD device family. Drain is foreground-triggered, so unaffected. Verified per `TC-DM-miui-reboot`. |
| **ColorOS / realme UI** (OPPO, realme, OnePlus recent) | **Off by default**; Startup Manager / "Auto Startup" | Aggressive; freezes apps after screen-off; "Allow background running" is a separate per-app toggle | Background network can be cut independently of execution; deep freeze after a few minutes | **Unreliable** | Second-highest risk. Also cuts background *network*, so even a granted background window may have no connectivity — another reason drain must be foreground-anchored. |
| **Funtouch OS / OriginOS** (vivo, iQOO) | **Off by default**; "Auto Start" manager plus a "High background power consumption" whitelist | Aggressive; prompts the user to restrict any app that shows up in the battery list | Hard cap on the number of background apps | **Unreliable** | This is why `NFR-PERF-014` (battery budget) exists: appearing in the battery list on vivo directly causes a user-initiated restriction. |
| **HiOS / XOS** (Transsion — Tecno, Infinix, itel) | **Off by default**; "Power Master" / autostart manager | Aggressive cleanup, including a "one-tap boost" that force-stops apps | Force-stop by the built-in cleaner puts the app into `FLAG_STOPPED`, which then also blocks broadcasts | **Unreliable** | **BD-critical**: Transsion is a dominant mass-tier brand in Bangladesh. Force-stop by the cleaner is the realistic steady state; the foreground-drain contract is the only thing that survives it. |
| **One UI** (Samsung) | Generally allowed | "Put unused apps to sleep" **on by default**; "Deep sleeping apps" list; adaptive battery | A sleeping app gets no background execution; a deep-sleeping app is effectively force-stopped between launches | Generally delivered, subject to `FLAG_STOPPED` and sleep state | Lower risk but the sleep list produces the same end state. No mitigation needed beyond the standard contract. |
| **AOSP-close** (Pixel, Motorola, Nokia, Android One) | Allowed | Standard Doze + App Standby Buckets | Standard; restricted bucket still yields near-zero background work | Delivered, subject to `FLAG_STOPPED` | The reference behaviour. A pass here proves nothing about the rows above. |

**Rules that fall out of this table**

- **[FR]** No feature may be gated on background execution. Parsing happens in the cloud; the device
  only needs to upload, and it uploads when the user is looking at it.
- **[FR]** The app never asks the user to disable battery optimisation, whitelist itself, or enable
  autostart. Those prompts are a bad experience, are rejected by some review processes, and would be
  papering over an architecture that should not need them.
- **[FR]** Any foreground service used for an upload declares an accurate `foregroundServiceType`
  (API 34+), is short-lived, and is never started from a broadcast receiver.
- **[FR]** The pending-capture count is authoritative and computed locally. It never depends on a
  server round trip, so it is correct on a device that has been frozen for a week.

## 5. Android version behaviours that change our code paths

| API | Behaviour | Consequence |
|---|---|---|
| 29 (10) | Scoped storage enforced; background activity starts restricted | Media lives in app-private storage; capture surfaces are launched by the user, never programmatically from the background |
| 30 (11) | One-time ("Ask every time") permissions; **permission auto-reset for unused apps** | A one-time mic grant is revoked when the app leaves the foreground — a second capture in a later session re-prompts and must not read as a bug. A returning user may find mic and camera revoked; the capture surface must handle a revoked permission as a first-run, not an error |
| 31 (12) | Device-wide mic and camera **privacy toggles**; exact-alarm permission; splash screen API | With the global mic toggle off, the app receives **silence, not an error**. We detect the muted state and show an explanation rather than recording 60 seconds of nothing |
| 33 (13) | `POST_NOTIFICATIONS` runtime permission; Photo Picker | Notification permission is requested on day 7, after the first weekly summary exists — never at launch. `READ_MEDIA_IMAGES` is **never** requested; the Photo Picker needs no permission |
| 34 (14) | `foregroundServiceType` mandatory and type-permissioned; partial photo access (`READ_MEDIA_VISUAL_USER_SELECTED`) | Upload services declare `dataSync`; partial photo grants must be handled as a normal case |
| 35 (15) | Several FGS types **cannot start from `BOOT_COMPLETED`**; cumulative `dataSync` runtime cap | Confirms §3. Upload work must be short and foreground-anchored |
| 36+ | Further background and BAL tightening | The foreground-drain contract is forward-compatible by construction |

## 6. Camera and microphone permission behaviour — the platform differences that matter

| Dimension | iOS 17+ | Android 10–15 |
|---|---|---|
| Prompt model | One prompt per permission, ever. A denial is permanent until the user changes it in Settings | Repeatable, plus a **one-time grant** (API 30+) that is revoked on backgrounding. Two denials make it permanent (`shouldShowRequestPermissionRationale` returns false) |
| Purpose string | `NSMicrophoneUsageDescription` / `NSCameraUsageDescription` are mandatory, are shown verbatim, and a vague string is an App Store 5.1.1 rejection | No system-shown string; our own pre-permission card carries the explanation |
| Auto-revocation | None | **Permission auto-reset for unused apps** (API 30+, back-ported via Play services). A user returning after months arrives with no mic and no camera |
| Device-wide kill switch | Not present | **Mic and camera privacy toggles** (API 31+). Mic returns silence rather than failing — must be detected explicitly |
| Photo library | `PHPicker` needs **no permission** and no usage-description string. We never request library access | Photo Picker needs **no permission**. `READ_MEDIA_IMAGES` is never requested; screenshot auto-detection via a MediaStore observer would require it and is therefore **not shipped in v1** |
| Recording indicator | Orange status-bar dot (mic), green (camera); on Dynamic Island devices it is unmissable | Green indicator dot (API 31+); older versions show nothing, so our own in-app recording indicator is mandatory |
| Lock screen | **Audio cannot be recorded from the lock screen. Never claim otherwise.** Third-party widgets and controls cannot access mic or camera in-process, and lock-screen entry points require Face ID or passcode. `LockedCameraCapture` (iOS 18+) is a P1 spike output, not a requirement | True locked capture is technically possible via a QS tile plus a `showWhenLocked` activity — **P1, not v1** |
| Session interruption | `AVAudioSession` interruptions from calls, Siri, other apps; route changes on Bluetooth connect. Must resume or stop cleanly and keep the samples already captured | Audio focus loss and mic contention with other apps; a second app holding the mic can fail the open |
| Background capture | Not attempted | Not attempted. Background mic requires an FGS with the `microphone` type from API 34 and is out of scope |
| Denied-permission UX | Inline explanation + deep link to the app's Settings page + immediate offer of the other modality and manual entry | Same, plus handling the "permanently denied" state distinctly from "not yet asked" |

**[FR]** In every denied, revoked or muted state the capture surface offers the other modality and
manual entry, and never dead-ends or loops. The pre-permission card is our own, is shown immediately
before first use of that capability — mic on mic tap, camera on receipt tap — and never at launch.
"Not now" leaves a fully working app.

## 7. Verification matrix

One physical device per row. This is a **pre-beta blocker**: the beta does not open until every cell
is green.

| Test | Applies to | Procedure | Pass |
|---|---|---|---|
| `TC-DM-{skin}-reboot` | every Android row | Install, grant permissions, make 5 captures offline, reboot, **do not open the app**, wait 10 minutes, then open the app | All 5 upload; first request issued within `NFR-PERF-009` |
| `TC-DM-{skin}-forcestop` | every Android row | Make 5 captures offline, force-stop via Settings (and via the OEM cleaner where one exists), restore connectivity, then invoke capture from the share sheet | All 5 upload; the new capture commits locally first |
| `TC-DM-{skin}-cleaner` | MIUI, ColorOS, Funtouch, HiOS | Run the built-in "boost"/"clean" tool with 5 captures pending, then foreground the app | Zero data loss; queue drains |
| `TC-DM-{skin}-battery` | every Android row | Set the app to the most restrictive battery setting the skin offers, then repeat the reboot test | Identical result — the contract must not depend on the setting |
| `TC-DM-{skin}-permrevoke` | API 30+ rows | Revoke mic and camera in Settings, then launch the capture surface | Inline explanation, deep link, other modality and manual entry all offered; no loop |
| `TC-DM-{skin}-micmute` | API 31+ rows | Toggle the device-wide microphone off, then start a voice capture | Muted state detected and explained; no silent 60-second recording |
| `TC-DM-{skin}-conjuncts` | every Android row | Render the 60-string Bengali conjunct fixture (`NFR-I18N-004`) | Zero tofu, zero broken conjuncts, correct reph and hasant placement |
| `TC-DM-ios-interrupt` | `DEV-MID-I` | Receive a phone call mid-recording | Samples captured before the interruption are retained and committed |
| `TC-DM-ios-restore` | `DEV-MID-I` | iCloud restore onto a wiped device with 10 pending captures | No crash; orphaned queue metadata surfaced per `NFR-REL-009` |
| `TC-DM-{platform}-lowstorage` | `DEV-LOW`, `DEV-MID-I` | Fill storage to under 50 MB free, then capture 5 times | Capture either succeeds or fails loudly with a recoverable message; never silent loss |

## 8. Out of scope for v1

- Tablets and foldables — supported by layout accident only; no dedicated layouts, no gates.
- Wear OS and watchOS companions.
- Android Go edition specifics beyond the `DEV-LOW` profile.
- Devices without Google Play services (§1).
- Android 9 and below; iOS 16 and below.
- Home-screen widgets, Quick Settings tiles, Siri and Assistant shortcuts — **P1**. When they ship,
  they inherit the drain contract in §3.1 unchanged: every widget invocation is a capture invocation
  and therefore a guaranteed drain trigger.
