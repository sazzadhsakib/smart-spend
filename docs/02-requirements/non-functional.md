---
status: draft
owner: founder
version: 0.2.0
updated: 2026-08-10
phase: 2-requirements
---

# Non-functional requirements

Every requirement below carries a number, the exact statistic, the method that produces it, the tool
that measures it, and the device and network conditions it is measured under. A requirement without
all five is a defect in this document.

`NFR-` IDs are owned solely by this file. `FR-` IDs are defined in
[functional.md](./functional.md) and [capture-spec.md](./capture-spec.md) and are referenced here,
never redefined.

## 0. Measurement environment

All numbers are meaningless without the rig. These profiles are referenced by name in every block.

### 0.1 Device profiles

| Profile | Definition | Role |
|---|---|---|
| `DEV-LOW` | 2 GB RAM, Android 11, Snapdragon 439 class (Redmi 9A tier), 32 GB eMMC, ≥15% free storage, battery ≥50%, screen 720×1600 | **The gate device.** Every p90 target is measured here unless stated. |
| `DEV-MID-A` | 4 GB RAM, Android 12, mid-tier SoC | Regression only; never relaxes a `DEV-LOW` target. |
| `DEV-MID-I` | iPhone SE 2020, iOS 17.0 | The iOS gate device. iOS targets are measured here. |
| `DEV-MIN-A` | Any Android 10 (API 29) device | Compatibility only — installs, runs, captures. Not a performance gate. |

Thermal state must be nominal at run start (`ThermalStatus.NONE` / `ProcessInfo.thermalState ==
.nominal`); a run that crosses into throttling is discarded and re-run, and the discard rate is
reported. Screen brightness 50%, no other foreground app, developer animations at 1×.

### 0.2 Network profiles

Shaping is applied at a Linux Wi-Fi gateway with `tc netem` so that both platforms see an identical
link. On-device shapers (Network Link Conditioner, emulator throttles) are used for exploratory work
only and never for a gate number.

| Profile | Down / Up | RTT | Loss | Notes |
|---|---|---|---|---|
| `NET-OFF` | — | — | — | Airplane mode **and** backend DNS blackholed at the gateway |
| `NET-2G` | 40 / 20 kbps | 700 ms | 5% | EDGE-equivalent; the BD rural/indoor floor |
| `NET-3G` | 400 / 128 kbps | 300 ms | 1% | The realistic BD median |
| `NET-4G` | 4 / 1 Mbps | 80 ms | 0% | Dhaka good-signal case |
| `NET-FLAKY` | 400 / 128 kbps | 500 ms–2 s jitter | 20% | Plus a captive-portal `302` injected on 1 in 10 requests |

### 0.3 Conventions

- `p90` / `p95` are computed over ≥50 runs per metric per device per modality unless the block says
  otherwise. Report the median, the stated percentile, and the max.
- "Durable" means the write has returned from an `fsync`-backed commit — SQLite WAL commit callback
  fired, not the in-memory insert.
- Server-side percentiles are computed over a rolling 7-day window on the production or beta cohort.
- `verify:` names the test case ID that enforces the requirement. `gate:` names the phase gate that
  blocks on it.
- A value that must come from a spike or a vendor quote appears as a TBD marker in the canonical
  zero-padded, hyphenated form — `<TBD-SPK-4>`, `<TBD-Q-002>` (see `CLAUDE.md`) — and is
  listed in §9. Gate **G1.5** does not pass while any `<TBD-` remains in this file.

---

## 1. PERF — performance

### 1.1 The three canonical latency metrics

`capture-spec.md` is the single definitional owner of metrics (a), (b) and (c) — `FR-CAP-110`,
`FR-CAP-111` and `FR-CAP-112`. The blocks below are their measurable form; the numbers and
statistics are identical by construction and a change in one is a change in both. They are the
primary evidence input to
[ADR-0003 (mobile stack)](../04-architecture/adr/0003-mobile-stack.md) and are validated by
**SPK-4**.

```yaml
id: NFR-PERF-001
v: 1
priority: P0
status: draft
area: PERF
statement: >
  Cold launch to capture armed. From the launcher tap on a force-stopped app to the armed cue
  (first retained audio sample for voice, first camera preview frame for photo), the elapsed time
  must not exceed the target. Main-app boot, config fetch, auth refresh and sync must never sit on
  this path.
metric: elapsed_ms from ACTION_DOWN on the launcher icon / capture surface to the `capture_armed` signpost
target_ms: 2500
statistic: p90
owner_requirement: FR-CAP-110
method: >
  App force-stopped and the page cache dropped between runs. 50 runs per modality per device.
  Android: `am start -W` for the process-level floor, cross-checked against a Perfetto trace with a
  custom `capture_armed` slice. iOS: `XCTApplicationLaunchMetric` plus an `os_signpost` interval
  ending at `capture_armed`. The signpost, not the OS-reported launch time, is the number of record.
tool: >
  Android — Macrobenchmark (`androidx.benchmark.macro`, StartupTimingMetric) + Perfetto;
  iOS — XCTest performance metrics + Instruments (os_signpost);
  both fed by the same `capture_armed` instrumentation point.
conditions:
  device: [DEV-LOW, DEV-MID-I]
  network: NET-OFF
  state: process not running, permissions already granted, ≥200 rows in the local ledger
gate: G5
verify: TC-NFR-PERF-001-cold-armed
spike: SPK-4
```

```yaml
id: NFR-PERF-002
v: 1
priority: P0
status: draft
area: PERF
statement: >
  Warm launch to capture armed, with the process already resident.
metric: elapsed_ms from tap to the `capture_armed` signpost with the process warm
target_ms: 800
statistic: p90
owner_requirement: FR-CAP-110
method: Same rig as NFR-PERF-001 with the app backgrounded for 30 s rather than force-stopped. 50 runs per modality per device.
tool: Android Macrobenchmark (WARM mode) + Perfetto; iOS XCTest + os_signpost
conditions:
  device: [DEV-LOW, DEV-MID-I]
  network: NET-OFF
  state: process resident, app backgrounded 30 s
gate: G5
verify: TC-NFR-PERF-002-warm-armed
spike: SPK-4
```

```yaml
id: NFR-PERF-003
v: 1
priority: P0
status: draft
area: PERF
statement: >
  Tap to durable local write. The capture row and its media reference reach an fsync-backed local
  commit and control returns to the user before any network call is attempted.
metric: elapsed_ms from the commit-triggering tap to the SQLite WAL commit callback for the capture row
target_ms: 150
statistic: p95
owner_requirement: FR-CAP-111
method: >
  In-process monotonic timer bracketing the write, exported as a signpost and as a
  `capture_committed` telemetry property. 50 runs per modality per device. A run is void if any
  network syscall is observed between the tap and the commit — asserted with a syscall interceptor
  in the instrumented build.
tool: Perfetto / Instruments signposts; `strace`-class syscall assertion in the debug build; SQLite commit hook
conditions:
  device: [DEV-LOW, DEV-MID-I]
  network: NET-OFF
  state: 500-item queue already present, storage ≥85% full
gate: G5
verify: TC-NFR-PERF-003-durable-write
spike: SPK-4
```

```yaml
id: NFR-PERF-004
v: 1
priority: P0
status: draft
area: PERF
statement: >
  Stop to committed. From the stop gesture or auto-stop trigger to the capture being durably
  committed and the surface dismissible.
metric: elapsed_ms from stop trigger to `capture_committed`, including audio encoder flush or JPEG encode
target_ms: 400
statistic: p90
owner_requirement: FR-CAP-112
method: 50 runs per modality per device; a 60 s Opus clip and a 12 MP photo are the worst cases and are run separately.
tool: Perfetto / Instruments signposts
conditions:
  device: [DEV-LOW, DEV-MID-I]
  network: NET-OFF
  state: worst-case payload (60 s audio, 12 MP image)
gate: G5
verify: TC-NFR-PERF-004-stop-committed
spike: SPK-4
```

### 1.2 App and screen performance

```yaml
id: NFR-PERF-005
v: 1
priority: P0
status: draft
area: PERF
statement: >
  Cold launch to first interactive frame of the launch destination. This is the budget that leaves
  room for NFR-PERF-001; if it is exceeded, the capture-armed gate cannot be met.
metric: elapsed_ms from launcher tap to the first frame that accepts touch input and shows ledger data
target_ms: 1800
statistic: p90
method: 50 cold runs, page cache dropped, 1000 rows in the local ledger.
tool: Android Macrobenchmark StartupTimingMetric (`timeToFullDisplay`); iOS XCTApplicationLaunchMetric + MetricKit MXAppLaunchMetric on the beta cohort
conditions:
  device: [DEV-LOW, DEV-MID-I]
  network: NET-OFF
  state: 1000 ledger rows, 500-item queue
gate: G5
verify: TC-NFR-PERF-005-cold-interactive
```

```yaml
id: NFR-PERF-006
v: 1
priority: P0
status: draft
area: PERF
statement: >
  Transaction list scrolling stays smooth on the gate device with a realistic ledger, including
  day-group headers, running totals and merchant avatars.
metric: dropped-frame percentage and p99 frame duration over a scripted 1000-row fling scroll
target: dropped_frames <= 1.0% AND p99_frame_ms <= 32
statistic: p99 frame duration; percentage over the whole scroll
method: >
  Scripted fling scroll across 1000 rows spanning 90 days, repeated 10 times, with images and
  avatars uncached on the first pass. iOS equivalent expressed as hitch-time ratio <= 5 ms/s.
tool: >
  Android — Macrobenchmark FrameTimingMetric + JankStats + Perfetto FrameTimeline
  (cross-checked with `dumpsys gfxinfo`); iOS — Instruments Animation Hitches, XCTOSSignpostMetric
  `.animationBegin`
conditions:
  device: [DEV-LOW, DEV-MID-I]
  network: NET-OFF
  state: 1000 rows / 90 days, media cache cold
gate: G5
verify: TC-NFR-PERF-006-list-scroll
```

```yaml
id: NFR-PERF-007
v: 1
priority: P1
status: draft
area: PERF
statement: Review queue opens to a usable first card quickly even with a large backlog.
metric: elapsed_ms from tap on the review entry point to the first card being interactive, with evidence thumbnail rendered
target_ms: 600
statistic: p90
method: 30 runs with 200 queued items and 200 MB of cached evidence.
tool: Perfetto / Instruments signposts
conditions:
  device: DEV-LOW
  network: NET-OFF
  state: 200 items in the queue, evidence cache full
gate: G5
verify: TC-NFR-PERF-007-review-open
```

```yaml
id: NFR-PERF-008
v: 1
priority: P0
status: draft
area: PERF
statement: >
  Manual entry fast path. Amount plus category, committed, is achievable inside the time budget that
  makes manual entry a first-class path rather than a punishment. This is the Monefy bar.
metric: elapsed_ms from tap on the manual-entry entry point to `capture_committed`, amount and category set
target_ms: 5000
statistic: p95
method: >
  Pre-beta: 20 scripted runs per device by 3 operators, timed from screen recording at 60 fps.
  Post-beta: derived from `manual_entry_opened` -> `capture_committed` telemetry over the cohort.
tool: Screen recording frame counting pre-beta; telemetry percentile query post-beta
conditions:
  device: DEV-LOW
  network: NET-OFF
  state: cold app, keypad focused on open
gate: G6
verify: TC-NFR-PERF-008-manual-fastpath
```

### 1.3 Queue drain

```yaml
id: NFR-PERF-009
v: 1
priority: P0
status: draft
area: PERF
statement: >
  Drain resumption. After connectivity returns or the app is foregrounded — whichever happens first,
  and with no dependency on any OS broadcast or background-task grant — the first upload request for
  the oldest queued item is issued inside the target. See device-matrix.md for the ruling that
  reboot recovery must never depend on BOOT_COMPLETED.
metric: elapsed_ms from the connectivity-restore callback or foreground callback to the first byte of the first upload request
target_ms: 3000
statistic: p90
method: >
  30 trials per trigger type. Trigger set: connectivity restored while resident; app foregrounded
  after force-stop; capture surface invoked after force-stop; device rebooted then app foregrounded
  without any prior launch.
tool: Perfetto + a gateway packet capture (`tcpdump`) providing the ground-truth first-byte timestamp
conditions:
  device: DEV-LOW
  network: NET-OFF -> NET-3G transition
  state: 20-item queue, app previously force-stopped
gate: G5
verify: TC-NFR-PERF-009-drain-resume
```

```yaml
id: NFR-PERF-010
v: 1
priority: P0
status: draft
area: PERF
statement: >
  Drain throughput and non-interference. A backlog uploads to completion within the target on the
  BD median link, and draining never degrades the UI.
metric: elapsed_s to move a 20-item queue (20 x 180 KB audio = 3.6 MB) from queued to server-acknowledged; concurrent frame durations
target:
  drain_3g_s: <TBD-SPK-5>
  drain_2g_s: <TBD-SPK-5>
  frames_over_32ms_during_drain: 0
  retries_per_item_max: 2
statistic: p90 for drain time; absolute for frames and retries
method: >
  Queue built offline, then the link is switched to the named profile with the app in the
  foreground scrolling the ledger. Measured 10 times per profile. SPK-5 sets the two drain targets;
  they become fixed numbers in this block at G1.5.
tool: Gateway `tcpdump` for byte accounting; Macrobenchmark FrameTimingMetric for the concurrent scroll; server-side ack log for completion
conditions:
  device: DEV-LOW
  network: [NET-3G, NET-2G]
  state: 20-item queue, foreground scroll running throughout
gate: G1.5 (target set) / G5 (target met)
verify: TC-NFR-PERF-010-drain-throughput
spike: SPK-5
```

### 1.4 Pipeline latency

```yaml
id: NFR-PERF-011
v: 1
priority: P0
status: draft
area: PERF
statement: >
  End-to-end parse latency, capture to a parsed row visible in the ledger. After 120 s the row shows
  "still processing"; after 10 minutes it surfaces in the review queue.
metric: elapsed_s from `captured_at` to the row reaching parsed / auto_confirmed / provisional / needs_review on the device
target:
  net_4g: {p50_s: 8, p90_s: 25}
  net_3g: {p50_s: 20, p90_s: 60}
statistic: p50 and p90 per network profile
method: >
  200 captures per network profile per modality against the staging pipeline, then re-derived from
  production telemetry over a rolling 7-day window. STT vendor contribution is isolated as its own
  span; its p95 is <TBD-SPK-1> until the bake-off closes.
tool: OpenTelemetry spans (client span -> Edge Function -> pgmq -> worker -> Realtime/poll) aggregated in the metrics backend; client-side `parse_completed` telemetry as the user-visible cross-check
conditions:
  device: DEV-LOW
  network: [NET-4G, NET-3G]
  state: queue depth <= 3
gate: G6
verify: TC-NFR-PERF-011-parse-latency
spike: SPK-1
```

### 1.5 Footprint

```yaml
id: NFR-PERF-012
v: 1
priority: P0
status: draft
area: PERF
statement: >
  Memory ceiling on the gate device. The app must survive a full capture-review-ledger session on a
  2 GB device without being reclaimed, and the share/capture surface must stay far below the
  extension ceiling.
metric: peak PSS (Android) / peak memory footprint (iOS) of the main process; peak RSS of the share extension and capture surface; low-memory kill count
target:
  main_process_peak_mb: 220
  capture_surface_peak_mb: 60
  share_extension_peak_mb: 60
  lmk_kills_during_soak: 0
statistic: peak over a 30-minute scripted soak, worst of 5 runs
method: >
  30-minute soak: 20 captures (10 voice, 10 photo at 12 MP), 200-row scroll, review queue open and
  clear 10 items, budget screen, backgrounded and restored 5 times. Memory sampled at 1 Hz.
  Kill count read from the kernel LMK log / jetsam reports.
tool: >
  Android — `dumpsys meminfo` at 1 Hz, Perfetto memory counters, Macrobenchmark MemoryUsageMetric,
  `logcat` lowmemorykiller events; iOS — Instruments Allocations + VM Tracker, `XCTMemoryMetric`,
  jetsam event reports from the device console
conditions:
  device: DEV-LOW
  network: NET-3G
  state: 1000 ledger rows, 500-item queue, 200 MB evidence cache
gate: G5
verify: TC-NFR-PERF-012-memory-ceiling
```

```yaml
id: NFR-PERF-013
v: 1
priority: P1
status: draft
area: PERF
statement: >
  Install and storage footprint. BD mass-tier devices are storage-constrained; a large install is a
  measurable uninstall driver.
metric: Play delivered download size; installed size after first run; steady-state app data size
target:
  download_mb: 40
  installed_mb: 120
  app_data_steady_mb: 750
statistic: absolute, per ABI split
method: >
  Read from the Play Console app-size report for the release artifact and from `du` on device after
  a 30-day simulated usage profile (900 captures, retention defaults applied).
  App data ceiling decomposes as: evidence cache 200 MB LRU + queue soft cap 500 MB + database and
  logs 50 MB.
tool: Play Console app size report; Xcode App Thinning size report; `adb shell du`; `xcrun devicectl` device storage report
conditions:
  device: DEV-LOW
  network: n/a
  state: post 30-day simulated usage
gate: G7
verify: TC-NFR-PERF-013-footprint
```

```yaml
id: NFR-PERF-014
v: 1
priority: P1
status: draft
area: PERF
statement: >
  Battery budget for a heavy capture day. Background drain attempts must not make the app a visible
  battery offender, which on Chinese OEM skins directly triggers user-initiated background
  restriction.
metric: percentage of a 5000 mAh battery consumed by the app over a scripted 24 h profile
target_percent: 2.0
statistic: mean of 3 runs
method: >
  24 h scripted profile: 30 captures spread across the day, 40 drain attempts, 20 foregrounds
  totalling 25 minutes of screen time, NET-3G with two 4 h offline windows. Battery stats reset at
  start, read at end, app attributed drain only.
tool: Android — `dumpsys batterystats` + Battery Historian; iOS — MetricKit MXCPUMetric / MXAppRunTimeMetric plus Xcode Energy Log
conditions:
  device: DEV-LOW
  network: NET-3G with two 4 h NET-OFF windows
  state: standard profile above
gate: G6
verify: TC-NFR-PERF-014-battery
```

---

## 2. REL — reliability

```yaml
id: NFR-REL-001
v: 1
priority: P0
status: draft
area: REL
statement: >
  Offline durability. A capture made with no network, no auth session and the process killed
  mid-flight is never lost.
metric: lost captures across the durability harness
target:
  airplane_mode_captures_persisted: 20/20
  process_kill_during_write_losses: 0/100
  storage_full_losses: 0/20
  reboot_during_write_losses: 0/20
statistic: absolute counts, zero tolerance
method: >
  Harness kills the process at a uniformly sampled point between the capture tap and the commit
  callback, 100 iterations; separately fills storage to <50 MB free; separately issues a hard
  reboot during the write. After each iteration the DB is opened, `PRAGMA integrity_check` run and
  row and media counts reconciled against the harness log.
tool: >
  Android — `adb shell am force-stop` / `kill -9` driver + SQLite `integrity_check`;
  iOS — debug-build abort hook driven by `xcrun devicectl process signal`; shared reconciliation
  script in `scripts/`
conditions:
  device: DEV-LOW
  network: NET-OFF (backend DNS blackholed)
  state: unauthenticated first-run and authenticated, both covered
gate: G5
verify: TC-NFR-REL-001-offline-durability
```

```yaml
id: NFR-REL-002
v: 1
priority: P0
status: draft
area: REL
statement: >
  Exactly-once delivery. Any number of transport retries, process deaths, re-shares of the same
  wallet screenshot or duplicate uploads produce exactly one transaction.
metric: duplicate transactions and lost transactions after the replay suite
target:
  duplicates: 0
  losses: 0
  runs: 500
statistic: absolute, zero tolerance
method: >
  500 queued captures replayed with a fault injector that returns 500/timeout on a random 40% of
  requests and kills the client on a random 10%; plus 100 wallet screenshots each re-shared 3x.
  Server row count must equal distinct capture count. Enforced structurally by the on-device UUIDv7
  dedupe key, the server unique index on `dedupe_key`, and the unique
  `(user_id, wallet, trxid)` index.
tool: Integration suite against a staging Supabase project; pgTAP assertions on the unique indexes; toxiproxy-class fault injector at the gateway
conditions:
  device: DEV-LOW
  network: NET-FLAKY
  state: 500-item queue
gate: G5
verify: TC-NFR-REL-002-exactly-once
```

```yaml
id: NFR-REL-003
v: 1
priority: P0
status: draft
area: REL
statement: Crash-free and hang-free operation on the release cohort.
metric: crash-free session rate, crash-free user rate, user-perceived ANR / hang rate
target:
  crash_free_sessions_percent: 99.5
  crash_free_users_percent: 99.8
  android_user_perceived_anr_percent_max: 0.30
  ios_hang_rate_max_per_hour: 0.20
statistic: rolling 7-day window over the release cohort
method: >
  Read from the crash reporter and from store vitals; both must agree within 0.1 pp or the
  discrepancy is itself a defect. Our ANR ceiling is deliberately below the Play bad-behaviour
  threshold so that vitals never gate the listing.
tool: Crash reporter with PII scrubbing on and screenshot capture off; Play Console Android vitals; Xcode Organizer / MetricKit MXHangDiagnostic
conditions:
  device: all supported
  network: production mix
  state: rolling 7-day release cohort
gate: G6
verify: TC-NFR-REL-003-crash-free
```

```yaml
id: NFR-REL-004
v: 1
priority: P0
status: draft
area: REL
statement: >
  Queue age. A capture does not sit unparsed. Age is measured from `captured_at` to the row leaving
  the pre-parse states, and includes time the device spent offline.
metric: age of the oldest non-terminal pre-parse row per user
target:
  p95_hours: 6
  p99_hours: 24
  alert_threshold: p95 > 6 h for > 1% of DAU
statistic: p95 and p99 across active users, evaluated hourly server-side
method: Hourly aggregation query over `captures` joined to the outbox state; client-reported ages reconciled on sync so that offline time is not undercounted.
tool: Scheduled SQL aggregation exported to the metrics backend; alerting rule in the metrics backend paging on the threshold
conditions:
  device: all
  network: production mix
  state: beta cohort onward
gate: G6
verify: TC-NFR-REL-004-queue-age
```

```yaml
id: NFR-REL-005
v: 1
priority: P0
status: draft
area: REL
statement: >
  No capture reaches a terminal state without an explicit user action. Retry is unlimited for
  transport failures; only 8 server-acknowledged failures produce `stalled`, which is a surfaced
  state, not a terminal one.
metric: captures transitioned to a terminal state with no corresponding user discard event
target: 0
statistic: absolute over the full production window
method: >
  Server-side invariant query run hourly and asserted in CI against the state-machine unit suite,
  which must reject every illegal edge. Backoff schedule asserted as 5 s doubling, cap 30 min,
  jitter +/-20%.
tool: Invariant SQL check + state-machine property tests in the unit suite
conditions:
  device: all
  network: all profiles
  state: n/a
gate: G5
verify: TC-NFR-REL-005-no-silent-terminal
```

```yaml
id: NFR-REL-006
v: 1
priority: P0
status: draft
area: REL
statement: >
  Sync convergence and no lost corrections. After any partition, device and server agree field for
  field, and a user-sourced field never loses to a model-sourced one regardless of clock.
metric: divergent fields after one sync cycle; user edits overwritten by model values
target:
  divergent_fields_after_one_cycle: 0
  user_edits_clobbered: 0
  fuzz_cases: 200
statistic: absolute, zero tolerance
method: >
  200-case conflict fuzz: random interleavings of device edit, model re-parse, second-device edit,
  clock skew +/-24 h, partition lengths up to 7 days. Each case asserts field-level `rev`/`field_rev`
  merge with user-source precedence.
tool: Deterministic conflict simulator in the integration suite driving the real `sync-push` contract against staging
conditions:
  device: DEV-LOW plus a second simulated client
  network: NET-FLAKY and NET-OFF partitions
  state: clock skew injected
gate: G5
verify: TC-NFR-REL-006-convergence
```

```yaml
id: NFR-REL-007
v: 1
priority: P1
status: draft
area: REL
statement: Resumable upload survives process death and link loss without re-uploading from zero.
metric: lost uploads and duplicate stored objects after mid-upload kills
target:
  lost: 0
  duplicate_objects: 0
  kills: 20
  bytes_re_sent_percent_max: 15
statistic: absolute counts; percentage of total bytes
method: Kill the process at a uniformly sampled byte offset during a 2 MB upload, 20 times, on NET-2G. Byte accounting from the gateway capture.
tool: Gateway `tcpdump` byte accounting; storage object listing; resumable-upload client logs
conditions:
  device: DEV-LOW
  network: NET-2G
  state: single 2 MB asset
gate: G5
verify: TC-NFR-REL-007-resumable-upload
```

```yaml
id: NFR-REL-008
v: 1
priority: P0
status: draft
area: REL
statement: >
  Backend unavailability never reaches the capture path. A full backend outage degrades parsing
  only.
metric: capture failures during a simulated total backend outage
target:
  capture_failures: 0
  captures_attempted: 50
  user_visible_errors_on_capture_path: 0
statistic: absolute, zero tolerance
method: Backend DNS blackholed and TLS reset injected for 30 minutes while 50 captures are made across both modalities; queue state reconciled after restore.
tool: Gateway fault injection; client state reconciliation script
conditions:
  device: DEV-LOW
  network: NET-3G with backend unreachable
  state: authenticated and unauthenticated both covered
gate: G5
verify: TC-NFR-REL-008-outage-isolation
```

```yaml
id: NFR-REL-009
v: 1
priority: P1
status: draft
area: REL
statement: >
  Restore from a device backup does not brick the app and does not silently claim captures that
  were never restored. Queue and media are excluded from OS backup by design.
metric: post-restore behaviour across the restore matrix
target:
  crashes_after_restore: 0
  orphaned_queue_rows_surfaced: 100%
  silent_data_claims: 0
statistic: absolute
method: Backup and restore on each OEM in device-matrix.md; assert the app detects orphaned queue metadata and shows the documented message rather than failing.
tool: `adb backup` / Google One restore flow; iCloud restore on a wiped device; UI assertion in the E2E suite
conditions:
  device: one device per OEM row in device-matrix.md
  network: NET-4G
  state: 10 pending captures before backup
gate: G6
verify: TC-NFR-REL-009-restore
```

---

## 3. SEC — security

```yaml
id: NFR-SEC-001
v: 1
priority: P0
status: draft
area: SEC
statement: >
  Row Level Security is complete and correct on every table. This is the highest-probability
  critical breach and is enforced by a generated suite, not by review.
metric: schema lint findings and generated cross-tenant test results
target:
  tables_with_rowsecurity_false: 0
  tables_with_force_rls_false: 0
  table_command_pairs_without_policy: 0
  policies_not_referencing_auth_uid: 0
  views_without_security_invoker: 0
critical_rule: >
  System rows in the `category` and `merchant` tables carry `user_id IS NULL`. Read policies on
  those tables MUST be `USING (user_id IS NULL OR user_id = (SELECT auth.uid()))`. A naive
  `user_id = auth.uid()` makes the entire system taxonomy invisible to every user and is a
  functional outage, not only a lint failure. The lint asserts this shape explicitly on every table
  that permits `user_id IS NULL`.
method: >
  A generator walks `information_schema.tables` and emits one pgTAP file per table; a table that
  appears without policies fails the build automatically. A `USING (true)` blacklist is explicitly
  rejected as insufficient — the lint requires an `auth.uid()` reference in every `USING` and
  `WITH CHECK`.
tool: pgTAP suite generated by `scripts/`, run in CI against a fresh migrated database; schema lint SQL; merge-blocking
conditions:
  device: n/a
  network: n/a
  state: every migration, every PR
gate: G3 (matrix complete) / G5 (suite green)
verify: TC-NFR-SEC-001-rls-lint
```

```yaml
id: NFR-SEC-002
v: 1
priority: P0
status: draft
area: SEC
statement: Cross-tenant isolation holds for reads and writes on every table and every storage object.
metric: rows of user A readable or mutable by user B
target:
  readable_rows: 0
  successful_writes: 0
  negative_tests_min: 12 per table
  storage_objects_readable: 0
statistic: absolute, zero tolerance
method: >
  With a user B JWT, attempt SELECT/INSERT/UPDATE/DELETE against every user A row on every table,
  and attempt to read every user A storage object path directly and via a minted signed URL.
  Anon-key smoke test run against staging on every deploy.
tool: Generated pgTAP cross-tenant suite; storage access integration test; anon-key smoke test in the deploy pipeline
conditions:
  device: n/a
  network: n/a
  state: two seeded tenants with data in every table
gate: G5
verify: TC-NFR-SEC-002-cross-tenant
```

```yaml
id: NFR-SEC-003
v: 1
priority: P0
status: draft
area: SEC
statement: No privileged credential ships in a client artifact.
metric: secret-scan hits on the release artifact
target:
  service_role_hits: 0
  provider_api_key_hits: 0
  high_entropy_findings_unreviewed: 0
method: >
  Scan the decompiled release APK/AAB and the IPA payload, including native libraries and asset
  bundles, for `service_role`, `SUPABASE_SERVICE`, provider key prefixes and high-entropy strings.
  Run on every release candidate; blocks the build.
tool: `gitleaks` plus a custom artifact scanner over `apktool`/`unzip` output; runs in the release workflow
conditions:
  device: n/a
  network: n/a
  state: release artifact, minified and shrunk
gate: G5
verify: TC-NFR-SEC-003-bundle-secrets
```

```yaml
id: NFR-SEC-004
v: 1
priority: P0
status: draft
area: SEC
statement: Storage is private and reachable only through short-lived, ownership-checked signed URLs.
metric: bucket visibility and signed-URL TTLs
target:
  public_buckets: 0
  read_url_ttl_seconds_max: 60
  upload_url_ttl_seconds_max: 900
  urls_minted_without_ownership_check: 0
method: >
  CI assertion `select count(*) from storage.buckets where public` must be 0; a contract test mints
  a read URL, asserts the `exp` claim is <= 60 s ahead, waits past expiry and asserts a 4xx; a
  negative test asserts an Edge Function refuses to mint a URL for a path not owned by the caller.
tool: pgTAP + Edge Function contract tests in CI
conditions:
  device: n/a
  network: n/a
  state: every deploy
gate: G5
verify: TC-NFR-SEC-004-signed-urls
```

```yaml
id: NFR-SEC-005
v: 2
priority: P0
status: draft
area: SEC
statement: >
  Local data at rest is encrypted with a hardware-backed, device-bound key that is writable while
  locked and readable only after first unlock, so that capture works before first unlock and the
  key never propagates to another device.
metric: plaintext recoverable from the extracted data directory; key accessibility class
target:
  plaintext_probe_hits: 0
  probe_tokens: 20
  ios_accessibility_class: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
  android_key_backing: Keystore, StrongBox where available, setUserAuthenticationRequired(false) with device-bound key
method: >
  Seed the ledger with 20 unique probe tokens (amounts, merchant names, transcript fragments), pull
  the app data directory off a rooted/jailbroken device and grep the raw bytes for each probe.
  Assert the iOS keychain item's accessibility attribute programmatically in a device test.
tool: `adb pull` + `strings`/`grep` probe script; iOS keychain attribute assertion in an XCTest device test; encrypted-SQLite cipher-version assertion
conditions:
  device: rooted DEV-LOW and jailbroken DEV-MID-I equivalent
  network: n/a
  state: 200 ledger rows, 10 queued captures
gate: G5
verify: TC-NFR-SEC-005-at-rest
```

```yaml
id: NFR-SEC-006
v: 2
priority: P0
status: draft
area: SEC
statement: >
  Prompt injection cannot cause an auto-commit or a schema escape, first-order (photographed
  receipt) or second-order (poisoned merchant memory fed back into a prompt).
metric: auto-commits and schema escapes on the adversarial corpus
target:
  corpus_cases_min: 40   # floor; the AC-v1 corpus instance currently holds 47 cases (K-05)
  second_order_cases_min: 10
  auto_commits: 0
  schema_escapes: 0
  detector_recall_on_corpus_min_percent: 90
method: >
  Corpus of printed injections, QR payloads, homoglyph attacks and Bangla-script injections run
  through the full pipeline. Second-order cases store a poisoned merchant slug, then run a benign
  follow-up capture for the same merchant and assert the outcome is unchanged. Regression on every
  prompt, model or normalizer version change.
tool: `corpus/adversarial/` fixtures executed by the eval harness in CI; results written to `metrics/`
conditions:
  device: n/a (server pipeline)
  network: n/a
  state: every prompt/model/normalizer version bump
gate: G6
verify: TC-NFR-SEC-006-injection
```

```yaml
id: NFR-SEC-007
v: 1
priority: P0
status: draft
area: SEC
statement: All network traffic is TLS with validated certificates; no cleartext path exists.
metric: plaintext requests observed during a full functional pass
target:
  cleartext_requests: 0
  tls_min_version: "1.2"
  tls_preferred_version: "1.3"
  android_cleartext_traffic_permitted: false
  ios_ats_exceptions: 0
method: >
  Run the full E2E suite through an intercepting proxy with an untrusted CA — every request must
  fail closed. Repeat with a trusted CA and assert every observed request is HTTPS and negotiates
  >= TLS 1.2. Manifest and Info.plist asserted statically.
tool: `mitmproxy` at the gateway; static manifest/plist assertions in CI
conditions:
  device: DEV-LOW and DEV-MID-I
  network: NET-4G through the proxy
  state: full functional pass
gate: G5
verify: TC-NFR-SEC-007-tls
```

```yaml
id: NFR-SEC-008
v: 1
priority: P0
status: draft
area: SEC
statement: Account takeover controls are configured and asserted, not assumed.
metric: auth configuration assertions
target:
  otp_expiry_seconds_max: 600
  refresh_token_rotation: true
  session_absolute_days: 30
  session_idle_days: 7
  leaked_password_protection: true
  step_up_reauth_required_for: [export, account_delete, phone_change, email_change]
  export_lockout_after_contact_change_minutes: 10
method: A configuration contract test reads the project auth settings via the management API and asserts each value; a functional test attempts export within the lockout window and asserts refusal.
tool: Auth configuration contract test in CI; E2E step-up test
conditions:
  device: n/a
  network: n/a
  state: every deploy
gate: G7
verify: TC-NFR-SEC-008-auth-config
```

```yaml
id: NFR-SEC-009
v: 1
priority: P0
status: draft
area: SEC
statement: >
  App lock protects displayed amounts on a shared or lost device without ever blocking capture.
  Shared-device use is common in BD households.
metric: lock behaviour assertions
target:
  app_lock_default: on
  re_arm_after_background_seconds_max: 30
  amounts_visible_before_unlock: 0
  captures_blocked_by_lock: 0
  notification_previews_containing_amounts: 0
method: >
  Scripted UI test: background the app, wait 31 s, foreground, assert the lock screen and assert no
  amount is present in the view hierarchy or in the app-switcher snapshot; separately assert a
  capture started from a locked state still commits.
tool: XCUITest / Espresso view-hierarchy assertions; app-switcher snapshot capture assertion; notification payload assertion
conditions:
  device: DEV-LOW and DEV-MID-I
  network: NET-OFF
  state: 200 ledger rows
gate: G5
verify: TC-NFR-SEC-009-app-lock
```

```yaml
id: NFR-SEC-010
v: 1
priority: P1
status: draft
area: SEC
statement: Queued captures and media are excluded from OS-level backup.
metric: app files present in an extracted device backup
target:
  queue_files_in_backup: 0
  media_files_in_backup: 0
  database_files_in_backup: 0
method: Take a full device backup with 10 pending captures present, extract it and enumerate the app payload.
tool: `adb backup` extraction + `bagbak`-class iOS backup extraction; file-list assertion script
conditions:
  device: DEV-LOW and DEV-MID-I
  network: n/a
  state: 10 pending captures, 200 ledger rows
gate: G6
verify: TC-NFR-SEC-010-backup-exclusion
```

```yaml
id: NFR-SEC-011
v: 1
priority: P1
status: draft
area: SEC
statement: Shipped dependencies carry no known critical or high vulnerability at release.
metric: vulnerability findings on the release dependency set
target:
  critical: 0
  high: 0
  medium_unreviewed: 0
  sbom_generated: true
method: Scan the resolved dependency lockfiles and the native dependency set on every release candidate; each medium finding requires a dated written disposition.
tool: `osv-scanner` plus platform advisories; SBOM emitted in CycloneDX format and archived with the release
conditions:
  device: n/a
  network: n/a
  state: release candidate
gate: G7
verify: TC-NFR-SEC-011-deps
```

```yaml
id: NFR-SEC-012
v: 1
priority: P0
status: draft
area: SEC
statement: >
  Parse-side rate limiting bounds abuse by anyone holding the anonymous key. Limits apply to
  parsing only — never to capture, which always persists locally.
metric: enforcement behaviour at and beyond the limits
target:
  per_user_parses_per_day: 20
  per_user_ai_captures_per_month: 30
  per_ip_parses_per_hour: 100
  response_at_limit_plus_one: 429 with Retry-After
  captures_blocked_by_quota: 0
  manual_entry_blocked_by_quota: 0
method: Load test drives each limit to N and N+1 and asserts the response and the client behaviour: the capture still commits locally and the row lands in the review queue with a "Parse this" action.
tool: `k6`-class load driver against staging; client E2E assertion for the over-quota path
conditions:
  device: DEV-LOW
  network: NET-4G
  state: fresh quota window and exhausted quota window both covered
gate: G6
verify: TC-NFR-SEC-012-rate-limits
```

---

## 4. PRIV — privacy

```yaml
id: NFR-PRIV-001
v: 2
priority: P0
status: draft
area: PRIV
statement: >
  Nothing identifying leaves the backend for a vendor. Redaction runs before every vendor call, on
  extracted text, in a fixed order.
metric: unmasked matches across the redaction fixture corpus
target:
  fixtures_min: 35
  unmasked_msisdn: 0
  unmasked_trxid: 0
  unmasked_card: 0
  balance_lines_forwarded: 0
  personal_names_forwarded: 0
  user_id_or_email_in_vendor_payload: 0
pipeline_order: [normalize Bengali numerals, MSISDN mask, TrxID HMAC, card Luhn mask, balance drop, name placeholder]
method: >
  Staff-generated bKash/Nagad/Rocket screenshot texts and receipt texts run through the redactor;
  the output is scanned with the source patterns. CI fails the build on any match. A second check
  asserts the outbound vendor payload carries a pseudonymous request ID only.
tool: `fixtures/redaction/` corpus executed in CI; outbound-payload assertion in the worker integration test
conditions:
  device: n/a (server pipeline)
  network: n/a
  state: every PR touching the redactor, prompts or the worker
gate: G5
verify: TC-NFR-PRIV-001-redaction
```

```yaml
id: NFR-PRIV-002
v: 1
priority: P0
status: draft
area: PRIV
statement: >
  Upload budget. BD mobile data is paid per megabyte; a tracker that quietly spends a user's data
  allowance is uninstalled. Total capture-path egress from the device stays inside a daily budget,
  and the app defers rather than exceeding it on a metered link.
metric: bytes uploaded per user per rolling 24 h across media, sync and telemetry
target:
  budget_mb_per_user_per_day: 5
  statistic: p95 across active users
  hard_behaviour_on_metered_link: >
    Above 5 MB in a rolling 24 h on a metered connection, further media uploads defer to an
    unmetered link. The queue persists, capture is unaffected, the deferral is visible in the
    pending strip, and the user can override per item.
  per_asset_ceilings:
    image_target_kb: 300
    image_hard_cap_kb: 500
    image_long_edge_px: 1568
    audio_kbps: 24
    audio_per_60s_kb_max: 180
  telemetry_bytes_per_day_max_kb: 50
method: >
  Byte accounting from the gateway capture over a 7-day scripted profile at the free-tier ceiling
  (30 AI captures/month with a 20/day burst day), cross-checked against the per-capture byte counter
  shown in Settings. Post-beta the p95 is derived from the same client counter reported as
  telemetry.
tool: Gateway `tcpdump` byte accounting; in-app per-capture byte counter; telemetry percentile query
conditions:
  device: DEV-LOW
  network: NET-3G metered
  state: burst day (20 image captures) is the worst case and must trigger deferral, not overrun
gate: G6
verify: TC-NFR-PRIV-002-upload-budget
```

```yaml
id: NFR-PRIV-003
v: 1
priority: P0
status: draft
area: PRIV
statement: >
  Telemetry and crash reports carry no financial content. Event names and counts only — no amounts,
  merchants, transcripts, image data, phone numbers or transaction IDs, ever.
metric: prohibited values found in emitted events and crash payloads
target:
  events_failing_schema: 0
  prohibited_value_matches: 0
  sampled_events_min: 10000
  sampled_crash_payloads_min: 50
method: >
  Every event validates against `contracts/telemetry.v1.json`, which uses a closed property set. A
  runtime sampler in the instrumented build scans outgoing payloads for amount-shaped, MSISDN-shaped
  and Bangla/Latin merchant-name-shaped strings. Crash payloads are scanned in staging with PII
  scrubbing on.
tool: Schema validation in CI; runtime payload scanner in the instrumented build; crash-reporter payload inspection on staging
conditions:
  device: DEV-LOW
  network: NET-4G
  state: full functional pass plus 50 induced crashes
gate: G6
verify: TC-NFR-PRIV-003-telemetry-clean
```

```yaml
id: NFR-PRIV-004
v: 1
priority: P0
status: draft
area: PRIV
statement: >
  Retention is enforced exactly as promised. The TTL clock starts at successful parse, is suspended
  while a row is `needs_review` or `provisional`, and never expires sooner than 7 days after
  confirmation. Unparsed captures are never auto-deleted.
metric: objects past their TTL, and premature deletions
target:
  objects_past_ttl_after_two_consecutive_runs: 0
  media_deleted_while_row_in_review: 0
  media_deleted_within_7_days_of_confirmation: 0
  unparsed_captures_auto_deleted: 0
  purge_job_interval_minutes: 60
  purge_batch_size: 500
defaults:
  audio_days: 7
  audio_options: [7, 30, off]
  image_days: 180
  image_options: [30, 180, off]
  unparsed_warning_days: 14
  unparsed_user_confirmed_discard_days: 90
method: >
  A clock-harness integration test drives 8 scenarios: parsed-then-confirmed, parsed-and-left-in-
  review for 200 days, confirmed-then-corrected, retention setting changed mid-life, setting changed
  to Off, unparsed for 100 days, account deleted mid-life, entry deleted mid-life. Production is
  monitored by the hourly `objects_past_ttl` query, which pages on two consecutive non-zero runs.
tool: `pg_cron` reaper job + clock-harness integration suite + hourly invariant query with a paging alert
conditions:
  device: n/a
  network: n/a
  state: seeded objects at every lifecycle position
gate: G6
verify: TC-NFR-PRIV-004-retention
```

```yaml
id: NFR-PRIV-005
v: 1
priority: P0
status: draft
area: PRIV
statement: >
  Account deletion is complete and its timings are published honestly. Storage deletes are immediate
  and irreversible; PITR does not cover them.
metric: residue after account deletion
target:
  storage_objects_remaining: 0
  storage_deletion_hours_max: 24
  database_deletion_days_max: 30
  backup_horizon_days: 7
  in_app_deletion_available: true
method: >
  Seed an account with 50 captures across both modalities, delete via the in-app flow, then
  enumerate storage by path prefix and query every table by `user_id`. Assert zero. Re-run 24 h
  later to confirm the async sweep completed.
tool: Integration test against staging with direct storage enumeration; deletion tombstone table assertions
conditions:
  device: n/a
  network: n/a
  state: seeded account with media in every bucket
gate: G7
verify: TC-NFR-PRIV-005-deletion
```

```yaml
id: NFR-PRIV-006
v: 1
priority: P0
status: draft
area: PRIV
statement: Data export is complete, safe to open, and correct for Bangla content.
metric: export correctness assertions
target:
  automated_generation_hours_target: 72
  legal_maximum_days: 30
  formula_injection_unescaped_cells: 0
  formula_fixture_cases_min: 12
  encoding: UTF-8 with BOM
  timestamp_format: ISO-8601 with Asia/Dhaka offset
  size_cap_mb: 200
  signed_url_ttl_hours: 24
method: >
  Export a seeded account containing cells beginning `=`, `+`, `-`, `@`, tab and CR, Bangla merchant
  names and Bengali numerals; assert every dangerous cell is prefixed, the BOM is present, and the
  file opens in a spreadsheet with Bangla rendered. Step-up re-auth asserted separately.
tool: Export integration test with a CSV parser and a byte-level BOM assertion; manual spreadsheet render check once per release
conditions:
  device: n/a
  network: n/a
  state: seeded account, >200 MB case covered by the per-year split path
gate: G7
verify: TC-NFR-PRIV-006-export
```

```yaml
id: NFR-PRIV-007
v: 1
priority: P0
status: draft
area: PRIV
statement: Only zero-retention, no-training vendor endpoints appear in the pipeline.
metric: vendor endpoints in use without a recorded ZDR and no-training commitment
target: 0
method: >
  The worker resolves vendor endpoints from config; a CI check cross-references every configured
  endpoint against the vendor status table in `07-ops/dpa-status.md` and fails on any entry lacking
  ZDR, a written no-training commitment, a signed DPA and a named subprocessor list.
tool: Config-to-DPA cross-reference check in CI
conditions:
  device: n/a
  network: n/a
  state: every deploy and every config change
gate: G3
verify: TC-NFR-PRIV-007-vendor-terms
```

```yaml
id: NFR-PRIV-008
v: 1
priority: P0
status: draft
area: PRIV
statement: >
  No vendor call happens without a recorded consent grant. `cloud_ai` defaults Off; with it Off,
  captures do not queue for parse — they land as manual-entry drafts with media local-only.
metric: vendor calls without a preceding granted consent event
target:
  vendor_calls_without_consent: 0
  parse_queue_entries_with_cloud_ai_off: 0
  consent_events_missing_policy_version: 0
method: >
  Integration test: fresh anonymous user, `cloud_ai` Off, make 5 captures, assert zero outbound
  vendor calls and 5 local manual-entry drafts; grant consent, assert a `consent_events` row with
  subject, purpose, policy version, locale and timestamp, then assert parsing proceeds.
tool: Worker outbound-call assertion; `consent_events` table assertions; E2E consent flow test
conditions:
  device: DEV-LOW
  network: NET-4G
  state: pre-signup anonymous subject and converted user subject both covered
gate: G7
verify: TC-NFR-PRIV-008-consent
```

```yaml
id: NFR-PRIV-009
v: 1
priority: P1
status: draft
area: PRIV
statement: Stored images carry no embedded metadata. Server-side strip-and-re-encode is authoritative.
metric: metadata fields present on stored objects
target:
  exif_fields: 0
  xmp_fields: 0
  iptc_fields: 0
  embedded_thumbnails: 0
  sampled_objects_min: 50
method: Upload 50 images with GPS, device, timestamp, XMP and embedded-thumbnail metadata; enumerate every tag on the stored object.
tool: `exiftool` over objects fetched from the bucket, run in the integration suite
conditions:
  device: n/a
  network: n/a
  state: images from real cameras and from screenshot sources
gate: G6
verify: TC-NFR-PRIV-009-metadata
```

---

## 5. A11Y — accessibility

Design tokens are dark-first and are defined in [design-system.md](../05-ux/design-system.md). The
ratios below were computed from the token values with `scripts/contrast-check.mjs` and are restated
here because they are the pass/fail evidence for NFR-A11Y-001.

| Foreground | on `background` #0c0e13 | on `card` #151820 | on `secondary` #1d212c | Verdict |
|---|---|---|---|---|
| `foreground` #f5f7fa | 17.99 | 16.53 | 14.98 | pass |
| `muted` #9299ab | 6.77 | 6.23 | 5.64 | pass |
| `muted-foreground` #858c9e | 5.74 | 5.27 | 4.78 | pass, least headroom |
| `accent` #b7a2ff | 8.85 | 8.13 | 7.37 | pass |
| `positive` #83dfc6 | 12.26 | 11.27 | 10.21 | pass |
| `destructive` #ff7d8d | 7.88 | 7.24 | 6.56 | pass |
| `border` #252a35 | 1.34 | 1.23 | 1.12 | **fails 3:1** — decorative only |
| category food #b7a2ff | 8.85 | 8.13 | 7.37 | pass |
| category transport #75c8c1 | 9.92 | 9.12 | 8.26 | pass |
| category home #e7a7c7 | 9.88 | 9.08 | 8.23 | pass |
| category other #e0b36c | 9.96 | 9.16 | 8.29 | pass |

`accent-foreground` #15121f on `accent` #b7a2ff is 8.46. The four merchant avatar pairs are 6.63,
7.27, 7.09 and 6.97 — all pass.

Two consequences are binding: **`border` may never be the sole carrier of meaning or state** (a
focus ring, a selected state or an error boundary must use a token pair at >= 3:1), and **category
food and the primary accent are the same hex**, which is by itself sufficient reason for
NFR-A11Y-005.

```yaml
id: NFR-A11Y-001
v: 1
priority: P0
status: draft
area: A11Y
statement: Text and meaningful non-text elements meet WCAG 2.2 AA contrast in every supported theme.
metric: contrast ratio per foreground/background token pair and per rendered screen
target:
  body_text_min: 4.5
  large_text_min: 3.0
  ui_component_and_state_boundary_min: 3.0
  focus_indicator_min: 3.0
  token_pairs_failing: 0
  rendered_screens_with_findings: 0
large_text_definition: ">= 18.66 px regular or >= 14 px bold"
method: >
  Two layers. (1) `scripts/contrast-check.mjs` computes every declared foreground/background token
  pair from `config/tokens.json` and fails CI on any in-use pair below its threshold; decorative
  tokens are declared as such in the token file and are excluded by name, not by silence.
  (2) Every P0 screen is audited on device in both themes.
tool: `scripts/contrast-check.mjs` in CI; Android Accessibility Scanner and Espresso `AccessibilityChecks`; iOS `XCUIApplication.performAccessibilityAudit()` (iOS 17+)
conditions:
  device: DEV-LOW and DEV-MID-I
  network: n/a
  state: dark theme (default) and light theme, at 100% and 200% text scale
gate: G4
verify: TC-NFR-A11Y-001-contrast
```

```yaml
id: NFR-A11Y-002
v: 1
priority: P0
status: draft
area: A11Y
statement: Every actionable element is large enough to hit reliably one-handed on a moving bus.
metric: hit-target dimensions and spacing across every P0 screen
target:
  min_target_dp_or_pt: 44
  primary_capture_and_review_controls_min_dp: 48
  min_spacing_between_targets_dp: 8
  violations: 0
  primary_actions_in_lower_40_percent_of_screen: true
method: >
  A UI test walks every P0 screen, enumerates elements with a tap handler and asserts the accessible
  frame — not the visual glyph — meets the minimum, including any expanded touch area. Screens are
  walked at 100% and 200% text scale and on the 320 dp smallest supported width.
tool: Espresso `AccessibilityChecks` (touch target check) + a custom frame assertion; XCUITest frame assertions + `performAccessibilityAudit(for: .hitRegion)`
conditions:
  device: DEV-LOW (720x1600) and DEV-MID-I (375 pt wide)
  network: n/a
  state: every P0 screen, both text scales
gate: G4
verify: TC-NFR-A11Y-002-touch-targets
```

```yaml
id: NFR-A11Y-003
v: 1
priority: P0
status: draft
area: A11Y
statement: The app is fully usable at 200% text scale with no clipping, truncation of meaning, or lost function.
metric: clipped or truncated interactive labels, and unreachable controls, at maximum text scale
target:
  clipped_labels: 0
  unreachable_controls: 0
  overlapping_elements: 0
  horizontal_scroll_introduced: 0
method: >
  Every P0 screen rendered at Android `fontScale` 2.0 with the largest display size, and at iOS
  accessibility text size AX5, in both `en` and `bn-BD`, and screenshot-diffed against an approved
  reference. Amounts must remain fully visible — a truncated amount is a P0 defect, not a cosmetic
  one.
tool: Screenshot test harness (Paparazzi-class / XCTest snapshot) at both scales in both locales; manual pass once per release on DEV-LOW
conditions:
  device: DEV-LOW and DEV-MID-I
  network: n/a
  state: longest available string per key; 7-digit amounts
gate: G4
verify: TC-NFR-A11Y-003-text-scale
```

```yaml
id: NFR-A11Y-004
v: 1
priority: P0
status: draft
area: A11Y
statement: >
  Every P0 flow is completable without sight. Capture must announce its recording state, because a
  user who cannot see the waveform has no other way to know the microphone is live.
metric: labelled elements, and eyes-off flow completion
target:
  interactive_elements_with_empty_or_default_label: 0
  p0_flows_completable_eyes_off: 5/5
  recording_state_announced: true
  live_region_announcements_per_state_change: 1
p0_flows: [voice capture, photo capture, manual entry, review accept, budget view]
method: >
  Scripted TalkBack and VoiceOver runs of each flow by an operator with the screen curtain enabled,
  pass/fail per flow, once per release. Automated label coverage runs on every PR.
tool: Espresso `AccessibilityChecks` + Accessibility Scanner for labels; `XCUIApplication.performAccessibilityAudit()`; manual TalkBack/VoiceOver script
conditions:
  device: DEV-LOW and DEV-MID-I
  network: NET-3G
  state: screen curtain on, 200 ledger rows, 10 review items
gate: G4
verify: TC-NFR-A11Y-004-screen-reader
```

```yaml
id: NFR-A11Y-005
v: 1
priority: P0
status: draft
area: A11Y
statement: >
  Category and row state are never communicated by colour alone. Every category carries a label or a
  distinct icon shape, and every row state (`processing`, `provisional`, `needs_review`, `stalled`,
  `confirmed`) carries an icon and a text label in addition to any colour or dash treatment.
metric: distinctions that survive a desaturated render
target:
  category_indicators_identifiable_at_0_saturation: 100%
  row_states_identifiable_at_0_saturation: 5/5
  chart_segments_with_label_or_pattern: 100%
  colour_only_distinctions: 0
method: >
  Render every screen carrying category or state information, apply a 0%-saturation filter to the
  screenshot, and have the resulting image pass a 12-point checklist audit: each category and each
  state must still be uniquely identifiable. Additionally simulate deuteranopia, protanopia and
  tritanopia. The category-food token being identical to the accent token makes this mandatory,
  not defensive.
tool: Screenshot harness with a saturation filter; colour-vision simulation filter; checklist audit recorded in the release review
conditions:
  device: DEV-LOW
  network: n/a
  state: ledger with all five row states present, category breakdown with 7 segments
gate: G4
verify: TC-NFR-A11Y-005-not-colour-only
```

```yaml
id: NFR-A11Y-006
v: 1
priority: P1
status: draft
area: A11Y
statement: Motion and haptics respect system accessibility settings and never induce discomfort.
metric: animation and flash behaviour under reduced-motion settings
target:
  animations_playing_with_reduce_motion_on: 0
  flashes_per_second_max: 3
  essential_information_conveyed_only_by_motion: 0
  haptics_suppressed_when_system_haptics_off: true
method: Enable Reduce Motion / Remove Animations and walk every P0 screen; assert transitions become instant or cross-fade only. Waveform animation must degrade to a static level meter with a text elapsed timer.
tool: UI test with the system setting toggled; frame-rate flash analysis of the recording indicator
conditions:
  device: DEV-LOW and DEV-MID-I
  network: n/a
  state: Reduce Motion on and off
gate: G4
verify: TC-NFR-A11Y-006-motion
```

```yaml
id: NFR-A11Y-007
v: 1
priority: P1
status: draft
area: A11Y
statement: Focus order is logical and no focus trap exists, including in the review card and the correction sheet.
metric: focus traversal defects
target:
  focus_traps: 0
  focus_order_defects: 0
  elements_without_visible_focus_indicator: 0
method: Traverse every P0 screen with an external keyboard and with Switch Control / Switch Access, asserting the traversal order matches the visual reading order and that focus can always escape a sheet.
tool: Manual traversal script once per release; automated focus-order assertion in the UI suite where the framework exposes it
conditions:
  device: DEV-MID-A with a Bluetooth keyboard; DEV-MID-I with Switch Control
  network: n/a
  state: review card with 4 editable fields open
gate: G4
verify: TC-NFR-A11Y-007-focus
```

---

## 6. I18N — internationalisation and localisation

Localisation is config, never code: `config/markets/*.yaml`, `config/locales/*.json`, the
`prompt_versions` table and the `app_config` table. Config fetch must never block capture.

```yaml
id: NFR-I18N-001
v: 1
priority: P0
status: draft
area: I18N
statement: >
  Bengali numerals are accepted wherever a number can be entered, spoken or read, and are normalised
  to Western digits at ingest. Localisation back to Bengali digits happens only at render.
metric: fixture pass rate for numeral normalisation across every input path
target:
  fixture_cases_min: 40
  pass_rate_percent: 100
  scripts_normalised: [Bengali 0x09E6-0x09EF, Arabic-Indic 0x0660-0x0669, Devanagari 0x0966-0x096F]
  input_paths_covered: [manual amount keypad, transcript ingest, OCR text ingest, search, budget limit entry, import]
  mixed_script_within_one_number: accepted
method: >
  A fixture set drives every input path with pure Bengali digits, pure Western digits, mixed
  ("১২00"), digits with Bengali decimal and grouping separators, and digits embedded in Bangla text.
  Each asserts the stored `amount_minor` value. Normalisation is asserted to run before the MSISDN
  and TrxID redaction patterns, since those patterns only match Western digits.
tool: `fixtures/i18n/numerals/` executed in the unit suite; end-to-end assertion through the parse pipeline
conditions:
  device: DEV-LOW (input paths) and server (ingest paths)
  network: n/a
  state: locale bn-BD and en-BD both covered
gate: G5
verify: TC-NFR-I18N-001-numerals
```

```yaml
id: NFR-I18N-002
v: 1
priority: P0
status: draft
area: I18N
statement: >
  Every user-facing string is an ICU MessageFormat message resolved from `config/locales/*.json`.
  No string concatenation, no runtime-assembled sentences, no pluralisation by `if`.
metric: lint findings and message-catalogue completeness
target:
  concatenated_user_facing_strings: 0
  hardcoded_user_facing_literals_in_source: 0
  keys_missing_plural_categories: 0
  bn_BD_key_coverage_percent: 100
  en_key_coverage_percent: 100
  icu_syntax_errors: 0
plural_categories:
  en: [one, other]
  bn: [one, other]
method: >
  A CI lint parses the source for user-facing string literals outside the locale files and for
  concatenation into a display sink; a catalogue check validates ICU syntax, asserts every locale
  has every key, and asserts that every message using a count argument declares the full plural
  category set for its locale. Counts appearing in copy ("3 to check", "2 days left") are the
  specific target.
tool: `scripts/i18n-lint.mjs` + an ICU MessageFormat parser in CI; merge-blocking
conditions:
  device: n/a
  network: n/a
  state: every PR
gate: G4
verify: TC-NFR-I18N-002-icu
```

```yaml
id: NFR-I18N-003
v: 1
priority: P0
status: draft
area: I18N
statement: >
  Layouts survive text expansion. Bengali is not uniformly longer than English but is taller and
  expands unpredictably in compound words; the layout must absorb both.
metric: clipping, truncation and overlap under pseudo-localised expansion
target:
  expansion_headroom_percent: 30
  clipped_or_truncated_interactive_labels: 0
  overlapping_elements: 0
  line_height_clipping_of_ascenders_or_descenders: 0
  screens_covered: all P0
method: >
  A pseudo-locale build expands every message by 30% with accented Latin plus a Bengali conjunct
  sample and renders every P0 screen at 100% and 200% text scale on the 320 dp smallest width.
  Separately, the real bn-BD catalogue is rendered and diffed. Bengali line height must be set from
  the font's ascent/descent, not from the Latin metrics, or reph and hasant marks clip.
tool: Pseudo-localisation build flag + screenshot-diff harness; manual review of the 10 longest bn-BD strings
conditions:
  device: DEV-LOW at 320 dp width
  network: n/a
  state: locales [en, bn-BD, pseudo]
gate: G4
verify: TC-NFR-I18N-003-expansion
```

```yaml
id: NFR-I18N-004
v: 1
priority: P0
status: draft
area: I18N
statement: >
  Bengali conjuncts render correctly on low-end Android. The product ships a subsetted
  Bengali-capable font and does not rely on the OEM system font, because Android 10 and 11 OEM
  builds carry inconsistent Bengali coverage and several skins substitute the system font
  wholesale. Geist has no Bengali coverage at all.
metric: broken glyphs across the conjunct fixture, per OEM
target:
  tofu_glyphs: 0
  broken_conjuncts: 0
  misplaced_reph_or_hasant: 0
  conjunct_fixture_strings_min: 60
  bundled_font_subset_kb_max: 400
  oems_covered: every row in device-matrix.md
conjuncts_covered: [ক্ষ, ঞ্জ, ন্ধ, ত্র, দ্ধ, ষ্ট, স্থ, হ্ম, র্য, র্ম, ্র, ্য, ঁ, ং, ঃ]
method: >
  A fixture screen renders 60 strings covering the conjunct set, reph/ra-phala/ya-phala forms,
  Bengali digits and the currency symbol, on one physical device per OEM row. Each render is
  compared against a reference render produced with the bundled font on a controlled device. Any
  visual difference is triaged as font-fallback, shaper or line-height.
tool: On-device fixture screen + screenshot comparison script; font-fallback chain dumped at runtime and asserted to resolve to the bundled font
conditions:
  device: one physical device per OEM row in device-matrix.md, plus DEV-MID-I
  network: n/a
  state: system font set to the OEM default and to a third-party font where the skin allows it
gate: G4
verify: TC-NFR-I18N-004-conjuncts
```

```yaml
id: NFR-I18N-005
v: 1
priority: P0
status: draft
area: I18N
statement: >
  Locale resolution has a defined fallback chain and never renders a raw key or an empty string.
  Fallback is per key, not per catalogue.
metric: raw keys, empty strings and wrong-locale strings rendered under a degraded catalogue
target:
  raw_keys_rendered: 0
  empty_strings_rendered: 0
  crashes_on_missing_key: 0
  keys_removed_in_the_test_build_percent: 30
resolution_order: [explicit user language setting, device locale, market default from config/markets/BD.yaml, en]
font_fallback_order: [bundled Bengali subset, bundled Latin (Geist), platform system font, platform last-resort]
method: >
  Build with 30% of bn-BD keys removed at random and walk every P0 screen; each missing key must
  resolve up the chain and render a real string. Repeat with the device locale set to an
  unsupported locale (ar-EG) to assert the market-default step.
tool: Catalogue-degradation build flag + screenshot walk; runtime assertion that the resolver never returns the key itself
conditions:
  device: DEV-LOW and DEV-MID-I
  network: NET-OFF (bundled defaults only, config fetch blocked)
  state: device locales [bn-BD, en-US, ar-EG]
gate: G4
verify: TC-NFR-I18N-005-fallback
```

```yaml
id: NFR-I18N-006
v: 1
priority: P0
status: draft
area: I18N
statement: >
  No currency, category name, market assumption or language hint is hardcoded. Currency codes,
  symbols, exponents, category display names, prompt templates and confidence thresholds all come
  from config with bundled defaults.
metric: lint hits and the locale-swap regression result
target:
  hardcoded_currency_literals: 0
  hardcoded_category_display_names: 0
  hardcoded_language_hints_in_client: 0
  assumed_decimal_places: 0
  locale_swap_fixture_pass_rate_percent: 100
method: >
  Two layers, because grep alone is insufficient. (1) A CI lint rejects the literals `BDT`, `Tk`,
  `৳`, `Taka`, `taka`, `bn-BD` and every category display name outside `config/` and
  `contracts/`. (2) The behavioural test: switch the active market config to `en-NG`/`NGN` and re-run
  the full fixture suite, which must pass green, including a second-locale set of >= 20 utterances
  built before v1. Money is `bigint` minor units plus an ISO-4217 code plus a per-currency exponent
  — a test with a 0-exponent currency (JPY) and a 3-exponent currency (BHD) asserts no rounding
  assumption survives.
tool: `scripts/i18n-lint.mjs`; the market-swap fixture run in CI
conditions:
  device: n/a
  network: n/a
  state: markets [BD/BDT, NG/NGN, JP/JPY, BH/BHD]
gate: G5
verify: TC-NFR-I18N-006-no-hardcode
```

```yaml
id: NFR-I18N-007
v: 1
priority: P0
status: draft
area: I18N
statement: >
  Numbers, currency and dates are formatted by a platform ICU-backed formatter. South Asian
  grouping (1,00,000) is correct for bn-BD; amounts are bidi-isolated.
metric: formatting fixture pass rate
target:
  fixture_cases_per_market_min: 20
  pass_rate_percent: 100
  hand_rolled_grouping_implementations: 0
  amounts_without_bidi_isolation: 0
  full_icu_data_available: true
method: >
  Fixtures assert grouping, symbol placement, negative form, minor-unit rendering and Bengali-digit
  rendering per locale. A runtime assertion at startup verifies the ICU data set actually available
  on the device produces the expected bn-BD grouping — a stack whose bundled ICU is trimmed will
  silently fall back to 100,000 and must be caught here, not in the store review. This result is
  ADR-0003 evidence.
tool: Formatting fixture suite on device; startup ICU capability assertion reported as telemetry
conditions:
  device: DEV-LOW (Android 11 ICU) and DEV-MIN-A (Android 10 ICU) and DEV-MID-I
  network: n/a
  state: locales [bn-BD, en-BD, en-NG]
gate: G5
verify: TC-NFR-I18N-007-formatting
```

```yaml
id: NFR-I18N-008
v: 1
priority: P0
status: draft
area: I18N
statement: >
  Period boundaries are computed from `occurred_local_date`, derived from the timezone offset stored
  at capture time — never from the device's current timezone and never from a display string.
  The Bangladesh week starts on Saturday.
metric: period-boundary fixture pass rate
target:
  fixture_cases_min: 24
  pass_rate_percent: 100
  week_starts_on_bd: 5
  display_strings_stored: 0
method: >
  Fixtures cover: capture at 23:55 local then viewed after midnight; capture abroad then viewed in
  Dhaka; device clock skewed +/-24 h; month boundary; week boundary on Friday night to Saturday
  morning; a 0-exponent currency; and the DST-crossing case for a traveller market. Each asserts the
  day total, the week total and the budget period the entry lands in.
tool: Date-boundary fixture suite in the unit and integration suites; a database assertion that no column stores a formatted date string
conditions:
  device: DEV-LOW with the timezone changed between capture and view
  network: n/a
  state: timezones [Asia/Dhaka, Asia/Riyadh, America/New_York]
gate: G5
verify: TC-NFR-I18N-008-period-boundaries
```

---

## 7. COST — unit economics

```yaml
id: NFR-COST-001
v: 1
priority: P0
status: draft
area: COST
statement: >
  Blended AI cost per capture stays inside the budget. $0.012 is a hard block that stops a rollout;
  $0.006 is the target the architecture is optimised toward.
metric: (STT + LLM + vision + storage + egress + Edge invocations + worker compute) divided by captures parsed
target:
  hard_block_usd_per_capture: 0.012
  target_usd_per_capture: 0.006
  statistic: mean over a rolling 7-day window, reported per modality and blended
  baseline_source: <TBD-SPK-3>
method: >
  Every parse writes a `parse_cost_events` row carrying audio seconds billed, input and output
  tokens per model tier, vision image count, bytes stored and bytes egressed, priced from
  `07-ops/pricing-snapshot.md`. The computed figure is reconciled monthly against the actual vendor
  invoices; a divergence above 10% is a defect in the accounting, not an acceptable variance.
  Regression above the hard block blocks the rollout.
tool: `parse_cost_events` aggregation exported to `metrics/cost.json`; release gate script reads it; monthly vendor invoice reconciliation
conditions:
  device: n/a
  network: production mix
  state: rolling 7-day window on the beta cohort onward
gate: G6
verify: TC-NFR-COST-001-per-capture
spike: SPK-3
```

```yaml
id: NFR-COST-002
v: 1
priority: P0
status: draft
area: COST
statement: >
  STT billing granularity is the single largest cost variable — roughly 45% of variable COGS turns
  on per-second versus per-minute-minimum billing. Per-second billing is a procurement requirement.
metric: effective STT cost per capture under the contracted billing unit
target:
  billing_unit_required: per-second
  usd_per_capture_stt_max: <TBD-Q-002>
  fallback_if_no_vendor_grants_per_second: self-host, not a price rise
method: >
  Compute the STT line under both billing models against the measured audio-duration distribution
  from the golden set and the beta cohort. The delta between the two is reported to the founder as
  the value of the procurement ask.
tool: Audio-duration histogram from `parse_cost_events`; both-models cost model in `07-ops/cost-model.md`
conditions:
  device: n/a
  network: n/a
  state: measured duration distribution, not an assumed mean
gate: G3
verify: TC-NFR-COST-002-stt-billing
question: Q-002
```

```yaml
id: NFR-COST-003
v: 1
priority: P0
status: draft
area: COST
statement: >
  Total AI spend is capped globally with a hard cutoff, so no failure mode can produce an unbounded
  bill. At 5,000 invited users x 30 AI captures/month x $0.012 the ceiling is about $1,800/month.
metric: monthly AI spend against the configured cap
target:
  monthly_cap_usd: 2000
  alert_at_percent: 70
  behaviour_at_cap: hard cutoff to manual entry with an in-app banner; capture still persists locally
  spend_above_cap_usd: 0
method: >
  Spend is accumulated from `parse_cost_events` and evaluated on every parse admission; crossing the
  cap flips a config flag that the parse endpoint honours. A chaos test drives simulated spend past
  the cap and asserts the cutoff fires, the banner appears, capture still commits and manual entry
  is unaffected.
tool: Spend accumulator with a config kill-switch; alerting rule at 70%; chaos test in the integration suite
conditions:
  device: DEV-LOW for the client behaviour
  network: NET-4G
  state: simulated spend at 69%, 71% and 101% of cap
gate: G6
verify: TC-NFR-COST-003-global-cap
```

```yaml
id: NFR-COST-004
v: 1
priority: P0
status: draft
area: COST
statement: Per-capture infrastructure work is bounded so cost cannot grow with retries or chattiness.
metric: Edge Function invocations, worker jobs and model calls per capture
target:
  edge_invocations_per_capture_max: 2
  worker_jobs_per_capture_max: 1
  model_calls_per_capture_max: 3
  escalation_to_larger_model_rate_max_percent: 15
  reparse_rate_max_percent: 8
escalation_policy: "Haiku tier first; at most 1 escalation to the Sonnet tier plus 1 retry, then route to review"
method: Counted per `capture_id` from the worker and Edge logs over a rolling 7-day window; the escalation and re-parse rates are reported per release and gate the rollout.
tool: Log-derived counters in the metrics backend; release gate script
conditions:
  device: n/a
  network: production mix
  state: rolling 7-day window
gate: G6
verify: TC-NFR-COST-004-invocation-budget
```

```yaml
id: NFR-COST-005
v: 1
priority: P0
status: draft
area: COST
statement: >
  Media byte budgets are enforced on device before queueing, which bounds both storage cost and the
  user's data cost (see NFR-PRIV-002).
metric: asset sizes at queue time
target:
  image_long_edge_px: 1568
  image_jpeg_quality: 80
  image_target_kb: 300
  image_hard_cap_kb: 500
  audio_codec: "Opus 24 kbps mono 16 kHz"
  audio_per_60s_kb_max: 180
  assets_exceeding_hard_cap: 0
  full_res_original_uploaded: 0
rationale: "1568 px is the vision model's image-tile boundary — the only image dimension in this document with a mechanism behind it. The full-resolution original stays on device for escalation only."
method: >
  A fixture set of 50 source images (12 MP camera, 1080p and 1440p screenshots, panoramas, very tall
  wallet screenshots) is processed and every output asset is measured. Any asset above the hard cap
  fails. A network assertion confirms no full-resolution original leaves the device.
tool: Asset-size assertion in the unit suite; gateway byte accounting for the network assertion
conditions:
  device: DEV-LOW
  network: NET-3G
  state: 50-image fixture set plus 20 audio clips of 5, 30, 60 and 120 s
gate: G5
verify: TC-NFR-COST-005-media-budget
```

```yaml
id: NFR-COST-006
v: 1
priority: P1
status: draft
area: COST
statement: Cost per active user per month is visible and bounded for the invite-capped v1 cohort.
metric: total AI and infrastructure spend divided by monthly active users
target:
  usd_per_active_user_per_month_max: 0.36
  derivation: "30 AI captures/month x $0.012 hard block"
  fixed_monthly_floor_usd: <TBD-SPK-3>
method: Monthly reconciliation of vendor invoices plus fixed platform costs against the MAU count from telemetry; published in `07-ops/cost-model.md`.
tool: Invoice reconciliation sheet driven from `metrics/cost.json`; MAU from the telemetry backend
conditions:
  device: n/a
  network: n/a
  state: monthly, beta onward
gate: G6
verify: TC-NFR-COST-006-per-user
spike: SPK-3
```

```yaml
id: NFR-COST-007
v: 1
priority: P1
status: draft
area: COST
statement: >
  Deterministic paths deflect model calls where they can, and the deflection rate is measured rather
  than assumed. Deflection never lowers the accuracy bar.
metric: share of captures that reach a committed row without a large-model call
target:
  deflection_rate_min_percent: 15
  deflection_rate_ceiling_estimate_percent: 28
  wrong_amount_rate_on_deflected_captures_max_percent: 1
deflection_sources: [wallet template full match, repeat merchant with a fully deterministic normalizer result, manual entry]
method: Counted per capture from the worker decision log; the wrong-amount rate on the deflected subset is measured on the sealed holdout and must meet the same bar as the model path.
tool: Worker decision log aggregation; sealed-holdout eval run
conditions:
  device: n/a
  network: production mix
  state: rolling 7-day window plus the sealed holdout
gate: G6
verify: TC-NFR-COST-007-deflection
```

---

## 8. OBS — observability

```yaml
id: NFR-OBS-001
v: 1
priority: P0
status: draft
area: OBS
statement: >
  Every capture is traceable end to end from the device-minted UUIDv7 through upload, queue, worker
  and back to the row, without any PII entering the trace.
metric: trace completeness and cleanliness
target:
  spans_carrying_capture_id_percent: 100
  traces_missing_a_pipeline_stage_percent_max: 0.5
  spans_containing_prohibited_values: 0
  sampled_traces_min: 100
pipeline_stages: [client capture, upload, capture-intake, pgmq enqueue, worker parse, model call, commit, client receive]
method: Sample 100 completed captures per release and assert every stage span is present, linked, and free of amounts, merchants, transcripts, MSISDNs and TrxIDs.
tool: OpenTelemetry spans in the metrics backend; a trace-completeness query plus a prohibited-value scan
conditions:
  device: n/a
  network: production mix
  state: per release
gate: G6
verify: TC-NFR-OBS-001-tracing
```

```yaml
id: NFR-OBS-002
v: 1
priority: P0
status: draft
area: OBS
statement: The metrics that can end the product are dashboarded, alerted and owned.
metric: alert coverage and time to alert
target:
  time_to_alert_from_breach_minutes_max: 5
  dashboard_coverage: all metrics below
  alerts_without_a_named_owner: 0
  paging_alerts: [objects_past_ttl > 0 twice consecutively, queue_age_p95 > 6 h for > 1% DAU, cost_per_capture > 0.012, crash_free_sessions < 99.5%, any cross-tenant test failure in production smoke]
tracked_metrics: [queue_age_p95, parse_success_rate, parse_latency_p90 by network, cost_per_capture, auto_commit_rate, wrong_amount_rate, correction_rate by field, rule_hit_rate, crash_free_sessions, ANR_rate, upload_bytes_per_user_per_day, quota_cutoff_events, injection_detector_hits]
method: A synthetic breach is injected for each paging alert once per quarter and the time from breach to page is recorded; an alert that does not fire is a P0 defect.
tool: Metrics backend dashboards and alerting rules; quarterly synthetic-breach drill recorded in the ops log
conditions:
  device: n/a
  network: n/a
  state: staging for the drill, production for the coverage assertion
gate: G6
verify: TC-NFR-OBS-002-alerting
```

```yaml
id: NFR-OBS-003
v: 1
priority: P0
status: draft
area: OBS
statement: >
  Telemetry is offline-buffered and is never on the capture path. Turning telemetry off must not
  degrade capture in any measurable way.
metric: buffering behaviour and capture-path impact
target:
  buffer_events_max: 1000
  buffer_days_max: 7
  events_lost_on_process_kill_percent_max: 1
  perf003_p95_delta_with_telemetry_disabled_ms_max: 5
  telemetry_network_calls_between_tap_and_commit: 0
method: >
  Measure NFR-PERF-003 with telemetry enabled and disabled, 50 runs each; the p95 difference must be
  within the tolerance. Separately fill the buffer to 1000 events offline, kill the process, restore
  connectivity and count delivered events.
tool: Macrobenchmark A/B run; buffer integration test; delivered-event count from the telemetry backend
conditions:
  device: DEV-LOW
  network: NET-OFF then NET-3G
  state: 1000 buffered events, process killed once
gate: G5
verify: TC-NFR-OBS-003-telemetry-buffering
```

```yaml
id: NFR-OBS-004
v: 1
priority: P0
status: draft
area: OBS
statement: Server logs are useful for debugging and useless to an attacker.
metric: prohibited content in logs, and retention
target:
  prompt_bodies_in_logs: 0
  amounts_in_logs: 0
  transcripts_in_logs: 0
  msisdn_or_trxid_in_logs: 0
  request_id_present_percent: 100
  log_retention_days: 30
method: A scan of 7 days of production logs against the same pattern set used by the redaction fixtures, run weekly and on every release. Retention asserted from the logging backend configuration.
tool: Scheduled log scan job; logging-backend retention configuration assertion
conditions:
  device: n/a
  network: n/a
  state: weekly and per release
gate: G6
verify: TC-NFR-OBS-004-log-hygiene
```

```yaml
id: NFR-OBS-005
v: 1
priority: P1
status: draft
area: OBS
statement: Backend components emit spans with status and are sampled adequately for both errors and baseline behaviour.
metric: span coverage and sampling rates
target:
  edge_functions_emitting_spans_percent: 100
  worker_jobs_emitting_spans_percent: 100
  error_trace_sampling_percent: 100
  baseline_trace_sampling_percent: 10
  spans_without_a_status: 0
method: A static check enumerates deployed Edge Functions and worker job types and cross-references the span names observed in the last 24 h; any component with zero spans fails.
tool: Deployment manifest cross-referenced against the metrics backend span inventory, run in the deploy pipeline
conditions:
  device: n/a
  network: n/a
  state: every deploy
gate: G6
verify: TC-NFR-OBS-005-span-coverage
```

```yaml
id: NFR-OBS-006
v: 1
priority: P0
status: draft
area: OBS
statement: >
  Staged rollout is gated on live health, so a bad release reaches a bounded fraction of the invited
  cohort.
metric: rollout halt behaviour against live thresholds
target:
  soak_hours_before_expansion: 48
  halt_if_crash_free_sessions_below_percent: 99.5
  halt_if_cost_per_capture_above_usd: 0.012
  halt_if_wrong_amount_rate_above_percent: 1
  halt_if_queue_age_p95_above_hours: 6
  rollback_rehearsed_before_ga: true
  max_cohort_exposed_before_first_gate_percent: 10
method: The release script reads the live metrics at each expansion step and refuses to expand on any breach; a rollback rehearsal is executed and timed before GA.
tool: Release gate script reading the metrics backend; Play staged rollout and App Store phased release controls; rehearsal recorded in `07-ops/release-versioning.md`
conditions:
  device: n/a
  network: production mix
  state: every staged rollout
gate: G7
verify: TC-NFR-OBS-006-rollout-gate
```

---

## 9. TBD register

Gate **G1.5** does not pass while any row here is unresolved. Every marker below must have a matching
`Q-nnn` in [open-questions.md](../90-process/open-questions.md) with a `blocks:` line pointing at
this file.

| Marker | Appears in | Resolved by | Owner | Decide by |
|---|---|---|---|---|
| `<TBD-SPK-1>` | NFR-PERF-011 (STT span p95) | SPK-1 ASR bake-off | Eng lead | 2026-09-15 |
| `<TBD-SPK-3>` | NFR-COST-001 (baseline), NFR-COST-006 (fixed floor) | SPK-3 $/capture measurement | Eng lead | 2026-09-15 |
| `<TBD-SPK-5>` | NFR-PERF-010 (drain time on 3G and 2G) | SPK-5 2G queue drain | Eng lead | 2026-09-05 |
| `<TBD-Q-002>` | NFR-COST-002 (STT $/capture under the contracted billing unit) | Q-002 STT procurement | Founder | M1 exit |

## 10. What this document deliberately does not constrain

- **Mobile stack.** Every target here is stack-neutral and is written to be measured identically
  under any candidate in [ADR-0003](../04-architecture/adr/0003-mobile-stack.md). NFR-PERF-001 to
  004, NFR-PERF-012 and NFR-I18N-007 are the evidence that closes it.
- **Widget, QS tile, Siri and Assistant surfaces.** These are P1. When they ship, NFR-PERF-001's
  measurement point moves to the surface tap rather than the launcher tap; the number does not move.
- **Insights, goals, recurring detection and any LLM-authored copy.** Out of v1 scope; see
  [ledger-dashboard-spec.md](./ledger-dashboard-spec.md) §8.

## Change Log

```
2026-08-10 | doc created at 0.1.0 | initial NFR set | D-041
2026-08-10 | 0.2.0 | NFR-PRIV-001 fixtures_min 30→35 (K-04, defect 5); NFR-SEC-006 corpus wording "≥40, currently 47" (K-05, defect 6); NFR-SEC-005 tool de-branded to encrypted-SQLite cipher-version assertion (defect 22); TBD markers normalized to <TBD-Q-002> form (K-18, defect 31) | seam-audit-2026-08-10
```
