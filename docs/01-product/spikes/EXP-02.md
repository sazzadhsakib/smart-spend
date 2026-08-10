---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: spikes
---

# EXP-02 — Do the MFS apps set `FLAG_SECURE`? (screenshot capture test)

| Field | Value |
|---|---|
| **ID** | EXP-02 |
| **Owner** | Eng lead (mobile hat) |
| **Due** | **2026-08-17 — the most urgent item in the plan** |
| **Status** | not started |
| **Effort / cost** | ~1 hour of device time plus setup. Staff devices, test accounts, small real transactions. No vendor cost. |
| **Blocks** | [SPK-2](./SPK-2.md) and **all** wallet-template work. G1.5 cannot pass while this is unresolved. |
| **Tests** | [A-006](../assumptions.md) |
| **Mitigates** | [R-002](../risk-register.md) |

## 1. Hypothesis

bKash, Nagad, Rocket and Upay **do not** set `FLAG_SECURE` (or an equivalent screenshot-blocking
policy) on their transaction confirmation and history screens, so a user can take a screenshot and
share it into a third-party app.

**Why this is the most urgent unresolved question in the product.** Wallet screenshots are the
expected second modality at roughly 20–25% of captures ([A-010](../assumptions.md)). If the screens
are protected, that share disappears from the wallet path and every downstream artifact — the
modality mix, the image half of the cost model, defensibility layer 2 in
[competitive-landscape.md §2](../competitive-landscape.md) — changes. It costs one hour to find out,
and it is currently gating a multi-week work stream. Anything this cheap that gates this much runs
first.

## 2. Method

For each provider app, on each Android version, on a real physical device:

1. **Install the current production build from the store.** Not a sideloaded APK, not an old build —
   `FLAG_SECURE` is a per-screen decision that changes between releases, so the version under test is
   part of the result.
2. **Sign in with a test account** and perform a small real transaction so the confirmation screens
   are genuine. Never use a personal primary account.
3. **Visit each target screen** and attempt a screenshot by **both** methods, because OEM
   implementations differ:
   - hardware button combination
   - system gesture / quick-settings screenshot / Recents screenshot button

   | # | Target screen |
   |---|---|
   | S1 | Send-money confirmation (immediately post-transaction) |
   | S2 | Transaction history list |
   | S3 | Transaction detail from history |
   | S4 | Merchant payment / bill-pay confirmation |
   | S5 | The app's own "share receipt" or "download receipt" surface, if one exists |
   | S6 | The confirmation **SMS** as rendered in the default SMS app — the primary fallback artifact |

4. **Record four separate outcomes per attempt.** They are not the same thing and conflating them is
   how this test produces a wrong answer:
   - (a) did the OS refuse with a security-policy message?
   - (b) was an image file actually created?
   - (c) is the file **non-blank** and does it contain the expected content, when opened in the
     gallery?
   - (d) can it be **shared to a third-party app** via `ACTION_SEND` from the gallery and the share
     sheet — which is the path our product actually uses?
5. **Attach evidence.** For each attempt, record device, OEM skin, Android version, app package
   version, date, and the outcome. Where a screenshot succeeded, keep only a **redacted** copy —
   MSISDN masked, transaction ID removed, balance cropped out, names removed — and store it in the
   private corpus bucket. Nothing unredacted is retained anywhere, including chat, tickets or
   personal devices.
6. **Repeat the whole matrix once** on a different day and, where possible, a different device of the
   same Android version, to catch flakiness and per-device OEM policy differences.
7. **Check the iOS side separately and record it as context, not as a gate.** iOS has no
   developer-facing equivalent of `FLAG_SECURE` that blocks a user's own screenshot, so the iOS
   question is different: confirm that a screenshot taken on iOS contains the confirmation content
   and can be shared into a Share Extension. Also record the known platform constraint — **iOS
   exposes no cross-app screenshot detection**, so the user must always share explicitly. Never plan
   around automatic detection on either platform.

## 3. Sample size

**4 providers × 6 screens × 3 Android versions = 72 attempt slots**, each attempted by two
screenshot methods, and the whole matrix run twice.

Minimum viable evidence if time is short: **all four providers × screens S1, S3 and S6 × Android 13,
14 and 15 = 36 attempts**, single pass. Anything less is not a result, because a single-provider,
single-version observation cannot distinguish an app policy from an OEM policy.

At least **two distinct devices per Android version**, and at least one device each on a heavily
customised OEM skin and a near-stock build.

## 4. Devices and networks

| | Detail |
|---|---|
| Devices | **Real physical Android devices only.** Emulators are excluded — screenshot policy, OEM overlays and secure-window handling do not reproduce faithfully. |
| Android versions | **13, 14 and 15**, at least two devices each |
| OEM coverage | ≥ 1 heavily customised skin (for example a Xiaomi/Redmi-class build) and ≥ 1 near-stock or Samsung build |
| iOS | One device on the minimum supported version (iOS 17.0) and one current, for the context check in method step 7 |
| Networks | Not relevant to the result, but the devices need connectivity to perform the test transactions |
| Accounts | Test accounts with small balances. Never a personal primary wallet. |

## 5. Pass bar

| Outcome | Definition |
|---|---|
| **PASS** | For **every** provider, at least one confirmation-bearing screen (S1, S3 or S4) yields a screenshot that is (b) created, (c) non-blank and complete, and (d) shareable to a third-party app — on **all three** Android versions. |
| **PARTIAL** | Some providers or some Android versions block. The unblocked combinations proceed on the wallet-screen path; the blocked ones move to the fallback ladder in §7. |
| **FAIL** | All four providers block on all three Android versions, on both screenshot methods. |

Separately recorded, and required regardless of the verdict:

- Whether **S6 (the confirmation SMS in the default SMS app)** is screenshot-able. It is not
  protected by an app's `FLAG_SECURE`, so this is expected to be available and is the primary
  fallback. **If S6 also fails, that is a much larger finding than the main result** and escalates
  immediately.
- Whether **S5 (the provider's own share-receipt surface)** exists per provider, and what artifact it
  produces.

## 6. Result

_Not yet run. Fill on completion, then set the status of [A-006](../assumptions.md) and unblock or
re-scope [SPK-2](./SPK-2.md)._

| Provider | App version | Android 13 | Android 14 | Android 15 | S6 (SMS screenshot) | S5 (share receipt) |
|---|---|---|---|---|---|---|
| bKash | | | | | | |
| Nagad | | | | | | |
| Rocket | | | | | | |
| Upay | | | | | | |

Per cell record: `created / non-blank / shareable` or `blocked (method)`.

**Verdict:** _(PASS / PARTIAL / FAIL)_ · **Date run:** _(empty)_ · **Devices used:** _(empty)_ ·
**Evidence location:** _(empty, redacted artifacts only)_

## 7. Consequence if it fails

**Immediate:** roughly 20–25% of the expected modality mix disappears from the wallet-screen path.
No template work is funded against a blocked artifact.

**Fallback ladder, in priority order** — and the reason this is survivable rather than fatal is that
the first fallback uses the **identical parsing grammar**, so the corpus and the extractor
investment are not stranded:

| # | Fallback | Note |
|---|---|---|
| **(a)** | **Screenshot of the confirmation SMS in the default SMS app** | **Primary fallback.** Not subject to the wallet app's `FLAG_SECURE`; the text grammar (amount, fee, balance, transaction ID, counterparty, timestamp) is the same one the templates already target. [SPK-2](./SPK-2.md) re-stratifies its 300-artifact corpus onto this without changing its pass bar. |
| (b) | The provider's own share-receipt or download-receipt output, where one exists | Recorded in this experiment as S5 |
| (c) | Paste transaction text into the app | Low friction for a motivated user, poor discoverability |
| (d) | Voice | Always available; increases the load on [SPK-1](./SPK-1.md)'s accuracy result |

**What must be written down, not absorbed:**

- [A-006](../assumptions.md) status changes to `falsified`, and [A-010](../assumptions.md) (modality
  mix) is re-baselined with the share redistributed.
- [SPK-2](./SPK-2.md) switches artifact type before it starts. Its hypothesis and pass bar are
  unchanged; only the corpus source changes.
- Defensibility layer 2 in [competitive-landscape.md §2](../competitive-landscape.md) is
  re-described in terms of the SMS grammar rather than the wallet screen.
- If **even the SMS screenshot fails**, the MFS grammar stops being a defensibility layer at all,
  voice and manual absorb the entire mix, and the founder decides whether that changes positioning —
  recorded as a `D-nnn`.

**Reminder of what is never a response to this result:** requesting `READ_SMS` or
`RECEIVE_SMS`. Android restricts them to default handlers and approved exceptions, iOS forbids SMS
access entirely, and automated SMS reading is a store-policy trap, not a feature. It stays on the
never list in [roadmap.md](../roadmap.md) whatever EXP-02 returns.

## 8. Related

[SPK-2](./SPK-2.md) · [SPK-1](./SPK-1.md) · [A-005](../assumptions.md) ·
[A-006](../assumptions.md) · [A-010](../assumptions.md) · [R-002](../risk-register.md) ·
[competitive-landscape.md](../competitive-landscape.md) · [roadmap.md](../roadmap.md) ·
[capture-spec.md](../../02-requirements/capture-spec.md) ·
[security-privacy.md](../../06-quality/security-privacy.md)
