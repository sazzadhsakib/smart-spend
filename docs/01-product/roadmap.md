---
status: approved
owner: founder
version: 0.1.1
updated: 2026-08-10
phase: discovery
---

# Roadmap

Three milestones to a closed beta. The sequencing is inherited from the merged specification and
then **re-scoped for two founder rulings**, both of which change what is in v1:

| Ruling | Effect on this roadmap |
|---|---|
| **Both iOS and Android ship in v1, both fully functional** | Every capture surface, every gate and every exit criterion is measured on both platforms. There is no "Android beta, iOS at GA" phase. `Android only` and `iOS at GA` are removed wherever the source material had them. |
| **The home-screen widget is not a hard requirement** | P0 capture surfaces are exactly three: the **in-app capture screen**, the **share-sheet target for `image/*`**, and **manual entry**. Widget, Android QS tile, iOS Lock Screen widget, App Intents, Siri and Assistant shortcuts all move to v1.1 — documented, designed, not built. |

**These two changes are a trade, not an expansion.** The widget, the QS tile, the App Intents work
and the lock-screen store-review cycle are removed from v1 entirely; that is the budget that funds
the iOS build. If the trade does not balance, **scope is cut before dates move** — see
[R-025](./risk-register.md).

**Consequence for the binding constraint.** With no widget, the user's real path is *open the app and
record*. The binding latency metric is therefore **cold app launch → capture armed**, not
widget-tap → DB write. All three canonical metrics are owned by
[capture-spec.md](../02-requirements/capture-spec.md) and validated by [SPK-4](./spikes/SPK-4.md):

- **(a)** cold launch → capture armed **≤ 2.5 s p90 on LOW**, warm **≤ 800 ms**
- **(b)** capture → durable local write **≤ 150 ms p95**
- **(c)** stop → committed **≤ 400 ms**

---

## M1 — Prove the capture path

**Target: 2026-09-30.** Phase gates: G1, G1.5, G2, G3.

The question M1 answers: *can a spend get from a person's mouth into a correct row, on the cheapest
phone we support, on a network that is not working, on both platforms?* Nothing else is in scope.

### Sequence

| Order | Item | Due | Note |
|---|---|---|---|
| 1 | **[EXP-02](./spikes/EXP-02.md)** — do the MFS apps set `FLAG_SECURE`? | **2026-08-17** | One hour, real devices. **Gates all wallet-screenshot work.** Nothing about templates is funded before this returns. |
| 2 | **[SPK-4](./spikes/SPK-4.md)** — cold launch → armed, per candidate mobile stack, on LOW | **2026-08-24** | **Closes [ADR-0003](../04-architecture/adr/0003-mobile-stack.md).** No application code exists before this closes, by design. |
| 3 | Phase 0 bootstrap + docs 01–03 groups, requirements, domain, architecture | rolling | G2 and G3 are documentation gates and run in parallel with the spikes. |
| 4 | **[SPK-5](./spikes/SPK-5.md)** — offline queue drain on 2G/EDGE and captive portal | 2026-09-10 | Feeds the reliability NFRs. |
| 5 | **[SPK-1](./spikes/SPK-1.md)** — ASR bake-off, Bangla and code-switched WER | 2026-09-15 | Closes ADR-0004 (ASR provider) and names the failover. |
| 6 | **[SPK-2](./spikes/SPK-2.md)** — wallet-screenshot extraction accuracy | 2026-09-20 | Runs against whichever artifact EXP-02 leaves us with (wallet screen or confirmation-SMS screenshot). |
| 7 | **[SPK-3](./spikes/SPK-3.md)** — measured dollar-per-capture | 2026-09-25 | Needs the SPK-1 provider decision and the real modality mix from the other spikes. |

### Build

- **Capture, both platforms:** in-app capture screen (voice + camera), share-sheet target
  (`ACTION_SEND` for `image/*` on Android; Share Extension accepting `public.image` on iOS), and
  manual entry — all three at parity on iOS and Android.
- **Local durability:** encrypted local store with WAL, hand-rolled outbox, UUIDv7 minted on-device
  before any network call.
- **Parse path:** upload → worker off the queue → STT / vision → deterministic normalizer →
  two-tier parser → typed row with evidence spans and full provenance stamping.
- **The normalizer** with ≥120 fixtures at 100% pass in PR CI.
- **GS-v1** (600 items, dual-annotated, 70/30 dev/sealed split) built and labelled.
- **Review queue** with evidence attached to every card.

### Exit criteria

Every one of these is binary and measured. No partial credit.

| # | Criterion | Measured how |
|---|---|---|
| 1 | **20 of 20 captures persist** in airplane mode with the app force-stopped, then appear after relaunch — **on both platforms** | Manual device protocol on LOW + iOS floor device |
| 2 | Metric **(a)** cold launch → armed ≤ 2.5 s p90 on LOW; warm ≤ 800 ms | Instrumented trace, [SPK-4](./spikes/SPK-4.md) harness, in CI perf run |
| 3 | Metric **(b)** capture → durable local write ≤ 150 ms p95 on LOW | Same harness |
| 4 | Metric **(c)** stop → committed ≤ 400 ms | Same harness |
| 5 | Manual entry meets its parity bar on both platforms | [capture-spec.md](../02-requirements/capture-spec.md) |
| 6 | A capture made offline appears as a correct parsed row after reconnect, **exactly once**, across the full network matrix (airplane, EDGE, high RTT, packet loss, captive portal, app killed mid-upload, reboot, clock skew, storage full) | E2E network matrix, [SPK-5](./spikes/SPK-5.md) |
| 7 | Amount exact-match ≥ 97% on the **GS-v1 dev split** | Nightly eval run |
| 8 | **[ADR-0003](../04-architecture/adr/0003-mobile-stack.md) closed** with SPK-4 evidence; ADR-0004 closed with SPK-1 evidence | ADR status |
| 9 | **EXP-02 resolved**, and the wallet path is either funded or explicitly switched to the confirmation-SMS fallback | [A-006](./assumptions.md) status |
| 10 | **Zero `<TBD-…>` markers remain in [non-functional.md](../02-requirements/non-functional.md)** — every NFR carries a measured number, a method and a tool | Doc lint |
| 11 | G2 (Requirements) and G3 (Architecture) **PASS** | Reviewer verdicts in `06-quality/reviews/` |

---

## M2 — Make error cheap and the ledger real

**Target: 2026-11-15.** Phase gates: G4, G5.

The question M2 answers: *when the model is wrong — and it will be — is fixing it cheaper than not
using the product? And is the ledger half good enough to be worth capturing into?*

### Build

- **Confidence and auto-commit:** computed confidence, isotonic calibration on the dev split,
  thresholds derived from target precision, the full auto-commit predicate (source-span
  verification, second-path agreement within ৳1, magnitude gate on spends, zero injection flags).
- **Correction loop:** review queue with 1-tap accept and 10-second undo, field-level edit,
  correction memory (merchant → category), merchant aliases, batch mode.
- **Wallet extractors:** bKash / Nagad / Rocket templates — or the confirmation-SMS grammar if
  EXP-02 blocked the wallet screens. Upay is v1.1.
- **The ledger half:** day-grouped transaction list, category breakdown, one monthly budget with
  per-category limits, provisional-row treatment, fully templated weekly summary (zero LLM).
- **Security and rights:** pgTAP cross-tenant RLS suite wired into the build, export (CSV + JSON),
  account deletion, app lock on by default, redaction fixtures.
- **Operability:** observability, alerts, the OEM behaviour matrix, the adversarial injection corpus.

### Exit criteria

| # | Criterion | Measured how |
|---|---|---|
| 1 | **Auto-commit ≥ 70% at ≤ 1% wrong-amount** on the sealed holdout | Single sealed-holdout run, [eval-gates.md](../06-quality/eval-gates.md) |
| 2 | **10 review items clear in 10 taps** | Timed manual protocol, both platforms |
| 3 | A corrected merchant auto-categorises the **next 3 captures** of that merchant | Integration test |
| 4 | **Account deletion leaves zero Storage objects** | Integration test, not inspection |
| 5 | Export opens in a spreadsheet with currency code and exponent intact, evidence references present, no floats | Fixture-based test + manual open |
| 6 | pgTAP cross-tenant suite **green**, and **zero tables exist without policies** (the suite fails the build if one appears) | CI |
| 7 | Adversarial injection corpus (≥40 cases): **0 auto-commits** | CI |
| 8 | Redaction fixtures (≥35): **0 unmasked matches** | CI |
| 9 | OEM matrix green across the named Android skins; drain never depends on `BOOT_COMPLETED` | Device lab protocol |
| 10 | **No amount, merchant, balance or date is rendered before unlock** on any surface, either platform | Screenshot test |
| 11 | G4 (UX) and G5 (Implementation) **PASS** | Reviewer verdicts |

---

## M3 — Closed beta in Dhaka, 5,000 invites

**Target: 2026-12-31.** Phase gates: G6, G7.

**Both platforms.** Android via a Play closed track, iOS via TestFlight. Free, no billing code,
invite-capped at 5,000 users. The purpose is to replace estimates with measurements — every row in
[assumptions.md](./assumptions.md) with a `beta+` decide-by date is re-baselined here.

### Instrumented from day one

Modality mix per surface · correction rate by field · day-coverage and non-manual share per persona
shape · D1 / D7 / D30, segmented by persona (lumpy-income users must not be read as churn) ·
measured COGS per capture · pending-queue age · consent-card acceptance rate · device and OS mix ·
bytes per capture. Weekly eval runs against the holdout throughout.

### Exit criteria

| # | Criterion | Note |
|---|---|---|
| 1 | **≥ 1,000 activated users with ≥ 5 captures each** | Activation, not installs |
| 2 | **≥ 150 iOS users with ≥ 5 captures each** | Planning target, set so iOS produces its own p90 perf and accuracy readings rather than being certified by proxy. If organic iOS share falls short, invites are directed to fill it. |
| 3 | **Measured COGS ≤ $0.012 per capture** at the measured modality mix | [SPK-3](./spikes/SPK-3.md) method, re-run on real traffic |
| 4 | **Voice correction rate < 10%** | |
| 5 | **D7 ≥ 40%** | Segmented; the aggregate number alone is not sufficient |
| 6 | **Pending-queue age p95 < 6 h** | |
| 7 | **Zero Sev-1 data-loss incidents** | A single lost capture that reaches a user is a Sev-1 |
| 8 | **Day-coverage ≥ 60% with ≥ 50% non-manual share** for P1-shaped users | The direct test of [A-001](./assumptions.md) and of the wedge |
| 9 | Every `beta+` assumption re-baselined with a measured value and a status of `accepted` or `falsified` | [assumptions.md](./assumptions.md) |
| 10 | G6 (QA) and G7 (Release) **PASS** | Includes: account deletion and export verified in production, Data Safety and privacy manifest matching the data inventory, permission strings matching the implemented retention, rollback rehearsed |

**Only after M3 exits** do two things open: the monetization decision (Q-007, made on measured COGS,
not on a model) and the v1.1 prioritisation — including whether the widget is pulled forward.

---

## Scope table (corrected for the founder rulings)

Changes from the reviewed source material are marked **[re-scoped]**.

| Capability | v1 | v1.1 | Deferred / never |
|---|:---:|:---:|:---:|
| **In-app capture screen (voice + camera), both platforms** | ✅ | | |
| **Share-sheet target for `image/*`** (Android `ACTION_SEND`; iOS Share Extension `public.image`) | ✅ | | |
| **Manual entry — ≤3 taps, offline, first-class, at typing-product parity** | ✅ | | |
| Voice capture → cloud STT → parse | ✅ | | |
| Bangla amount normalizer + independent second path | ✅ | | |
| MFS screenshot template extraction (bKash / Nagad / Rocket) | ✅ *gated by [EXP-02](./spikes/EXP-02.md)* | Upay | |
| Printed receipt: merchant, total, date, currency | ✅ | line items, VAT/subtotal | |
| Review queue, 1-tap accept, 10 s undo, evidence attached | ✅ | | |
| Correction memory (merchant → category rules) | ✅ | user-defined aliases | user regex rules — never (ReDoS) |
| Ledger list, day grouping, category breakdown | ✅ | | |
| One monthly budget + per-category limits | ✅ | rollover, multiple budgets | |
| Templated weekly summary (zero LLM) | ✅ | LLM digest | |
| Offline queue, backoff, `stalled` surfacing, never silent | ✅ | | |
| Anonymous sign-in + phone OTP conversion | ✅ | | |
| Export (CSV + JSON) and account deletion | ✅ *store gate* | | |
| App lock on by default; nothing financial before unlock | ✅ | | |
| **iOS build, fully functional** | ✅ **[re-scoped — was "GA only"]** | | |
| **Android home-screen widget (voice + camera halves)** | | ✅ **[re-scoped — was v1]** | |
| **Android Quick Settings tile (locked capture)** | | ✅ **[re-scoped — was v1]** | |
| **iOS Lock Screen / Control Center widget, App Intents, Siri shortcuts** | | ✅ **[re-scoped]** | |
| Android Assistant shortcuts | | ✅ | |
| iOS `LockedCameraCapture` pre-auth camera (iOS 18+) | | ✅ *spike output, never a requirement* | |
| **iOS lock-screen audio recording** | | | ❌ **impossible — never claim it** |
| Handwritten slips | | ✅ total + date, never auto-accepted | |
| On-device deskew / perspective correction | | ✅ *only if it buys ≥10 pp* | |
| Monetization, tiers, billing rails, paywall | | ✅ *on measured COGS* | |
| Automatic screenshot detection (MediaStore observer) | | | ❌ requires broad media permission |
| On-device ASR | | | ❌ deferred — cost spike only, cannot gate release |
| Watch apps, tablet layouts, web app | | | ❌ deferred |
| Insights engine, goals, recurring detection, forecasting | | | ❌ deferred |
| Transaction splits, multi-account, FX conversion, shared/household ledgers | | | ❌ deferred |
| SMS / email parsing, bank APIs, wallet APIs, PDF statements | | | ❌ never in this roadmap |
| Market-2 engineering (PK / ID / NG) | | | ❌ gated on the market-2 criteria below |

**The product is: capture layer + minimal ledger + review queue.** Everything else earns its way in
with measured data and a `D-nnn`.

---

## v1.1 — the list, in priority order

Nothing here is promised. It is the queue that opens after M3 exits, prioritised by what the beta
measurements say.

1. **Home-screen widget and Android QS tile** — pulled forward immediately if day-coverage misses
   target in beta ([R-026](./risk-register.md)). The widget re-introduces widget-tap → DB write as a
   metric alongside (a)/(b)/(c).
2. **iOS Lock Screen / Control Center widget, App Intents, Siri shortcuts; Android Assistant
   shortcuts.**
3. **Monetization** — rail, tiers and price, decided on measured COGS and measured retention, never
   before. Nothing about billing exists in the v1 codebase.
4. **Upay templates**, plus whichever MFS providers the beta shows people actually use.
5. **Receipt line items, VAT and subtotal extraction.**
6. **Handwritten slips** — total and date only, never auto-accepted.
7. **LLM weekly digest**, replacing the templated summary only if it beats it on engagement.
8. **Budget rollover and multiple budgets.**
9. **On-device deskew / perspective correction** — funded only if the experiment shows ≥10 pp.
10. **User-defined merchant aliases.**
11. **`LockedCameraCapture` on iOS 18+** — as a spike output, never as a requirement.

## Explicitly deferred — and why

Written down so that "we should just add…" has an answer.

| Deferred | Why |
|---|---|
| Insights engine, LLM advice, recommendations | This is the last 20% of the value chain and the part the original brief over-weighted. Also a regulated-advice risk ([R-012](./risk-register.md)). |
| Goals, savings targets, forecasting | Nothing to forecast until capture is reliable. |
| Recurring-transaction detection | Requires months of clean history that does not exist yet. |
| Transaction splits, multi-account, FX conversion | Data-model weight for a small share of the target segment. |
| Shared / household ledgers | Genuinely wanted by P3, but it is a permissions, identity and privacy project on top of a coercion risk ([R-021](./risk-register.md)). Not on top of an unproven capture layer. |
| Watch apps, tablets, web app | New surfaces before the primary one is proven. |
| On-device ASR | Nothing in the roadmap changes if it works; everything slips if it blocks. Cloud STT is the canonical path in v1, unconditionally. |
| SMS / email parsing | Android restricts `READ_SMS` to default handlers and approved exceptions; iOS forbids it outright. A Play-policy trap, not a feature. |
| Bank APIs, wallet APIs, aggregators, PDF statements | They do not exist for consumers in this market and are not expected before 2028 ([A-004](./assumptions.md)). |
| Automatic screenshot detection | Needs broad media permission on Android; iOS exposes no cross-app screenshot signal at all. |
| Market 2 (PK / ID / NG / IN / EG) | i18n plumbing ships in v1 — market config, locale files, prompt versions, per-currency exponents, numeral normalisation, start/end-relative layout. A *second market* does not. Gate: sustained BD scale and retention with a healthy gross margin and a stable ledger-integrity number, across two consecutive months, before any market-2 engineering begins. |

## How dates behave

1. **Scope is cut before dates move.** The pressure valve is the v1.1 list, not the calendar.
2. **A milestone does not exit on partial criteria.** Nine of eleven green is not an exit; it is a
   slip with better mood lighting.
3. **A spike that misses its date escalates the same day.** Spikes gate builds; a late spike is a
   late milestone whether or not anyone says so.
4. **Any capability moved out of the deferred list requires a `D-nnn`** in
   [decision-log.md](../90-process/decision-log.md).

## Change log

| Version | Date | Change |
|---|---|---|
| 0.1.0 | 2026-08-10 | First draft. M1/M2/M3 sequencing carried from the merged specification and re-scoped: iOS moved into v1 with per-platform exit criteria; widget, QS tile, App Intents and Siri moved to v1.1; cold-launch-to-armed replaces widget-tap as the binding latency criterion; SPK-4 named as the ADR-0003 closer. |
| 0.1.1 | 2026-08-10 | Seam-audit defect 5 (K-04): M2 exit criterion 8 redaction fixtures ≥30 → ≥35. |
