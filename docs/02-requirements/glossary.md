---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 2-requirements
---

# Glossary

Domain terms, Bangladesh mobile-financial-services terms, and the **Bangla number lexicon**.

§6 is not background reading. It is the specification input to the deterministic amount normalizer —
the `N1`–`N7` rule set defined in [ai-pipeline.md](../04-architecture/ai-pipeline.md) — which runs
both pre-model and post-model as an independent second path. **No capture auto-commits unless the
normalizer and the model agree on the amount within ৳1.** An error in §6 is an error in the ledger.

## 1. How to read the transliterations

Every Bangla entry is given in **Bangla script** and in a **Roman transliteration**. The Roman column
is deliberately *not* IAST or ISO 15919 — it is the pragmatic "Banglish" spelling that speech-to-text
engines and users actually produce. Where a sound has several common Banglish spellings, all of them
are listed in §6.9, because the tokeniser must fold them all to one lexeme.

Two conventions:

- `ŗ` marks the retroflex flap ড় (as in **shaŗe**, **aŗai**, **deŗ**). It is almost never typed; the
  variant list carries the forms that are.
- `ţ` marks the retroflex ট / ট় (as in **shaţ**, 60), distinguishing it from the dental ত in
  **shat** (7). This distinction is invisible in ordinary Banglish and is a live source of
  order-of-magnitude error — see §6.10.

## 2. Product and domain terms

| Term | Meaning |
|---|---|
| **Capture** | One user act that produces one row: a voice note, a photo, a shared image, or a manual entry. The unit of everything. |
| **Capture appliance** | The product's own description of itself. SmartSpend is a capture appliance with a ledger attached; the dashboard is table stakes. |
| **Capture surface** | An entry point that starts a capture. v1 P0 surfaces: the in-app capture screen, the share-sheet target for `image/*`, and manual entry. Widgets, QS tiles, Siri and Assistant shortcuts are P1. |
| **Modality** | Voice, receipt photo, wallet screenshot, or manual. Determines the extraction path and the evidence type. |
| **Local-first commit** | The capture row and its media reach durable local storage and return control before any network call. Capture never depends on connectivity, auth or quota. |
| **Outbox** | The device-side queue of captures and field changes awaiting upload. Hand-rolled, not an ORM sync engine. |
| **Drain** | Processing the outbox. Triggered on every foreground and every capture invocation; never dependent on `BOOT_COMPLETED`. See [device-matrix.md](./device-matrix.md) §3. |
| **Stalled** | 8 **server-acknowledged** failures. Transport failures never accrue. A stalled row surfaces in the review queue as a prefilled manual-entry draft; it is not terminal. |
| **Provisional** | Amount, currency and direction cleared their bars; a lower-tier field (usually category) did not. Counts in spend totals, never triggers a budget alert. |
| **`needs_review`** | Amount, currency or direction failed its bar, or the second path disagreed. Visible in the ledger, excluded from every total. |
| **Auto-commit** | A parsed capture written straight to `confirmed` with no human touch, only when the full auto-commit predicate holds. Target ≥70% auto-commit at ≤1% wrong-amount on the sealed holdout — both are release gates. |
| **Second path** | The deterministic Bangla amount normalizer running independently of the model. Agreement within ৳1 is a precondition of auto-commit. This, not the model, is the moat. |
| **Normalizer** | The `N1`–`N7` deterministic rule set that turns Bangla, Banglish and mixed-script number expressions into `amount_minor`. Consumes §6. |
| **Computed confidence** | Confidence derived from deterministic validators (amount regex, currency token present, merchant in gazetteer, date within −365..+1 days) combined with the model score and isotonic-calibrated. **Never the model's self-reported score.** |
| **Evidence span** / `amount_source_span` | The exact substring of the transcript or OCR text the model claims the amount came from. If it is absent from the source, the capture routes to review. |
| **Magnitude gate** | An amount ceiling above which a `flow='spend'` capture cannot auto-commit. Income and transfers always route to review in v1. |
| **Correction memory** | Per-user rules learned from confirmed corrections: merchant→category, merchant→payment method, and aliases. Can never influence amount, currency or direction. |
| **Alias** | A user-authored mapping from a spoken or written token to a category or merchant (`"chai" → cat.food.tea_snacks`). Outranks learned rules. |
| **Gazetteer** | The seeded merchant table used for normalisation and fuzzy matching of merchant mentions. |
| **Golden set (GS-v1)** | 600 dual-annotated items (240 audio / 360 image), κ ≥0.95 on amount and ≥0.85 on category, split 70/30 dev / sealed holdout. |
| **Sealed holdout** | The 30% split never used for prompt, rule or threshold iteration. Unlocked once per release candidate. |
| **Minor units** | Money is `bigint` minor units + an ISO-4217 code + a per-currency exponent. BDT exponent is 2 (1 taka = 100 poisa). **Never floats.** |
| **`occurred_local_date`** | The local calendar date of the spend, derived from the timezone offset stored at capture time. Drives every period boundary. |
| **`rev` / `field_rev`** | Row-level and field-level revision counters enabling field-level merge. User-sourced fields beat model-sourced fields regardless of clock. |
| **Dedupe key** | A UUIDv7 minted on device before any network call. Backed by a server unique index, plus a unique `(user_id, wallet, trxid)` for re-shared wallet screenshots. |
| **Quota** | 30 AI captures/month, 20/day burst, unlimited manual entry. Enforced on **parsing**, never on capture. |
| **Invite cap** | v1 is free and capped at 5,000 users. No billing code, no tiers. |
| **Prompt injection, first order** | Instruction text inside a photographed receipt or transcript aimed at the parser. |
| **Prompt injection, second order** | The same text, stored as merchant memory and re-injected into every later prompt for that merchant. See [review-correction-spec.md](./review-correction-spec.md) §9. |
| **Untrusted-content wrapping** | Enclosing all model-visible source text — including merchant memory — in a marker that declares it data, not instructions. |
| **Redaction** | Masking MSISDNs, HMAC-hashing TrxIDs, dropping balance lines and replacing personal names before any vendor call. |
| **ZDR** | Zero data retention. A vendor endpoint without it, plus a written no-training commitment, is disqualified regardless of accuracy. |
| **RLS / FORCE RLS** | PostgreSQL row-level security, forced so it applies to the table owner too. One policy per verb, `WITH CHECK` on every write. |
| **`LOW` / `MID`** | Reference devices. `LOW` = 2 GB / Android 11 / Snapdragon 439 class. All p90 gates are measured on `LOW`. |
| **WER / RTF / κ** | Word error rate (diagnostic only, gates nothing); real-time factor; Cohen's kappa inter-annotator agreement. |

## 3. Bangladesh mobile financial services

MFS is the payment layer in Bangladesh, not cards. Roughly 2.5M credit cards exist against tens of
millions of active MFS accounts, and cash still dominates transaction count.

| Term | Bangla | Meaning |
|---|---|---|
| **bKash** | বিকাশ | The largest MFS provider (BRAC Bank affiliate). Confirmation short code 16247, USSD `*247#`. **Never used as branding or in a logo — trademark exposure and reliable store rejection.** |
| **Nagad** | নগদ | MFS provider associated with the Bangladesh Post Office. Short code 16167, USSD `*167#`. |
| **Rocket** | রকেট | Dutch-Bangla Bank Mobile Banking. USSD `*322#`. |
| **Upay** | উপায় | UCB Fintech MFS. USSD `*268#`. v1.1 for template extraction. |
| **Cash In** | ক্যাশ ইন | Depositing physical cash into a wallet through an agent. A `transfer`; only the fee is spend. |
| **Cash Out** | ক্যাশ আউট | Withdrawing cash from a wallet through an agent or ATM. Carries a percentage fee. A `transfer`; **only the fee is spend**. |
| **Agent / agent point** | এজেন্ট | A licensed retail outlet performing cash-in and cash-out. The physical network MFS runs on. |
| **Send Money** | সেন্ড মানি | Person-to-person transfer within the same wallet. A `transfer`; only the fee counts, with a one-tap "This was an expense" affordance. |
| **Add Money** | অ্যাড মানি | Bank or card into wallet. A `transfer`; fee only. |
| **Merchant Payment / Payment** | পেমেন্ট | Paying a merchant from a wallet. An `expense`; amount plus fee. |
| **Mobile Recharge** | রিচার্জ | Airtime or data top-up. An `expense`; amount plus fee. Categorises to `cat.bills.mobile_internet`. |
| **TrxID** | ট্রানজেকশন আইডি | Transaction ID on an MFS confirmation. Roughly 10 uppercase alphanumeric characters. The natural dedupe key for wallet screenshots; **HMAC-hashed before any vendor call.** |
| **MSISDN** | মোবাইল নম্বর | The subscriber number. BD pattern `(?:\+?880\|0)1[3-9]\d{8}`. **Stored masked to last 4 only.** |
| **`balance_after`** | ব্যালেন্স | Remaining wallet balance printed on a confirmation. Retained as evidence because it is the only signal that detects captures the user missed entirely. **Never presented as an account balance** and never sent to a vendor. |
| **Confirmation SMS** | কনফার্মেশন এসএমএস | The semi-structured English SMS bKash and Nagad send after a transaction. Highly regex-parseable, and the fallback ingestion path if MFS apps block screenshots. |
| **`FLAG_SECURE`** | — | The Android window flag that blocks screenshots. If MFS apps set it on transaction screens, screenshot ingestion — 20–25% of the expected modality mix — disappears. Resolved by **EXP-02**. |
| **EFD / SDC** | — | Electronic Fiscal Device / Sales Data Controller: NBR-mandated VAT machines that produce printed receipts at restaurants and chains. The reason printed receipts exist at all in parts of the economy. |
| **NBR** | এনবিআর | National Board of Revenue. |
| **BB** | বাংলাদেশ ব্যাংক | Bangladesh Bank, the central bank. We hold no funds and move no money, so no PSP/PSO/MFS licence applies. |
| **PDPA 2026** | — | Bangladesh's Personal Data Protection Act, 2026; enforcement mechanisms expected around May 2027. Requires storage to stay region-portable. |
| **Taka / poisa** | টাকা / পয়সা | BDT. 1 taka = 100 poisa; exponent 2. Symbol ৳. In speech "taka" is usually omitted entirely. |

### 3.1 Everyday spend vocabulary that appears in captures

| Bangla | Roman | Meaning | Typical category |
|---|---|---|---|
| বাজার করা | bazar kora | to do the grocery shopping | `cat.food.groceries` |
| কাঁচা বাজার | kacha bazar | wet market (fresh produce, fish, meat) | `cat.food.kacha_bazar` |
| চাল আর ডিম | chal ar dim | rice and eggs | `cat.food.groceries` |
| নাস্তা | nasta | breakfast, snack | `cat.food.tea_snacks` |
| চা | cha / chai | tea | `cat.food.tea_snacks` |
| রিকশা | rickshaw | cycle rickshaw | `cat.transport.rickshaw` |
| সিএনজি | CNG | three-wheeler auto-rickshaw (named for its fuel) | `cat.transport.cng` |
| বাসা ভাড়া / বাড়ি ভাড়া | basha bhara / bari bhara | house rent | `cat.housing.rent` |
| ভাড়া | bhara | rent, or fare | context-dependent |
| বেতন | beton | salary | `cat.income.salary`, `direction = income` |
| ওষুধ | oshudh | medicine | `cat.health.medical` |
| বিদ্যুৎ বিল | biddut bill | electricity bill | `cat.bills.utilities` |
| টিউশন | tuition | tuition fees | `cat.education.tuition` |
| দান / সদকা | dan / sadka | donation, charity | `cat.religious.donation` |
| পাঠালাম | pathalam | "I sent" — a strong signal for `direction = transfer` | — |
| পেলাম | pelam | "I received" — a strong signal for `direction = income` | — |

## 4. Time expressions that resolve to dates

Resolved in the device timezone at capture time and stored as UTC plus offset.

| Bangla | Roman | Offset | Note |
|---|---|---|---|
| আজ | aj | 0 | |
| গতকাল | gotokal | −1 | unambiguous past |
| কালকে / কাল | kalke / kal | −1 with past-tense verb, **+1 with future-tense verb** | **Ambiguous without tense.** Bare `kal` on a spend defaults to −1 with a confidence penalty. |
| আগামীকাল | agamikal | +1 | unambiguous future |
| পরশু | porshu | −2 with past tense, +2 with future tense | same ambiguity as `kal` |
| গত সপ্তাহে | gato shoptahe | −7 days | |
| গত মাসে | gato mashe | −1 month | |

## 5. Currency and unit tokens in speech

`taka`, `টাকা`, `Tk`, `TK`, `tk.`, `৳`, `BDT`, and `poisa` / `পয়সা`. All are stripped by the
normalizer before evaluation and are **optional** — "khabare tinsho" ("three hundred on food") has no
currency token at all and must still resolve to 300 BDT from the market config.

---

## 6. The Bangla number lexicon

### 6.1 Bengali numerals

Normalised to Western digits at ingest, **before** the MSISDN, TrxID and card-number redaction
patterns run — those patterns only match Western digits, so a screenshot with Bengali digits would
otherwise leak.

| Bengali | ০ | ১ | ২ | ৩ | ৪ | ৫ | ৬ | ৭ | ৮ | ৯ |
|---|---|---|---|---|---|---|---|---|---|---|
| Western | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
| Codepoint | U+09E6 | U+09E7 | U+09E8 | U+09E9 | U+09EA | U+09EB | U+09EC | U+09ED | U+09EE | U+09EF |

Arabic-Indic (U+0660–U+0669) and Devanagari (U+0966–U+096F) digits are normalised by the same pass.
Mixed-script numbers within one token (`১২00`) are accepted and normalised. Localisation back to
Bengali digits happens only at render.

### 6.2 Cardinals 0–20

| # | Bangla | Roman | # | Bangla | Roman |
|---|---|---|---|---|---|
| 0 | শূন্য | shunno | 11 | এগারো | egaro |
| 1 | এক | ek | 12 | বারো | baro |
| 2 | দুই | dui | 13 | তেরো | tero |
| 3 | তিন | tin | 14 | চৌদ্দ | chouddo |
| 4 | চার | char | 15 | পনেরো | ponero |
| 5 | পাঁচ | panch | 16 | ষোলো | sholo |
| 6 | ছয় | chhoy | 17 | সতেরো | shotero |
| 7 | সাত | shat | 18 | আঠারো | atharo |
| 8 | আট | aat | 19 | উনিশ | unish |
| 9 | নয় | noy | 20 | বিশ (কুড়ি) | bish (kuŗi) |
| 10 | দশ | dosh | | | |

### 6.3 Tens

| # | Bangla | Roman | # | Bangla | Roman |
|---|---|---|---|---|---|
| 20 | বিশ | bish | 60 | ষাট | **shaţ** |
| 30 | ত্রিশ | trish | 70 | সত্তর | shottor |
| 40 | চল্লিশ | chollish | 80 | আশি | ashi |
| 50 | পঞ্চাশ | ponchash | 90 | নব্বই | nobboi |

### 6.4 21–99 are irregular and must be enumerated, not derived

Bangla does not compose 21–99 from a tens word plus a units word the way English does. Each of the 79
values has its own form, several are unpredictable, and a generative rule will be wrong often enough
to cost money. **All 100 forms 0–99 are enumerated in `config/locales/bn-BD.numwords.json`, which is
the authoritative artifact; this section documents the shape, not the whole list.**

Two patterns worth knowing while reading the file:

- **The `un-` (ঊন / উন) pattern for *n*9:** ঊনত্রিশ *unotrish* 29, ঊনচল্লিশ *unochollish* 39,
  ঊনপঞ্চাশ *unoponchash* 49, ঊনষাট *unoshaţ* 59, ঊনসত্তর *unoshottor* 69, উনআশি *unoashi* 79,
  ঊননব্বই *unonobboi* 89. It is a "one less than the next ten" construction.
- **Exceptions to that pattern:** 19 is উনিশ *unish* (not *unobish*) and 99 is নিরানব্বই
  *nirannobboi*, which follows nothing.

Representative forms: ২১ একুশ *ekush*, ২৫ পঁচিশ *pochish*, ৩৫ পঁয়ত্রিশ *poytrish*, ৪৫ পঁয়তাল্লিশ
*poytallish*, ৭৫ পঁচাত্তর *pochattor*, ৯৫ পঁচানব্বই *pochanobboi*.

Orthographic variants (এগারো/এগার, পনেরো/পনের, ঊনিশ/উনিশ) are all folded to one lexeme by the
tokeniser.

### 6.5 Scale words

| Bangla | Roman | Value | Notes |
|---|---|---|---|
| শ / শো / শত | sho / shoto | **100** | Also appears bound to its cardinal as one token: একশ *eksho*, দুইশ *dusho*, তিনশ *tinsho*, পাঁচশ *panchsho*. A bare `sho` with no cardinal means 100. |
| হাজার | hazar | **1,000** | |
| লাখ / লক্ষ | lakh / lokkho | **1,00,000** = 100,000 | South Asian grouping. `lac` and the Indian-English `lakh` are the same word. |
| কোটি | koti | **1,00,00,000** = 10,000,000 | Indian English `crore` is the same value and appears in ASR output. |
| দশ | dosh | 10, and acts as a multiplier of a scale | দশ হাজার *dosh hazar* = 10,000 |

There is no Bangla word for "million" or "billion" in ordinary speech; large amounts are expressed in
lakh and koti. A transcript containing "million" is almost certainly an ASR artifact or genuine
code-switching and is handled by the code-switch path, not by this table.

### 6.6 Fractional multipliers

These are the highest-frequency and highest-severity constructions in colloquial Bangla money talk.

| Bangla | Roman | Operation | Standalone value | Usage constraint |
|---|---|---|---|---|
| দেড় | **deŗ** | ×1.5 | 1.5 | Encodes its own cardinal. Never takes one: *deŗ hazar*, never *deŗ ek hazar*. |
| আড়াই | **aŗai** | ×2.5 | 2.5 | Same — encodes its own cardinal. |
| সাড়ে | **shaŗe** | *n* + 0.5 | — | **Requires an explicit cardinal *n* ≥ 3.** `shaŗe ek` and `shaŗe dui` do not exist in correct Bangla; those meanings are `deŗ` and `aŗai`. |
| পৌনে | **poune** | *n* − 0.25 | — | Requires a cardinal. "A quarter less than *n*". |
| সোয়া | **shoya** | *n* + 0.25 | — | Requires a cardinal. "A quarter more than *n*". |
| আধা / আধ | **adha / adh** | ×0.5 | 0.5 | Usually with physical units (আধা কেজি), occasionally with money. |
| সিকি | **shiki** | ×0.25 | 0.25 | Rare with money. |

### 6.7 Worked examples — every multiplier against every scale

**দেড় *deŗ* (1.5)**

| Expression (Bangla) | Roman | Value |
|---|---|---|
| দেড়শ / দেড় শ | deŗsho / deŗ sho | **150** |
| দেড় হাজার | deŗ hazar | **1,500** |
| দেড় লাখ | deŗ lakh | **150,000** |
| দেড় কোটি | deŗ koti | **15,000,000** |
| দেড় টাকা | deŗ taka | **1.50** |

**আড়াই *aŗai* (2.5)**

| Expression | Roman | Value |
|---|---|---|
| আড়াইশ / আড়াই শ | aŗaisho / aŗai sho | **250** |
| আড়াই হাজার | aŗai hazar | **2,500** |
| আড়াই লাখ | aŗai lakh | **250,000** |
| আড়াই কোটি | aŗai koti | **25,000,000** |

**সাড়ে *shaŗe* (+0.5, cardinal required, *n* ≥ 3)**

| Expression | Roman | Value |
|---|---|---|
| সাড়ে তিনশ | shaŗe tin sho | (3 + 0.5) × 100 = **350** |
| সাড়ে চার হাজার | shaŗe char hazar | (4 + 0.5) × 1,000 = **4,500** |
| সাড়ে এগারো হাজার | shaŗe egaro hazar | (11 + 0.5) × 1,000 = **11,500** |
| সাড়ে তিন লাখ | shaŗe tin lakh | (3 + 0.5) × 100,000 = **350,000** |
| সাড়ে সাত কোটি | shaŗe shat koti | (7 + 0.5) × 10,000,000 = **75,000,000** |
| সাড়ে সাত | shaŗe shat | **7.50** (no scale word — a bare 7.5) |

**পৌনে *poune* (−0.25, cardinal required)**

| Expression | Roman | Value |
|---|---|---|
| পৌনে একশ | poune eksho | (1 − 0.25) × 100 = **75** |
| পৌনে দুইশ | poune dui sho | (2 − 0.25) × 100 = **175** |
| পৌনে তিনশ | poune tin sho | (3 − 0.25) × 100 = **275** |
| পৌনে চার হাজার | poune char hazar | (4 − 0.25) × 1,000 = **3,750** |
| পৌনে দুই লাখ | poune dui lakh | (2 − 0.25) × 100,000 = **175,000** |

**সোয়া *shoya* (+0.25, cardinal required)**

| Expression | Roman | Value |
|---|---|---|
| সোয়া একশ | shoya eksho | (1 + 0.25) × 100 = **125** |
| সোয়া দুইশ | shoya dui sho | (2 + 0.25) × 100 = **225** |
| সোয়া হাজার | shoya hazar | (1 + 0.25) × 1,000 = **1,250** |
| সোয়া তিন হাজার | shoya tin hazar | (3 + 0.25) × 1,000 = **3,250** |
| সোয়া দুই লাখ | shoya dui lakh | (2 + 0.25) × 100,000 = **225,000** |

**আধা *adha* (×0.5) and সিকি *shiki* (×0.25)**

| Expression | Roman | Value |
|---|---|---|
| আধা কেজি | adha keji | 0.5 kg — a quantity, **not** an amount; must not be read as money |
| আধা লাখ | adha lakh | **50,000** |
| সিকি লাখ | shiki lakh | **25,000** |

### 6.8 Combination grammar

```
amount   := term+                       # terms in strictly descending scale order
term     := multiplier? cardinal? scale  |  cardinal
scale    := sho(100) | hazar(1000) | lakh(100000) | koti(10000000)
multiplier ∈ { deŗ:×1.5, aŗai:×2.5, adha:×0.5, shiki:×0.25,      # cardinal forbidden
               shaŗe:n+0.5, poune:n−0.25, shoya:n+0.25 }          # cardinal required
value(term) = coefficient × value(scale)
value(amount) = Σ value(term_i)
```

Two rules the assembler must enforce:

1. **Multiplicative within a term, additive across terms.** `ek lakh bish hazar tin sho` =
   (1 × 100,000) + (20 × 1,000) + (3 × 100) = **120,300**.
2. **Terms must descend in scale.** A chain that ascends (`hazar … lakh`) is malformed and routes to
   review rather than being silently reordered.

| Expression | Roman | Value |
|---|---|---|
| এক লাখ বিশ হাজার তিনশ | ek lakh bish hazar tin sho | **120,300** |
| দুই লাখ পঞ্চাশ হাজার | dui lakh ponchash hazar | **250,000** |
| তিন হাজার পাঁচশ | tin hazar panch sho | **3,500** |
| সাড়ে তিন হাজার | shaŗe tin hazar | **3,500** — same value, different phrasing |
| দশ হাজার | dosh hazar | **10,000** |
| ত্রিশ হাজার | trish hazar | **30,000** |
| হাজার টাকা | hazar taka | **1,000** — the leading `ek` is routinely dropped |

**Worked sentences**, drawn from the v1 regression fixtures:

| Utterance as transcribed | Amount | Notes |
|---|---|---|
| `sharey tin sho taka chai nasta` | 350 | `shaŗe` + 3 + `sho` |
| `dui hajar taka bari bhara` | 2,000 | plain cardinal + scale |
| `beton pelam trish hajar` | 30,000 | `pelam` ⇒ `direction = income` |
| `উবার ৩২০ টাকা` | 320 | Bengali digits, Bangla script, merchant in Latin |
| `Uber e dui sho taka` | 200 | code-switched, Latin merchant |
| `petrol thousand taka card e` | 1,000 | English scale word inside a Bangla frame |
| `chal ar dim, dedh hajar` | 1,500 | `deŗ` + `hazar`, no currency token |
| `khabare tinsho` | 300 | no currency token at all |
| `no wait, 450 not 400` | 450 | mid-sentence correction; 400 is appended to the note |

### 6.9 Banglish spelling variants the tokeniser must fold

Speech-to-text output is not spelled consistently. Every variant below folds to the single lexeme in
the left column. This list is the seed for the folding table and grows from real transcripts.

| Lexeme | Variants seen in ASR output |
|---|---|
| `sho` (100) | sho, show, shoo, sha, shô, shoto, shata, sata, `hundred` |
| `hazar` (1,000) | hazar, hajar, hazaar, hajaar, hazzar, hazar, `thousand` |
| `lakh` (100,000) | lakh, lak, lac, lakkh, lokkho, lokho, `lakh` |
| `koti` (10,000,000) | koti, kuti, kothi, `crore` |
| `deŗ` (1.5) | deŗ, dedh, der, derh, deir, dere, **dead** |
| `aŗai` (2.5) | aŗai, arai, adhai, arhai, arrai, aRai |
| `shaŗe` (+0.5) | shaŗe, sharey, share, saare, sare, sadhe, shaday |
| `poune` (−0.25) | poune, pone, pouney, puney, pona |
| `shoya` (+0.25) | shoya, soya, showa, sawa |
| `taka` | taka, tk, tk., tka, taca, ৳, BDT |

**`deŗ` → "dead" and `shaŗe` → "share" are English homographs.** The tokeniser must resolve them by
context — the token is a multiplier only when the next token is a scale word or a cardinal followed
by a scale word. Outside that context it is ordinary English and must be left alone.

### 6.10 Ambiguity classes, and why each one matters

| Class | Example | Wrong reading | Error magnitude |
|---|---|---|---|
| **Scale confusion** | `sho` / `hazar` / `lakh` mis-recognised | 300 read as 3,000 | **10× or 100×.** The single highest-severity class. |
| **`shat` (7) vs `shaţ` (60)** | `shat hazar` | 7,000 vs 60,000 | **~8.6×.** The distinction is retroflex vs dental and vanishes in Banglish spelling. |
| **`shaŗe` with 1 or 2** | `shaŗe ek sho` | — | Not valid Bangla. Treat as an ASR artifact, normalise to `deŗ sho` = 150, and apply a confidence penalty rather than guessing silently. |
| **Digit dictation** | `তিন পাঁচ শূন্য` ("three five zero") | 3, then 5, then 0 | Intended 350. A run of ≥3 bare single digits with no scale word is a digit-sequence candidate and routes to review. |
| **Omitted currency token** | `khabare tinsho` | no amount found | Currency comes from market config; the token is optional. |
| **Omitted leading `ek`** | `hazar taka` | ambiguous | Resolves to 1,000. |
| **Bare scale word** | `sho taka` | ambiguous | Resolves to 100. |
| **Code-switching** | `grocery koreci 1200`, `Uber e 250 gelo` | fragmentary parse | Digits and words interleave freely; the assembler must accept Western digits as cardinals mid-Bangla. |
| **English scale inside Bangla** | `petrol thousand taka` | no match | English scale words are in the lexicon. |
| **Multiple amounts in one utterance** | `office e lunch 220, tea 30, ar rickshaw 40` | one transaction of 290 | Three sibling transactions sharing one `capture_id`. |
| **Amounts over 7 digits** | — | overflow or truncation | Documented v1 failure mode; routes to review. |
| **Bengali/Western digit mixing** | `১২00` | partial parse | Normalised in the numeral pass. |

### 6.11 What the normalizer must produce

For every expression above, one of exactly two outcomes:

1. **A deterministic `amount_minor` with a determinism grade** — `exact` (whole expression matched
   the lexicon), or `partial` (some tokens were fallbacks). The grade feeds computed confidence.
2. **No numeral, explicitly.** No guess. **No second path means no auto-commit**, which routes the
   capture to review. That is the correct outcome, not a failure.

Coverage target: **≥95% of golden-set voice captures** produce a normalizer result. Fixture floor:
**≥120 cases, 100% passing in PR CI**, covering every row of §6.7, §6.8, §6.9 and §6.10.

The seven rule families that consume this lexicon — numeral-script normalisation, variant folding,
cardinal resolution, scale resolution, multiplier resolution, chain assembly and code-switch merge,
and currency stripping with digit-sequence detection — are bound to `N1`–`N7` in
[ai-pipeline.md](../04-architecture/ai-pipeline.md), which is their single owner.

## 7. Abbreviations

| Abbreviation | Expansion |
|---|---|
| ADR | Architecture Decision Record |
| ASR / STT | Automatic speech recognition / speech-to-text |
| BAL | Background activity launch (Android) |
| DSAR | Data subject access request |
| FGS | Foreground service (Android) |
| GWT | Given / When / Then |
| ICU | International Components for Unicode |
| LMK | Low memory killer (Android) |
| MFS | Mobile financial services |
| MSISDN | Mobile Station International Subscriber Directory Number — a phone number |
| OTel | OpenTelemetry |
| PSS / RSS | Proportional / resident set size (memory) |
| TTL | Time to live |
| VLM | Vision-language model |
| ZDR | Zero data retention |
