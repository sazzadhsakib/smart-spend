---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 3-architecture
---

# ADR-0003 — Mobile stack

| | |
|---|---|
| **Status** | **OPEN.** Decided by spike evidence, not by argument. Decide by **2026-08-24** |
| Deciders | founder |
| Closed by | **SPK-4** — 2-day build-don't-discuss spike, numeric pass bar in §6 |
| Open question | Q-001 |
| Related | [ADR-0002](./0002-hybrid-offline-capture.md), [ADR-0007](./0007-local-store-engine.md) |

This ADR is genuinely open. The recommendation in §5 is conditional and the spike is allowed to
overturn it. Everything outside this file is written stack-neutral; nothing else in the documentation
set assumes React Native, Flutter or native.

---

## 1. Context

**Both iOS and Android ship in v1, both fully functional.** The home-screen widget is **P1**, not a
v1 requirement — the founder's ruling is that a user can open the app and record. P0 capture surfaces
are therefore: the in-app capture screen, a share-sheet target for `image/*`, and manual entry.

That re-scoping moves the binding constraint. It is no longer widget-tap-to-DB-write. It is now:

> **Cold app launch → capture armed.** The user pulls the phone out, taps the icon, and must be able
> to speak or shoot before the moment passes.

Canonical metrics, owned solely by
[`../../02-requirements/capture-spec.md`](../../02-requirements/capture-spec.md) and restated here
because they are the inputs to this decision:

| Metric | Bar |
|---|---|
| **(a)** cold launch → capture armed | **≤2 500 ms p90** on LOW; **≤800 ms** warm |
| **(b)** tap → durable local write | **≤150 ms p95** |
| **(c)** stop → committed | **≤400 ms p95** |

Reference devices: **LOW** = 2 GB RAM / Android 11 / Snapdragon 439 class (Redmi 9A tier).
**MID** = 4 GB Android 12; iPhone SE 2020. Minimum OS iOS 17.0 / Android 10 (API 29). All gates are
p90 on LOW unless stated.

One settled constraint applies to every option equally and therefore decides nothing:
**no JS or Dart runtime on the capture path.** Capture surfaces are native under all three options.

---

## 2. The reframe that matters

The naive form of this decision is "which framework starts fastest". That is the wrong question,
because **the capture path can be armed in the platform layer before the framework runtime is ready**:

- **Android:** the launch Activity can construct `AudioRecord` / open the CameraX session in
  `onCreate`, before the React Native or Flutter engine has finished initialising. The framework's
  startup then overlaps with microphone warm-up and camera-session configuration rather than
  preceding them.
- **iOS:** the scene delegate can configure `AVAudioSession` and start `AVAudioEngine` before the
  bridge or engine attaches.

So the honest question is two questions:

1. **How much of the capture path is native under each option anyway?** (§3 — answer: nearly all of
   it, under all three.)
2. **Given native arming, how much does the runtime still cost the *visible* experience** — first
   frame, waveform, shutter feedback, and the review UI the user goes to next?

The spike is designed to answer (2) numerically by measuring a **native-shell control build** as the
floor, and each framework's overhead above it.

---

## 3. Where each option forces native code anyway

This table is the part most stack comparisons omit, and it is the part that shrinks the apparent
difference between the options.

| Capability | RN + Expo | Flutter | Native |
|---|---|---|---|
| **Opus 24 kbps mono 16 kHz encoding** | iOS has no built-in Opus encoder in `AVAudioRecorder`. Needs libopus compiled in, or record AAC/CAF and transcode. Android `MediaRecorder` does OGG/Opus from API 29 | identical problem, identical fix | identical problem, identical fix |
| **`fsync(file)` + `fsync(dir)`** — the durability write order in [`../sync-protocol.md`](../sync-protocol.md) §3 | `expo-file-system` does not expose either. **Small native module required** | Dart exposes `RandomAccessFile.flush()` but **no directory fsync**. **Small native module required** | one syscall each |
| **Atomic `rename()` into place** | via the same native module | via the same native module | built in |
| **SQLCipher + WAL** | `op-sqlite` + SQLCipher — a native lib either way | `sqflite_sqlcipher` / drift — a native lib either way | SQLCipher directly |
| **Camera preview + shutter** | `expo-camera` (first-party, actively maintained) | `camera` plugin — historically flakier on low-end Android | CameraX / AVFoundation directly |
| **Audio capture** | `expo-audio` (first-party) | `record` / plugin equivalents | `AudioRecord` / `AVAudioEngine` |
| **Background execution** | `expo-task-manager` / background-task APIs wrapping BGProcessingTask + WorkManager | `workmanager` plugin wrapping the same | the same OS APIs, unwrapped |
| **Background resumable upload** | `expo-file-system` + URLSession background / WorkManager | plugin equivalent | URLSession / WorkManager directly |
| **Share-sheet target for `image/*`** | iOS Share Extension is a **separate process**; it cannot cheaply host the RN runtime, so it must write to the shared container natively | identical | native by definition |
| **Widget (P1)** | iOS WidgetKit + App Intents = **Swift, no exceptions**; Android Glance = **Kotlin, no exceptions**. Plus a second SQLCipher binding in Swift/Kotlin and an App Group / Keychain access group | identical, plus the same second binding | Swift + Kotlin, but only one binding per platform |
| **Encrypted-DB key storage** | Keychain / Keystore via a plugin; `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly` must be set explicitly | same | same |

**Conclusion from the table.** The capture path — encoder, filesystem durability, encrypted DB,
camera, audio, share extension, and later the widget — is native under **all three options**. What
differs is:

- how much *non-capture* surface is shared (ledger, review queue, budgets, settings, onboarding);
- how much glue code sits between the native pieces;
- whether the runtime start cost is visible after native arming;
- the ceiling on RAM and binary size on a 2 GB device.

---

## 4. Criteria

| # | Criterion | RN + Expo | Flutter | Native (Swift + Kotlin) |
|---|---|---|---|---|
| C1 | **Cold launch → armed on LOW** (binding) | JS bundle load + Hermes init + module registration sit above the native floor. Mitigated by native arming; residual cost is on first frame and the JS-driven UI after it. **Magnitude `<TBD-SPK-4>`** | AOT-compiled ARM, Dart VM snapshot; typically better cold start than JS on low-end Android, but engine init and first-frame raster are real. **Magnitude `<TBD-SPK-4>`** | **The floor.** Whatever this measures is what the other two are compared against |
| C2 | Warm launch → armed | ≤800 ms plausible for all three; the risk is a cold process masquerading as warm after a low-memory kill on a 2 GB device | same | same |
| C3 | **Tap → durable write ≤150 ms p95** | The write is native in all three (see §3). Framework contributes only the call-in overhead | same | same |
| C4 | **Background execution** | Wrapper over BGProcessingTask / WorkManager; wrapper reliability is the risk, not the OS ceiling | Wrapper over the same | Direct. Same OS ceiling, one less layer to blame |
| C5 | **Camera + audio on low-end Android** | `expo-camera` / `expo-audio` are first-party and well-maintained | camera plugin has a weaker low-end Android reputation | Best. Also the most code |
| C6 | **Encrypted local DB** | `op-sqlite` + SQLCipher, mature | `sqflite_sqlcipher` / drift, mature | SQLCipher directly |
| C7 | **Offline queue durability** | Needs the native fsync module; once present, identical to native | identical | native |
| C8 | **Supabase client maturity** | `supabase-js` is the **reference** client and the same language as Edge Functions and the worker — one language across three tiers | `supabase_flutter` is first-party but trails the reference | Swift/Kotlin clients trail furthest. **Weight this low:** the device's server surface is thin — anonymous sign-in, phone OTP, token refresh, TUS upload, two RPCs. Auth is the only non-trivial part |
| C9 | **P1 widget cost, later** | Swift + Kotlin either way, **plus** a second SQLCipher binding and a shared-schema contract | identical to RN | Swift + Kotlin, single binding per platform — modestly cheapest |
| C10 | **RAM headroom on 2 GB** | Hermes + native modules; higher RSS raises background-kill probability. Affects UX, **not durability** — WorkManager/BGTask restart the process and the drain is idempotent | Engine + AOT code; comparable order | Lowest |
| C11 | **Binary size** (BD users pay per MB; budget ≤60 MB APK download) | Hermes + modules | engine adds a floor | smallest |
| C12 | **OTA fast lane** | EAS Update for JS-only changes — real value for a solo founder. **But the capture path is native**, so capture hotfixes still cut a build | none | none |
| C13 | **Skill inventory / velocity** | TypeScript; a Next.js v0 prototype already exists; one language across app, functions and worker | new language for the founder | two new platforms, two codebases, for a solo founder shipping both OSes in v1 |
| C14 | **Hiring pool in Dhaka** | large | large | smaller, especially iOS |
| C15 | **E2E tooling** | Detox / Maestro | `integration_test` + Patrol | XCUITest + Espresso, two suites |

---

## 5. Recommendation (conditional)

**Recommend React Native + Expo — adopt only if SPK-4 clears the bar in §6.**

The reasoning, in order of weight:

1. **The capture path is native under every option** (§3), so the usual "native is faster for
   hardware-adjacent work" argument does not distinguish the options here. It argues for writing the
   capture path in Kotlin and Swift, which we are doing regardless.
2. **Two full native codebases is a poor trade for a solo founder shipping both OSes in v1.** The
   surface that is *not* capture — ledger, review queue, budgets, onboarding, settings, i18n — is
   most of the screens and none of the risk. Duplicating it doubles the cost of every product change.
3. **TypeScript across app, Edge Functions and worker is a real velocity multiplier at this size**,
   and the v0 prototype is already TypeScript.
4. Flutter's plausible advantage is C1 cold start on low-end Android. If that turns out to be the
   deciding gap, the spike will say so numerically — which is why the fallback branch in §6 tests
   Flutter rather than assuming it.

**The one-sentence tradeoff:** *We accept a slower runtime start and a larger binary on a 2 GB device
in exchange for one shared codebase across both platforms and one language across the whole stack —
and we only accept it if the measured cold-launch-to-armed still clears 2.5 s p90 on the LOW device.*

---

## 6. SPK-4 — the spike that closes this

**Two days. Build, do not discuss.** Deliverable is a table of numbers, not an opinion.

### Day 1 — build the vertical slice, RN + Expo, both OSes

The slice is the real capture path, not a demo:

1. Native launch Activity (Kotlin) and scene (Swift) that arm `AudioRecord` / `AVAudioEngine` **before**
   the JS runtime is ready, and emit a timestamped `capture_armed` marker.
2. Native module exposing `fsync(file)`, `fsync(dir)` and atomic `rename()`.
3. `op-sqlite` + SQLCipher with WAL; key in Keychain / Keystore with
   `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`.
4. The full durability write order from [`../sync-protocol.md`](../sync-protocol.md) §3, ending at
   `COMMIT`, with markers at each step.
5. Opus encode at 24 kbps mono 16 kHz on both platforms — including whatever iOS actually needs.
6. **A native-shell control build**: identical native code, no JS runtime, no framework. This
   establishes the floor `F` and is what makes the overhead measurement meaningful.

### Day 2 — measure

Devices: **LOW** (2 GB / Android 11 / Snapdragon 439 class) and **iPhone SE 2020**.
20 cold runs and 20 warm runs per metric per device; process start measured from the platform's own
process-start trace, not from an in-app timer.

### Pass bar — all must hold

| ID | Metric | Bar |
|---|---|---|
| **M1** | cold launch → capture armed, LOW | **≤2 500 ms p90** |
| **M2** | warm launch → capture armed, LOW | **≤800 ms p90** |
| **M3** | tap → durable local write, LOW, **including both fsyncs on a cold page cache** | **≤150 ms p95** |
| **M4** | stop → committed, LOW | **≤400 ms p95** |
| **M5** | framework overhead above the native floor: `(RN cold→armed) − (F cold→armed)` | **≤600 ms** |
| **M6** | Android release APK **download** size | **≤60 MB** |
| **M7** | Durability: 20 captures with force-stop between each and one reboot mid-run | **20/20 present, 0 orphans after sweep** |
| **M8** | Background-kill survival: 10 background/foreground cycles plus one reboot | **outbox drains in all 11** |

Also recorded, not gated: RAM high-water during capture on LOW; IPA size; EAS Build/Update cost at
expected build volume; whether the iOS share extension can write to the shared container without
starting the runtime; incremental effort estimate for the P1 widget under this stack.

### Decision bands

| Outcome | Decision |
|---|---|
| M1–M8 all pass | **Adopt RN + Expo.** Close ADR-0003, scaffold `apps/mobile/` |
| M5 fails, M1–M4 pass | **Adopt RN + Expo anyway.** M5 is diagnostic; the absolute numbers are what a user feels |
| M1 or M2 misses by ≤30% | **Run SPK-4b:** 2 further days, the same slice in Flutter, the same bar. Adopt whichever clears it. Slip the ADR to 2026-08-31 and say so |
| M1 or M2 misses by >30%, **or** M3/M4 fails, **or** M7/M8 fails | **Fully native, two codebases.** Re-scope v1 breadth in the same decision — a native two-platform v1 by one person means cutting screens, not cutting the capture path |
| M6 fails alone | Not a stack decision. Strip assets, re-measure, proceed |

M7 and M8 are non-negotiable under every branch: a stack that cannot durably persist a capture across
a process kill is disqualified regardless of how fast it starts.

---

## 7. Consequences, by branch

**If RN + Expo**

- One shared codebase for the ~80% of screens that are not capture; one language across app,
  functions and worker.
- Native modules to own and keep working: fsync/rename, Opus on iOS, the capture Activity/Scene, the
  share extension, and later two widget extensions with a second SQLCipher binding.
- EAS Update gives a JS-only hotfix lane; capture-path fixes still cut a store build. Do not plan
  around OTA for anything in `apps/mobile/native/`.
- Release: EAS Build internal channel + EAS Update; E2E via Detox or Maestro.

**If Flutter**

- Same native inventory as RN; `supabase_flutter` trails the reference client, so the auth edge cases
  in [`../sync-protocol.md`](../sync-protocol.md) §10.1 need explicit testing rather than inherited
  behaviour.
- No OTA lane at all — every change cuts a build. Budget release cadence accordingly.
- Release via Fastlane/Codemagic; E2E via `integration_test` + Patrol.

**If fully native**

- Best floor on every latency metric and the smallest binary; single SQLCipher binding per platform,
  so the P1 widget is modestly cheaper.
- Two codebases, two E2E suites, two release pipelines, every product change done twice. For a solo
  founder shipping both OSes in v1 this is the branch that forces a scope cut, and the ADR should say
  which screens are cut at the moment it is taken.
- No OTA lane.

**Under every branch**

- Capture surfaces stay native. The import-boundary lint, the socket-count assertion and the
  airplane-mode test from [`../architecture.md`](../architecture.md) §2.4 apply unchanged.
- `apps/mobile/` is not scaffolded until this ADR closes.

---

## 8. Evidence needed

| # | Evidence | Owner | When |
|---|---|---|---|
| E1 | SPK-4 measurement table: M1–M8 on LOW and iPhone SE 2020, 20 runs each | founder | 2026-08-24 |
| E2 | Native-shell control floor `F` for M1 and M2 — without it, M5 is unmeasurable | founder | 2026-08-24 |
| E3 | iOS Opus path confirmed working, with its binary-size cost | founder | 2026-08-24 |
| E4 | Directory-`fsync` native module working on both platforms | founder | 2026-08-24 |
| E5 | Share extension writes to the shared container without starting the runtime | founder | 2026-08-24 |
| E6 | Estimated incremental effort for the P1 widget under the chosen stack | founder | 2026-08-24 |
| E7 | EAS Build/Update cost at expected build volume (RN branch only) | founder | 2026-08-24 |

Until E1 and E2 exist, this ADR stays open and every other document stays stack-neutral.
