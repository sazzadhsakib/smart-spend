---
status: approved
owner: founder
version: 0.1.2
updated: 2026-08-11
phase: discovery
---

# Positioning and claim discipline

## 1. The wedge sentence

> **In Bangladesh, log a spend by speaking or snapping — *"chal ar dim, dedh hajar"* — and it is
> saved before the network comes back.**

Three things are doing work in that sentence, and each is testable:

| Fragment | The claim | The test that keeps us honest |
|---|---|---|
| *"chal ar dim, dedh hajar"* | Colloquial, code-switched Bangla with an omitted `taka` and a fractional multiplier (`dedh` = 1.5 × `hajar`) is parsed correctly. | Deterministic normalizer fixtures (N1–N7, ≥120 cases, 100% pass in PR CI) plus amount accuracy on the sealed holdout. [eval-gates.md](../06-quality/eval-gates.md) |
| *"speaking or snapping"* | Voice and image are both first-class, and the wallet screenshot is a real path, not an aspiration. | [SPK-2](./spikes/SPK-2.md), gated by [EXP-02](./spikes/EXP-02.md). |
| *"before the network comes back"* | The row is durable on device before any network call. | Metric (b): capture → durable local write ≤ 150 ms p95 on LOW. [SPK-4](./spikes/SPK-4.md) |

## 2. Positioning statement

> For **salaried Bangladeshis aged 22–40** who want to know where their money goes but abandon every
> budget app within two weeks, **SmartSpend AI** is a personal finance tracker built around
> **Bangla voice capture and MFS screenshot capture that works with no network at the moment of
> capture** — unlike **Money Manager and Monefy**, which are typing-first, and unlike
> **Copilot and YNAB**, which depend on bank feeds that do not exist in Bangladesh.

Notes on what this statement deliberately does not say:

- It does not say *"the only app where you never type"*. English voice-first expense apps already
  ship, and our own review/correction loop involves typing. The defensible, testable claim is
  **Bangla + MFS + offline**, not *never type*.
- It does not claim automatic import. We claim assisted entry.
- It names the frame of reference as *personal finance tracker*, not *budgeting app* — the job is
  recording, and budgeting is one feature on top.

## 3. Target segment

| | Primary | Secondary A | Secondary B |
|---|---|---|---|
| Who | Salaried professional, 22–40, Dhaka/Chattogram | Freelancer with irregular income | Household manager tracking family cash |
| Payment reality | MFS + cash, occasional debit card | MFS + bank transfer, foreign inbound | Cash-dominant, one shared wallet |
| Device | Android mass tier Tk 12,000–20,000, 4 GB; iPhone present in the top income decile and the diaspora | Mixed; iPhone over-indexed | Android mass tier, often a shared handset |
| Why they churn today | Manual entry cost | No record when tax/client questions arrive | Loses track between people |
| Full definition | [personas-jtbd.md](./personas-jtbd.md) | | |

**Deliberately not the target in v1:** micro-merchants (that is TallyKhata's khata job, and it is
business bookkeeping, which we are not — see [brief.md §6](./brief.md)), corporate expense
reimbursement (Expensify/Zoho own it, it is per-seat B2B), and the non-Bangladesh diaspora as a
primary segment (they are welcome and iOS ships in v1, but nothing is built for their market first).

**Both iOS and Android ship in v1, both fully functional.** Positioning does not carry a platform
qualifier and marketing must never imply one platform is the "real" version.

## 4. Claims we will never make

This list is enforceable. Any string in a store listing, screenshot, video, landing page, in-app
copy, or press response is checked against it before it ships, and
[copy-deck.md](../05-ux/copy-deck.md) carries the banned-verb lexicon that implements it. Breaking
one of these is a store-review, trademark or regulatory problem, not a tone problem.

### 4.1 Never promise "you will never type again"

| Banned | Why it is false or dangerous | Say instead |
|---|---|---|
| "You will never type again" | Word error rate on code-switched Bangla in market noise is materially non-zero ([A-007](./assumptions.md)); the review queue exists precisely because the model will be wrong. | "Speak it. Fix it in one tap if we got it wrong." |
| "No typing" / "Zero typing" | Same. Manual entry is a shipped, first-class path — we recommend it in noisy or public settings. | "Typing is the fallback, not the default." |
| "100% accurate" / "never wrong" / "perfect Bangla" | No accuracy number may be published unless it is measured on the sealed holdout and dated. | Publish the measured number with its date and its conditions, or say nothing. |
| "Understands any accent / any dialect" | Regional coverage in the golden set is stratified but finite. | "Built for how people actually say amounts in Bangla." |
| "Fully automatic" / "hands-free tracking" | Implies unattended import. Nothing imports itself; the user initiates every capture. | "One action per spend." |
| "Works offline" *(unqualified)* | Capture works offline. Parsing does not — it queues. An unqualified claim creates a broken promise the first time a user waits three hours for a row. | "Saves offline instantly, parses when you're back online." |
| "Records in the background" / "always listening" | We never listen when the user has not started a capture; claiming otherwise is both false and a Play Data Safety contradiction. | "Records only while you hold the button." |

### 4.2 Never imply bank-grade guarantees

We are not a bank, are not licensed, hold no funds, and carry no deposit protection. Language that
borrows a bank's credibility is a regulatory hazard and a trust liability the first time we have an
incident.

| Banned | Say instead |
|---|---|
| "Bank-grade security" / "bank-level encryption" / "military-grade" | Describe the actual control: "Your data is encrypted on your device and locked behind your device passcode." |
| "Your money is safe with us" | We never hold money. "We never touch your money — we only record what you tell us." |
| "Guaranteed" / "100% secure" / "unhackable" | "We publish exactly what we store, for how long, and who we send it to." |
| "Insured", "protected", "regulated", "licensed" | Nothing. These words are false for us. |
| "We are Bangladesh Bank compliant" | Nothing, until counsel says otherwise in writing (see [A-015](./assumptions.md)). |
| "Your data never leaves your phone" | Materially false — voice and images go to third-party models. "Capture stays on your phone until you're online; then we send it to be transcribed and delete the audio in 7 days." |

Also never in this class: financial advice verbs. No "you should", "we recommend", "invest",
"save more", "cut back". All numeric user-facing copy is templated. See
[brief.md §6](./brief.md) and R-012 in [risk-register.md](./risk-register.md).

### 4.3 Never use bKash / Nagad / Rocket / Upay marks, or imply partnership

These are registered marks of live financial institutions. Two separate risks apply: **trademark**
(their counsel), and **store review** (Google Play and App Store both reject apps that imply an
unauthorised relationship with a financial service, and both reject third-party logo use in icons
and screenshots). We have no agreement with any of them and will not have one.

**Hard rules:**

1. **No logos, wordmark artwork, brand colours or icon derivatives** anywhere: app icon, splash,
   onboarding, screenshots, store listing images, feature graphic, website, videos, presentations.
2. **No brand name in the app title, subtitle, keyword field, or ASO keyword set.** "bKash" in a
   keyword field is the single most likely cause of a first-submission rejection.
3. **No claim of integration, partnership, support, endorsement, certification, or affiliation.**
   Banned strings include "works with bKash", "bKash integration", "connect your bKash",
   "official", "partner", "powered by".
4. **Descriptive, nominative reference in body text only, where factually accurate, unstyled, and
   non-prominent.** The permitted construction is about the *user's own screenshot*, not about the
   provider: "Share a screenshot of a payment confirmation from your mobile wallet app."
   Where a provider must be named at all (for example a wallet picker in the review card), it
   appears as plain text at body weight, never as a logo, never larger than surrounding text, with
   a visible "not affiliated" disclosure in the store listing and in Settings → About.
5. **In code and data, providers are opaque slugs** (`wallet_provider: bkash | nagad | rocket |
   upay`) in a seeded config table, never bundled brand assets. Adding a provider is a config
   change, never an asset drop. See [taxonomy.md](../03-domain/taxonomy.md).
6. **Never suggest we can read their SMS or access their account.** We cannot, we will not ask for
   `READ_SMS`, and iOS forbids it entirely.

Same rules apply to Pathao, Foodpanda, Shwapno, Meena Bazar, Agora, Chaldal and every other merchant
in the gazetteer: names may exist as data rows for matching, never as brand assets in the UI or the
store listing.

### 4.4 Never make a claim that no gate measures

The general rule behind all of the above: **a public claim must map to a numeric gate in
[eval-gates.md](../06-quality/eval-gates.md) or [non-functional.md](../02-requirements/non-functional.md),
or it is deleted.** If we cannot cite the measurement and its date, we do not say it. `<TBD-…>` in a
document is acceptable; an unmeasured superlative in a store listing is not.

## 5. Naming rules

**Product name:** SmartSpend AI. Store title `SmartSpend AI` with a descriptive subtitle; the
subtitle carries the category words, never a competitor or provider mark.

| Rule | Detail |
|---|---|
| No third-party mark in any name | Not in the product name, package/bundle ID, deep-link scheme, domain, social handles, or repo names. |
| No regulated-institution words in the name | Never "Bank", "Wallet", "Pay", "Cash", "Loan", "Credit", "Invest" as a name component. They invite both store-review scrutiny under financial-services policy and regulator attention. |
| Feature names describe the action, not the model | "Speak a spend", "Snap a receipt", "Review queue". Never "AI Assistant", "Smart Insights", "Copilot", "Advisor" — the last two are competitor marks and an advice claim respectively. |
| The AI is named only where it changes user behaviour | Users need to know that audio and images go to a cloud model, because that is a consent fact. They do not need vendor or model names in the UI. Vendor names live in [dpa-status.md](../07-ops/dpa-status.md) and the privacy policy. |
| Bangla naming is translated, not transliterated, and lives in config | Display names come from `config/locales/bn-BD.json`. Never concatenate strings; never hardcode a Bangla name in code. |
| Category and provider identifiers are stable machine IDs | `food.groceries`, `wallet_provider: bkash`. Display names are locale strings and may change; IDs never do. |
| Internal codenames never ship | Milestone and spike IDs (M1, SPK-4, EXP-02) are internal vocabulary. They must not appear in user-facing copy. |

## 6. Positioning risks

| Risk | Where it is tracked |
|---|---|
| bKash or Nagad ships its own spend summary, collapsing the "one ledger across wallets" claim | [R-007](./risk-register.md), quarterly teardown |
| An incumbent bolts on cloud voice and neutralises the wedge | [R-009](./risk-register.md), [A-002](./assumptions.md) |
| Store rejection over financial-services policy, third-party marks or data-safety labels | [R-013](./risk-register.md) |
| Accuracy falls far enough that "speak it" becomes a false promise and the positioning has to change | [R-001](./risk-register.md) |

## Change log

| Version | Date | Change |
|---|---|---|
| 0.1.0 | 2026-08-10 | First draft. Wedge and positioning statement carried from the market section with the "never type" claim removed; adds the enforceable banned-claims list, the MFS trademark rules and the naming rules. |
| 0.1.1 | 2026-08-10 | Seam-audit defect 43 (K-17): [A-007] cited at the WER restatement in §4.1. |
| 0.1.2 | 2026-08-11 | Seam-audit residual 2 (K-03): the stable-machine-ID example is `food.groceries`, not `cat.food.groceries`. |
