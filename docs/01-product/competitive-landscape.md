---
status: approved
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: discovery
---

# Competitive landscape

The wedge we have to close is stated in [positioning.md](./positioning.md): *log a spend by speaking
or snapping, in Bangla, and have it saved before the network comes back.* A competitor "closes our
wedge" only if it does all four of: (1) accepts colloquial code-switched Bangla, (2) accepts a
Bangladeshi wallet confirmation without a bank feed, (3) persists the capture with no network, and
(4) costs the user less attention than not bothering. Every row below is judged against those four.

Figures carry their as-of date. Where a figure is an estimate rather than a verified source, it is
registered in [assumptions.md](./assumptions.md).

## 1. The field

| Player | What it is | Strength | Why it does not close our wedge |
|---|---|---|---|
| **Do nothing — Notes app, mental math, a paper khata** | The actual default. Free, zero friction, already installed, no login. | **This is the retention baseline. Most people who churn out of a budget app return here, not to a rival app.** Costs zero setup, never nags, never asks for a permission, works at 0% battery of attention. | It does not aggregate. There is no month total, no category split, no "where did Tk 8,000 go". That is the only thing we sell — and it means **our comparison is not "better than Monefy", it is "worth more than nothing".** If capture costs more attention than the mental note it replaces, we lose to this row and nothing else in this table matters. |
| **Money Manager (Realbyte)** | The incumbent in Bangladesh installs. Ad-funded, double-entry, offline. | Genuinely fast offline form entry. Runs on 4 GB and below. Double-entry means assets/liabilities are real, not a toy. Long install base and habit in BD. Free tier is usable. | **Zero AI of any kind** — every field is typed. No voice, no receipt, no screenshot ingestion, no Bangla number-word handling. Dated UI, weak multi-currency. It is the best expression of the typing-first product, which is the product being abandoned. It owns the "serious tracker" slot but does nothing about the entry cost that causes churn. |
| **Monefy** | Manual-speed specialist: category ring + numpad. | **Best-in-class manual entry — roughly a 4-second, few-tap add, plus a home widget.** Clear, memorable, works offline, no account needed. | No merchant field, no notes worth the name, no AI, no receipt, no screenshot, no Bangla anything. But **its ~4 s is the bar our manual path must match** — our manual entry is a first-class path precisely because Monefy proved people will use a fast one. If our AI capture is slower than Monefy's typing, the AI is decoration. The binding manual-entry number lives in [capture-spec.md](../02-requirements/capture-spec.md). |
| **Wallet (BudgetBakers)** | Bank-sync-first tracker with receipt OCR ("Magic Receipt"). | Real line-item OCR in production. 4,000+ bank connections. Mature budgeting, shared accounts, good design. | Bank sync is close to worthless in Bangladesh — 3 of 118 BD banks are reachable by any global aggregator, and cards are ~1.4% of the population by credit card. No voice path at all. OCR is trained and tuned on Latin-script printed receipts; Bangla thermal-paper receipts are untested and materially harder. Everything else is form-first. |
| **Spendee** | Clean shared-wallet tracker. | Best-looking shared/household wallets in the category; strong design language; cash wallets are first-class. | Capture is manual. Feeds cover EU/US only. No voice, no Bangla, no MFS awareness. Its household feature is the one thing we would eventually want, and it is deferred on our side — but it is not a capture product. |
| **YNAB** | A budgeting *method* with software attached. | Strongest community and retention in the category. The friction is deliberate — the method requires you to touch every transaction. | $109/yr ≈ Tk 13,300 — off the map for the target segment. US/CA bank feeds. Its philosophy is the opposite of ours: it wants you to think about every entry; we want the entry to cost nothing so you keep going. Not a competitor in BD at any price. |
| **Copilot Money** | US personal finance with the best categorisation ML in the category. | Category prediction and merchant cleanup are genuinely excellent. Beautiful, fast, opinionated. | iOS-only, Plaid-dependent, ~$95/yr. **It structurally cannot enter Bangladesh** — its entire product assumes a feed we do not have. Useful as a quality bar for the ledger half; irrelevant as a threat. |
| **Expensify / Zoho Expense** | B2B expense reimbursement with the strongest production receipt OCR (SmartScan / Autoscan). | The most battle-tested receipt extraction in the market: line items, duplicate detection, policy rules. Zoho has a real Bangladesh footprint through its wider suite. | B2B reimbursement, priced per seat, sold to finance teams. English receipts, no voice path, no cash-first assumption, no MFS confirmations, and a workflow (submit → approve → reimburse) that has nothing to do with a household ledger. A salaried user does not file a report against their own tea. |
| **bKash / Nagad** *(structural, see §3)* | The payment rails themselves. | Own 100% of their own wallet data and the distribution to reach every user of it. bKash ~70M registered users *(2024)*. Could ship a monthly spend summary in a quarter. | Each sees **only its own wallet** — blind to cash (the majority of BD transaction count), to every other MFS provider, and to cards. A per-wallet summary is a statement, not a household ledger. Regulated, slow-moving, and with no advertising ARPU to defend that would justify categorisation work. **Highest-severity structural threat regardless — §3.** |
| **TallyKhata and local khata apps** | Micro-merchant credit ledger. | Real Bangladesh distribution, Bangla UI, offline-first, free, trusted. Owns the "Bangla + offline + finance" install slot. | Business bookkeeping — who owes the shop what — not personal spend. No AI capture. Adjacent rather than competing, but it means the install slot and the word *hisab* are already claimed by something people already have. |
| **Cleo** | LLM persona over a connected bank. | Strong retention hooks, chat-native, real personality. Proves LLM UX can carry engagement. | Requires a connected bank account. No capture layer at all — the rows arrive by feed. US/UK only. |
| **Voice-first indies** (Vocash, Vossa, ExpenseEasy, Receiptix, TrackMyExpense and similar) | Already shipping voice → ASR → LLM → row, in English, in 2026. | **They prove the pipeline works and that the idea is not novel.** Some are well-built. Several are one developer. | English-centric ASR and prompts; no colloquial Bangla number handling; no offline capture queue (most fail on airplane mode); no MFS awareness; no Bangladesh distribution, ASO or language. They are the reason we must never claim "the first voice expense app" — see [positioning.md §4](./positioning.md). |

## 2. Our defensibility, ranked honestly

**Start with what is not a moat.** The core pipeline — record audio, send to a hosted ASR, send the
transcript to an LLM with a JSON schema, write a row — is commoditised. A competent solo developer
rebuilds it in **2–3 weeks**. It is table stakes and we will never describe it as our advantage.

What is actually defensible, hardest first, with an honest copy-time estimate. "Local team" means a
funded Bangladeshi team of 3–5 with Bangla-native product sense; "global incumbent" means Realbyte,
BudgetBakers or Monefy deciding to serve this market properly.

| # | Layer | What it actually is | Local team | Global incumbent | Why the estimate is what it is |
|---|---|---|---|---|---|
| **1** | **Colloquial Bangla amount normalization** | Deterministic N1–N7 rules for `hazar / lakh / koti / sho / shaŗe / deŗ / aŗai` in Bangla script, Roman script and Banglish, Bengali numerals ০–৯, with `taka` usually omitted. Runs pre-model *and* post-model as an independent second path; no auto-commit unless the two agree within ৳1. | **Rules in 4–6 weeks; parity on the long tail 9–12 months** | 12–18 months, and only with a local hire | The rules are reverse-engineerable by any Bangla speaker who probes our app for a week. What is not copyable quickly is the **labelled edge-case corpus** — regional variants, elision, misheard magnitudes — and the calibration that turns it into a safe auto-commit gate. The asset is the corpus and the gate, not the regex. |
| **2** | **MFS confirmation grammar** | Versioned, regex-first template parsers for bKash/Nagad/Rocket/Upay confirmation screenshots and confirmation-SMS screenshots, with an LLM fallback. | **3–6 months** to first parity, then a permanent treadmill | 6–12 months | Requires field collection of real confirmations across app versions, device sizes and locales. **It decays** — every MFS app redesign breaks templates. The defensible part is therefore the *maintenance cadence and the corpus pipeline*, not the templates. Entirely contingent on [EXP-02](./spikes/EXP-02.md); if `FLAG_SECURE` blocks screenshots, this layer moves to the confirmation-SMS screenshot, which uses the same grammar. |
| **3** | **BD merchant gazetteer + Bangla↔Latin fuzzy matching** | ~1,200 seeded BD entries (chains, long-tail, MFS counterparty names), NFC normalization, transliteration, blocking + scored matching with accept/disambiguate/verbatim bands. | **2–4 months** for a comparable seed | 3–6 months | The 700 long-tail entries come from public OSM/Places exports — copyable in days. The non-copyable parts are the MFS counterparty names harvested from consented captures and the **correction-memory feedback loop**: every user correction improves matching for everyone. That flywheel is a weak network effect, but it is the only compounding asset here. |
| **4** | **Calibrated auto-commit** | Computed confidence (validators + model score, isotonic-calibrated on a sealed holdout) plus the auto-commit predicate; ≥70% auto-commit at ≤1% wrong-amount as a release gate. | **3–6 months** | 3–6 months | Not conceptually hard. Hard because it requires a **sealed, dual-annotated holdout** in Bangla that nobody can buy. Whoever ships without one either reviews everything (bad UX) or auto-commits wrong amounts (fatal). |
| **5** | **Offline capture queue with a zero-network guarantee** | Local-first durable write ≤ 150 ms p95, encrypted store, hand-rolled outbox, unlimited transport retries, stalled rows surfaced not deleted, verified across the full bad-network matrix. | **2–3 months** | 2–3 months | Fully copyable. It survives as an advantage only because almost nobody prioritises it — it is invisible in a demo and expensive in test infrastructure. It is a discipline advantage, not a technology one. |
| — | **The pipeline** (audio → ASR → schema LLM → row) | | **2–3 weeks** | 2–3 weeks | Not a moat. Never claim it. |

**The honest conclusion.** No single layer above is durable. The compound of 1–5 buys roughly a
**12-month lead over a serious local entrant** and rather less against a determined incumbent with a
local hire. Two things extend it, and neither is technology:

1. **Being the only ledger that spans all wallets *plus cash*.** Every structural competitor is
   single-wallet by construction (§3). This is the claim to defend.
2. **The correction flywheel.** Corrections improve the gazetteer, the normalizer fixtures and the
   calibration set. It only compounds if the review loop is genuinely cheap — which is why the
   review queue is a P0 surface and not a settings screen.

The risk that an incumbent bolts on cloud voice inside 12 months is tracked as
[A-002](./assumptions.md) / [R-009](./risk-register.md). The current judgement is that they *can* do
it in a quarter and lack the ad-ARPU incentive to bother — that judgement is medium confidence and
is exactly what the quarterly teardown exists to falsify.

## 3. The structural threat: bKash or Nagad ships a spend summary

This is the highest-severity item in this document and the reason [R-007](./risk-register.md) exists.

**Why it is severe.** They own both halves of what we are assembling:

- **The data.** Every transaction on their rail is already structured, already categorised by
  counterparty type, already timestamped, already attributed to a verified identity. They need no
  ASR, no OCR, no gazetteer, no confidence calibration, no review queue. Their accuracy is 100% by
  construction. Our entire defensibility stack in §2 exists only because we are reconstructing data
  they already hold.
- **The distribution.** bKash's registered base *(~70M, 2024)* is larger than any install target we
  could set. A summary tab shipped inside an app that people already open weekly costs them one
  release and costs us the majority of the "why not just use the wallet's own numbers" argument.

**Why it is nonetheless limited — and this is our actual defence:**

| Their constraint | Why it holds |
|---|---|
| **They see one wallet** | A bKash summary is blind to Nagad, to Rocket, to cards, and to every taka of cash. Cash remains the majority of transaction count in Bangladesh ([A-001](./assumptions.md)). A per-wallet statement is not a household ledger, and a user with two wallets plus cash gets a *worse* answer from three separate summaries than from one. |
| **They have no categorisation incentive** | Categorisation is only worth building if you monetise attention or sell insight. Their revenue is transaction fees. A spend summary is a retention garnish for them and the entire product for us. |
| **They are regulated and slow** | Anything that looks like financial profiling of a customer invites Bangladesh Bank attention. Their release cadence for non-core features reflects that. |
| **They will not build for a rival's rail** | No MFS provider will ever ingest a competitor's transactions. Structurally, no incumbent can occupy the position we are claiming. Only a neutral third party can. |

**What would change the assessment** — any one of these means we re-plan, not merely note it:

- A wallet ships a summary that ingests *manual* or *cross-wallet* entries.
- Two wallets interoperate on a shared statement standard, or Bangladesh Bank mandates one.
- A wallet acquires or white-labels a personal-finance app.
- Open Banking guidelines land materially earlier than the 2028+ consumer-access estimate in
  [A-004](./assumptions.md).

### 3.1 Standing watch item — quarterly competitor teardown

| Field | Value |
|---|---|
| **Cadence** | Quarterly, first business week of **February, May, August, November**. Next: 2026-11-02. |
| **Owner** | Founder (product hat). Cost: Tk 0, staff devices, ~3 hours. |
| **Scope** | bKash, Nagad, Rocket, Upay, TallyKhata, Money Manager (Realbyte), Monefy, Wallet (BudgetBakers), plus a Play/App Store search sweep for new BD voice-expense entrants. |
| **Method** | Install or update the current production build on a staff device; walk the primary flow; diff the feature list against the previous teardown; capture store-listing changes (title, subtitle, keywords, screenshots); read the last two release notes; note any voice, receipt, OCR, summary or categorisation surface. Record findings in a dated file under `06-quality/reviews/`. |
| **Trip-wires that force an immediate re-plan** | (1) Any MFS app ships a spend summary, categorisation, or a "where your money goes" surface. (2) Any incumbent tracker ships voice capture in *any* language. (3) Any competitor ships Bangla number-word parsing. (4) A new BD entrant reaches a visible install tier with a voice capture path. |
| **Feeds** | [A-002](./assumptions.md) (incumbents will not add voice within 12 months), [A-003](./assumptions.md) (MFS wallets stay single-wallet), [R-007](./risk-register.md), [R-009](./risk-register.md). |
| **Failure mode to avoid** | A teardown that is performed and then filed. Every teardown must end with an explicit `confirmed` / `revised` / `falsified` verdict written back onto A-002 and A-003 in [assumptions.md](./assumptions.md). |

## 4. What this means for the plan

1. **Beat "do nothing" first.** Every latency target in [brief.md §5](./brief.md) exists because the
   baseline competitor is a mental note that costs nothing.
2. **Match Monefy on manual entry.** The AI paths must be faster than the best typing product, or
   they are decoration. Manual entry ships as a first-class path, not a fallback.
3. **Never claim the pipeline.** Claim Bangla + MFS + offline, all three measured.
4. **Treat layers 1–3 as corpora, not code.** The fixtures, templates and gazetteer are the asset;
   budget for their maintenance from M1, not from GA.
5. **Watch the rails quarterly and write the verdict down.**

## Change log

| Version | Date | Change |
|---|---|---|
| 0.1.0 | 2026-08-10 | First draft. Competitor table with the do-nothing baseline made explicit; defensibility re-ranked with copy-time estimates per layer; bKash/Nagad structural threat and quarterly teardown formalised as a standing watch item. |
