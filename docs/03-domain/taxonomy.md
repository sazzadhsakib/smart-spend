---
status: draft
owner: founder
version: 0.2.0
updated: 2026-08-10
phase: 3-architecture
---

# Taxonomy: categories, payment methods, merchants

> **Everything in this document is config, not code.** Categories, the Bangladesh pack, payment
> methods, the merchant gazetteer, the matching thresholds and every locale string live in
> `config/markets/*.yaml`, `config/locales/*.json` and `config/gazetteer/*.yaml`. They are loaded
> into the `category` and `merchant` tables by an idempotent, version-pinned seeding job.
> **A new market is a config file plus a gazetteer file — not a migration, not a code change, not a
> release.** The one and only exception is listed in §7.

The tables these files load into are specified in [data-dictionary.md](./data-dictionary.md)
(`DM-018 category`, `DM-019 merchant`, `DM-020 merchant_alias`, `DM-021 merchant_category_rule`).

---

## 1. Config layout

```
config/
  markets/
    BD.yaml            # active in v1
    PK.yaml  ID.yaml  NG.yaml  IN.yaml  EG.yaml    # stubs, so the loader is exercised by tests
  categories/
    core.yaml          # the 16 core categories + reserved rows — market-independent
  gazetteer/
    BD.yaml            # merchant seed, GAZ-BD-v1
  locales/
    bn-BD.json  en-BD.json  en.json                # ICU MessageFormat; no string concatenation
```

**Loading rules.**

1. Every file is **bundled in the binary at build time** as the last-known-good default. The app is
   fully functional with no network on first launch.
2. OTA refresh comes from `app_config` at most once per 24 h, version-pinned by
   `app_config['market.config_version']`, with the previously-loaded version cached.
3. **Config fetch never blocks capture.** A capture reaches durable local storage with a stale
   taxonomy, a missing gazetteer and no config at all.
4. Server-side, the seeding job upserts `category` and `merchant` system rows (`user_id IS NULL`)
   using deterministic UUIDv5 ids derived from the slug and market code, so re-running it is a
   no-op and staging and production agree on ids.
5. `extraction_result.market_config_version` stamps which config version produced a parse. A parse
   cannot be replayed without it.

**Display names are never keys.** `slug` is the machine identity; `name_i18n` is what a human sees.
No code, fixture, threshold, prompt or test ever references a display string.

---

## 2. Category taxonomy

### 2.1 Shape

Slugs are dotted, lower-case, stable forever: `food.groceries`, `transport.rideshare`. Maximum depth
is 2 (`CHECK (depth <= 2)`), giving room for a third level without a migration; v1 uses depth 0 and
1 only. **The YAML key is the bare slug itself — no namespace prefix.** Every reference to a
category anywhere in the tree (YAML, prompts, fixtures, gazetteer, parser enum) uses the bare
dotted slug. A `cat.`-prefixed form is never a category identity; colour tokens live in their own
`color.*` namespace (§2.2) so the two vocabularies cannot collide.

```yaml
# config/categories/core.yaml
version: core-2026.08.1
categories:
  - key: food
    parent: null
    selectable: false            # group node — never offered as a choice
    color_token: color.food
    icon_token: icon.basket
    name:  { en: "Food",  bn: "খাবার" }
  - key: food.groceries
    parent: food
    selectable: true
    color_token: color.food
    icon_token: icon.basket
    name:  { en: "Groceries", bn: "বাজার" }
    hints: { bn: ["বাজার","মুদি","চাল","ডাল","তেল"], en: ["grocery","bazar","supermarket"] }
```

`hints` are lexical seeds handed to the parser as part of the enum description and used by the
deterministic pre-pass. They are **not** rules; a hint never overrides a model output on its own.

### 2.2 The 16 core categories

Market-independent. Every market gets these; a market pack only ever **adds**.

| # | Slug | Parent | en | bn | Colour token | Icon token |
|---|---|---|---|---|---|---|
| 1 | `food.groceries` | `food` | Groceries | বাজার | `color.food` | `icon.basket` |
| 2 | `food.dining` | `food` | Eating out | বাইরে খাওয়া | `color.food` | `icon.utensils` |
| 3 | `food.tea_snacks` | `food` | Tea & snacks | চা-নাস্তা | `color.food` | `icon.cup` |
| 4 | `transport.rideshare` | `transport` | Ride-hailing | রাইড শেয়ার | `color.transport` | `icon.car` |
| 5 | `transport.public` | `transport` | Public transport | গণপরিবহন | `color.transport` | `icon.bus` |
| 6 | `transport.fuel` | `transport` | Fuel | জ্বালানি | `color.transport` | `icon.fuel` |
| 7 | `bills.utilities` | `bills` | Utilities | ইউটিলিটি বিল | `color.home` | `icon.bolt` |
| 8 | `bills.mobile_internet` | `bills` | Mobile & internet | মোবাইল ও ইন্টারনেট | `color.home` | `icon.signal` |
| 9 | `housing.rent` | `housing` | Rent | বাড়ি ভাড়া | `color.home` | `icon.home` |
| 10 | `health.medical` | `health` | Health | চিকিৎসা | `color.other` | `icon.cross` |
| 11 | `shopping.clothing` | `shopping` | Clothing | পোশাক | `color.other` | `icon.shirt` |
| 12 | `shopping.general` | `shopping` | Shopping | সাধারণ কেনাকাটা | `color.other` | `icon.bag` |
| 13 | `education.tuition` | `education` | Education | শিক্ষা | `color.other` | `icon.book` |
| 14 | `family.transfer` | `family` | Family & gifts | পরিবারকে পাঠানো | `color.other` | `icon.heart` |
| 15 | `entertainment` | — | Entertainment | বিনোদন | `color.other` | `icon.play` |
| 16 | `other` | — | Other | অন্যান্য | `color.other` | `icon.dots` |

**Group nodes** (depth 0, `selectable: false`, never offered as a choice, but valid budget scopes):
`food` খাবার · `transport` যাতায়াত · `bills` বিল · `housing` বাসস্থান · `health` স্বাস্থ্য ·
`shopping` কেনাকাটা · `education` শিক্ষা · `family` পরিবার.

`entertainment` and `other` are depth-0 leaves with no group above them, deliberately: a one-child
group is noise in a picker.

**Colour tokens.** The design system ships exactly four category colours
(`color.food` #b7a2ff, `color.transport` #75c8c1, `color.home` #e7a7c7, `color.other` #e0b36c).
Categories map onto those four; a category never carries a hex value, only a token name. Colour
tokens are namespaced `color.*` — an earlier draft used `cat.*`, which collided with the
`cat.`-prefixed category-slug spelling that appeared in other documents; category slugs are bare
dotted and win, so the colour tokens were renamed.

### 2.3 Reserved rows

System rows the user cannot delete. `flow_hint` tells the ledger which flow they belong to; a
category whose `flow_hint` is not NULL is not offered in the spend picker.

| Slug | Parent | en | bn | `flow_hint` | Selectable | Notes |
|---|---|---|---|---|---|---|
| `income.salary` | `income` | Salary | বেতন | `income` | yes, in the income picker | "beton pelam trish hajar" → 30000, income. |
| `income.business` | `income` | Business income | ব্যবসার আয় | `income` | yes | |
| `income.other` | `income` | Other income | অন্যান্য আয় | `income` | yes | |
| `transfer.internal` | `transfer` | Transfer | নিজের অ্যাকাউন্টে | `transfer` | **no** | Applied automatically to both legs of a transfer. |
| `uncategorized` | — | Uncategorized | শ্রেণিবদ্ধ নয় | — | no | **The only fallback.** An unmatched category resolves here, never to an invented value. A row landing here is `provisional` at best. |

Income and transfer rows never contribute to any spend total or budget (`DM-INV-093`).

### 2.4 The Bangladesh pack

Layered on top of the core by `config/markets/BD.yaml`. Additive only — the pack never renames,
re-parents or removes a core row.

| Slug | Parent | en | bn | Why it exists |
|---|---|---|---|---|
| `transport.rickshaw` | `transport` | Rickshaw | রিকশা | The single most frequent BD transport spend and absent from every imported taxonomy. Cash, no receipt, no merchant. |
| `transport.cng` | `transport` | CNG / auto | সিএনজি | Distinct price band and distinct language ("CNG te 150"). |
| `food.kacha_bazar` | `food` | Kacha bazar | কাঁচাবাজার | Wet-market produce is not "groceries" in either price behaviour or frequency, and users separate them naturally. |
| `bills.mfs_fee` | `bills` | MFS charge | এমএফএস চার্জ | **Load-bearing, not cosmetic.** Every MFS fee child row is categorised here (`DM-INV-019`), which is what lets a fee count as a spend without the budget aggregate needing a special case. |
| `religious.donation` | `religious` | Donation & zakat | দান ও যাকাত | Zakat and sadaqah are a distinct, seasonal, large-value spend class. |

Adds one group node: `religious` ধর্মীয়.

BD pack total: **21 selectable spend categories** (16 core + 5 BD), plus 3 income rows and 2 reserved.

### 2.5 Other market packs — the mechanism, not a plan

Listed to prove the layering works, not as a roadmap commitment. Market 2 is gated on measured
retention and margin, not on this file.

| Market | Pack additions |
|---|---|
| ID | `transport.ojek`, `food.warung` |
| NG | `transport.danfo`, `transport.keke` |
| PK | `transport.rickshaw` (shared with BD), `bills.mfs_fee` (shared) |

### 2.6 How the parser sees the taxonomy

The parser never receives free text for category. It receives an **enum generated from the
`category` table** at prompt-build time, filtered to `is_selectable AND flow_hint IS NULL` for a
spend parse. Unknown → `uncategorized`. Category drift after a model change is caught by the
`category_top1` metric in the nightly gate (target ≥0.85, fail if < baseline − 3.0 pp) and by a
month-over-month category-share alert at ±15 pp.

---

## 3. Category assignment precedence

When a capture produces a category, these sources are consulted in order. The first hit wins and
stamps `prov_category.source` accordingly.

| # | Source | `prov_category.source` | Notes |
|---|---|---|---|
| 1 | A user edit on this row | `user` | Beats everything, regardless of clock. `confidence` is NULL. |
| 2 | `merchant_category_rule` with `match_kind='merchant_id'` | `rule` | Correction memory. Learned only from user-confirmed transactions. |
| 3 | `merchant_category_rule` with `match_kind='normalized_key'` | `rule` | This is where a settings "alias" such as `chai → food.tea_snacks` lives. |
| 4 | `merchant.default_category_id` from the gazetteer | `system` | The seeded default for a matched chain. |
| 5 | Model output, if it clears the category bar | `model` | Carries `model_id` + `prompt_version`. |
| 6 | `uncategorized` | `system` | Never an invented value. |

Ties inside a level break on `(confidence DESC, hit_count DESC, created_at ASC)`. A rule hit never
bypasses the amount, currency or direction confidence bars (`DM-INV-077`) — correction memory can
change a label, never a number.

---

## 4. Payment methods

### 4.1 The enumeration

`transaction.payment_method` holds a slug from the active market's config. In BD:

| Slug | en | bn | Wallet | Default `account.kind` | Notes |
|---|---|---|---|---|---|
| `cash` | Cash | নগদ টাকা | no | `cash` | The default when nothing is said. The majority of BD transactions. |
| `bkash` | bKash | বিকাশ | **yes** | `mfs_wallet` | ~70M users. Confirmation SMS from 16247. |
| `nagad` | Nagad | নগদ | **yes** | `mfs_wallet` | Confirmation SMS from 16167. Note the collision: `nagad` the wallet vs `নগদ` meaning "cash" — the normalizer must disambiguate on context, and this is a named fixture case. |
| `rocket` | Rocket | রকেট | **yes** | `mfs_wallet` | DBBL. |
| `upay` | Upay | উপায় | **yes** | `mfs_wallet` | Template extraction is v1.1; the payment method is available in v1. |
| `card` | Card | কার্ড | no | `card` | Only 2.5M credit cards nationally — a minority path, not a primary one. |
| `bank_transfer` | Bank transfer | ব্যাংক ট্রান্সফার | no | `bank` | Includes NPSB/BEFTN and in-branch. |
| `other` | Other | অন্যান্য | no | `other` | |

`transaction.wallet_slug` is non-NULL exactly when `payment_method` is one of the four wallets, and
is the first component of the re-share dedupe triple `(user_id, wallet_slug, counterparty_ref)`.

**Brand marks are never used.** The names above are plain-text labels. No MFS logo, colour or mark
appears anywhere in the product: trademark exposure plus a reliable store rejection.

### 4.2 Wallet transaction types and their economic semantics

`transaction.wallet_txn_type` is extracted from the wallet screenshot template and decides the flow.
This table is the whole reason `bills.mfs_fee` exists.

| `wallet_txn_type` | `flow` | Ledger effect of the principal | Fee | Review |
|---|---|---|---|---|
| `payment`, `merchant_payment` | `spend` | Full amount is a spend | Fee child row, `bills.mfs_fee` | Auto per the confidence policy |
| `mobile_recharge` | `spend` | Full amount is a spend, category `bills.mobile_internet` | Fee child row | Auto |
| `send_money` | `transfer` | **None** — moving money is not spending it | Fee child row | Flagged, with a one-tap "This was an expense" that sets `flow='spend'` and `category='family.transfer'` |
| `cash_out` | `transfer` | None | Fee child row | Auto |
| `add_money` | `transfer` | None | Fee child row | Auto |

The fee is always its own `flow='spend'` row with `fee_parent_txn_id` set, never a modifier on the
parent. `transaction.fee_minor` on the parent retains what the wallet reported, as evidence only; no
aggregate reads it (`DM-INV-018`).

### 4.3 Why this is a shape check, not a database enum

`payment_method`, `wallet_slug`, `wallet_txn_type` and `account.kind` are `text` columns with a
**shape** constraint (`^[a-z][a-z0-9_]{0,23}$`) and no value list in the database. The value set is
validated at write time against the active market YAML. A database `ENUM` — or an `IN (...)` CHECK,
which is equally rigid — would make "add JazzCash for Pakistan" a schema migration, which
contradicts the first line of this document.

Product-level value sets that are **not** market-varying (`capture.entry_point`,
`capture.blocked_reason`, `retention_class`, `platform`, `consent_record.purpose`, and the three
state enums) stay as real enums or `IN (...)` CHECKs. The distinction is: does a new market change
it?

---

## 5. Merchant gazetteer

### 5.1 What it is and why it is defensible

Pipeline parity — audio → ASR → JSON-schema LLM → row — is commoditised; a competent solo developer
rebuilds it in two to three weeks. The gazetteer is not. It is the third of four ranked defensible
assets, behind the Bangla amount normalizer and the MFS confirmation grammar, and it takes local
field work rather than engineering time. A local competitor reaches pipeline parity in 3–6 months
and gazetteer parity in 12+.

### 5.2 Seed composition — GAZ-BD-v1, 300 chain entries

`config/gazetteer/BD.yaml`. Version 1 is chains and outlets only. The long tail is deliberately
deferred: 300 chains cover the receipt-bearing and screenshot-bearing spend that the AI path
actually sees, and the long tail is better harvested from unmatched captures than guessed in advance.

| Default category | Entries | What it covers |
|---|---|---|
| `food.groceries` | 35 | Supermarket and grocery chains, online grocery |
| `food.dining` | 60 | QSR, restaurant chains, food delivery |
| `food.tea_snacks` | 25 | Bakeries, sweet shops, coffee chains |
| `transport.rideshare` | 10 | Ride-hailing and bike-hailing |
| `transport.public` | 12 | Intercity coach operators, rail, domestic airlines, metro |
| `transport.fuel` | 6 | Fuel and LPG retailers |
| `bills.utilities` | 12 | Electricity distributors, water, gas distributors |
| `bills.mobile_internet` | 18 | Mobile operators and ISPs |
| `health.medical` | 35 | Pharmacy chains, hospitals, diagnostic centres |
| `shopping.clothing` | 45 | Fashion, apparel, footwear |
| `shopping.general` | 35 | Electronics, e-commerce, furniture, home |
| `education.tuition` | 7 | Coaching chains and ed-tech |
| **Total** | **300** | |

**GAZ-BD-v2** (post-beta, not v1): +700 long-tail entries from OSM/Places exports and +200 MFS
counterparty names harvested from consented screenshots, reaching the 1,200-entry target. New-merchant
proposals from unmatched captures are reviewed in batch monthly.

### 5.3 Entry format

Ten fully-specified entries showing every field. The remaining seed rows follow the identical shape.

```yaml
# config/gazetteer/BD.yaml
version: gaz-bd-2026.08.1
icu_transliteration: "Bengali-Latin/BGN"   # pinned; see §5.5
merchants:
  - canonical_name: "Shwapno"
    default_category: food.groceries
    aliases: ["স্বপ্ন", "Swapno", "Shopno", "Swapna", "SHWAPNO SUPER SHOP", "Shwapno Super Shop"]
    verified: false
  - canonical_name: "Meena Bazar"
    default_category: food.groceries
    aliases: ["মীনা বাজার", "Mina Bazar", "Meena Bazaar", "MEENA BAZAR"]
    verified: false
  - canonical_name: "Agora"
    default_category: food.groceries
    aliases: ["আগোরা", "AGORA SUPERSTORE"]
    verified: false
  - canonical_name: "Chaldal"
    default_category: food.groceries
    aliases: ["চালডাল", "chaldal.com", "CHALDAL LTD"]
    verified: false
  - canonical_name: "Sultan's Dine"
    default_category: food.dining
    aliases: ["সুলতান'স ডাইন", "Sultans Dine", "SULTANS DINE", "Sultan Dine"]
    verified: false
  - canonical_name: "Pathao"
    default_category: transport.rideshare
    aliases: ["পাঠাও", "PATHAO LTD", "Pathao Ride"]
    verified: false
    notes: "Multi-vertical: Pathao Food resolves to food.dining via a vertical alias."
  - canonical_name: "Grameenphone"
    default_category: bills.mobile_internet
    aliases: ["গ্রামীণফোন", "GP", "Grameen Phone", "GRAMEENPHONE LTD"]
    verified: false
  - canonical_name: "Lazz Pharma"
    default_category: health.medical
    aliases: ["লাজ ফার্মা", "Laz Pharma", "LAZZ PHARMA LTD"]
    verified: false
  - canonical_name: "Aarong"
    default_category: shopping.clothing
    aliases: ["আড়ং", "AARONG", "Arong"]
    verified: false
  - canonical_name: "Daraz"
    default_category: shopping.general
    aliases: ["দারাজ", "daraz.com.bd", "DARAZ BANGLADESH"]
    verified: false
```

`normalized_key` is **not** written by hand — it is computed by the §5.4 pipeline at seed time and
stored on the row. Hand-writing it would let the file and the pipeline disagree.

`verified: false` on every seed row is deliberate. **No entry is marked verified until a human has
confirmed the brand exists under that name and that the default category is right.** Seeding an
unverified default that silently miscategorises is worse than no default at all — the row lands in
`uncategorized` and the user's first correction teaches the right answer permanently.

### 5.4 The named seed roster

Verification status: every name below is a candidate requiring founder or field confirmation before
`verified` is set. Counts per category are the §5.2 targets; the names listed are the identified
portion, with the balance filled from the same field pass.

**`food.groceries` (35)** — Shwapno · Meena Bazar · Agora · Unimart · Daily Shopping · Prince Bazar ·
Almas Super Shop · Lavender Super Shop · Nandan Mega Shop · Khaas Food · Chaldal · Othoba Grocery ·
Bengal Meat · Kazi Farms · Golden Harvest · Pran Shop · Sabji Bazar · Amana Big Bazar

**`food.dining` (60)** — KFC · Pizza Hut · Burger King · Domino's Pizza · Sultan's Dine · Star Kabab ·
Kacchi Bhai · Nawabi Bhoj · Haji Biryani · Fakruddin Biryani · Hazi Nanna Biryani · Chillox ·
Takeout · Madchef · BFC · Herfy · Secret Recipe · Bella Italia · Khazana · Cheez · Sajna · Bay Leaf ·
Spitfire · Gloria Jean's Coffee · North End Coffee Roasters · Crimson Cup · Coffee World ·
Second Cup · Barista · Foodpanda · Pathao Food · HungryNaki · Shad Restaurant · Tehari Ghor ·
Kolkata Kacchi Ghar · Dhaba · The Cafe Rio · Pizzaburg · CP Five Star

**`food.tea_snacks` (25)** — Well Food · Cooper's · Mithai · Banoful · Premium Sweets · Muslim Sweets ·
Rosh · Shabaz Sweets · Tiffin Box · Bread & Beyond · Bakery Sundarban · Yummy Yummy · Alauddin Sweetmeat ·
Bikrampur Mishtanno Bhandar · Chittagong Sweets · Tasty Treat · Chill Ice Cream · Movenpick ·
Igloo · Polar Ice Cream

**`transport.rideshare` (10)** — Uber · Pathao · Shohoz · Obhai · inDrive · Chalo · Jatri ·
Nirapod · Ezzyr · Shuttle

**`transport.public` (12)** — Green Line Paribahan · Shohagh Paribahan · Hanif Enterprise ·
Ena Transport · Shyamoli Paribahan · Desh Travels · Bangladesh Railway · Dhaka Metro Rail (MRT-6) ·
Biman Bangladesh Airlines · US-Bangla Airlines · Novoair · Air Astra

**`transport.fuel` (6)** — Padma Oil · Meghna Petroleum · Jamuna Oil · Omera LPG ·
Bashundhara LP Gas · Navana Petroleum

**`bills.utilities` (12)** — DESCO · DPDC · NESCO · Palli Bidyut (BREB) · WZPDCL · Dhaka WASA ·
Chattogram WASA · Titas Gas · Karnaphuli Gas · Bakhrabad Gas · Jalalabad Gas · Paschimanchal Gas

**`bills.mobile_internet` (18)** — Grameenphone · Robi · Airtel · Banglalink · Teletalk · Link3 ·
Amber IT · Carnival Internet · Dot Internet · ADN Telecom · Triangle Services · BTCL ·
Agni Systems · Circle Network · Sam Online · ICC Communication · Akij Online · BDCOM

**`health.medical` (35)** — Lazz Pharma · Wellbeing Pharmacy · Tamanna Pharmacy · Pharma Plus ·
Shwapno Pharmacy · Al-Madina Pharmacy · Square Hospital · United Hospital · Evercare Hospital ·
Labaid · Popular Diagnostic Centre · Ibn Sina · Bangladesh Specialized Hospital ·
Anwer Khan Modern Hospital · Central Hospital · Islami Bank Hospital · Ad-din Hospital · BIRDEM ·
National Heart Foundation · Praava Health · DMFR Molecular Lab · Medinova · Green Life Hospital ·
Asgar Ali Hospital · Bangladesh Eye Hospital · Modern Diagnostic

**`shopping.clothing` (45)** — Aarong · Yellow · Sailor · Ecstasy · Richman · Infinity · Cats Eye ·
Artisan · Le Reve · Twelve · Rang Bangladesh · Anjan's · Deshal · Nagardola · Kay Kraft ·
Bishwo Rang · Zeils · Freeland · Plus Point · Easy Fashion · Lubnan · Men's World · Sara Lifestyle ·
Illiyeen · Kapor-e-Bangla · Apex · Bata · Lotto · Jennys Shoes · Walkar · Fortuna Shoes ·
Bay Emporium · Vibrant · Grameen Check · Rise

**`shopping.general` (35)** — Daraz · Rokomari · Pickaboo · Othoba · AjkerDeal · Star Tech ·
Ryans Computers · Techland BD · Global Brand · Computer Source · Smart Technologies ·
Transcom Digital · Rangs eMart · Butterfly · Singer Bangladesh · Walton Plaza · Vision Emporium ·
Minister · Esquire Electronics · Electra International · Best Electronics · Hatil · Otobi ·
Partex Furniture · Navana Furniture · Regal Furniture · Akhtar Furnishers · RFL Best Buy ·
Meena Click · Sheba.xyz · Handy Mama · Steadfast Courier · Paperfly · Sundarban Courier · RedX

**`education.tuition` (7)** — 10 Minute School · Shikho · Bohubrihi · Udvash · Unmesh · Retina ·
Mentors'

**Multi-vertical brands are a real problem, not an edge case.** Pathao is transport, food delivery
and courier; Shwapno is groceries and a pharmacy; Chaldal is groceries and delivery. The gazetteer
carries **one default category per merchant** and resolves verticals through vertical-specific
aliases (`Pathao Food` → `food.dining`). Everything else is fixed by the user's first correction,
which writes a `merchant_category_rule` and is permanent for that user.

### 5.5 Normalization pipeline

Deterministic, pure, no model. Applied identically to a gazetteer entry at seed time and to a
`merchant_raw` at match time — if the two ever diverge, every key in the table is wrong.

| Step | Operation | Example |
|---|---|---|
| M1 | Unicode **NFC** normalize | decomposed conjuncts → composed |
| M2 | Numeral normalization: Bengali ০–৯, Arabic-Indic ٠–٩, Devanagari → ASCII | `শপ ২` → `শপ 2` |
| M3 | **Unicode full case fold** (not `toLowerCase`, which is locale-dependent and breaks on Turkish `İ`) | `SHWAPNO` → `shwapno` |
| M4 | Strip legal suffixes and honorifics: `ltd`, `limited`, `pvt`, `pte`, `inc`, `& co`, `co.`, `লিমিটেড`, `লি.`, `md.`, `haji`, `hazi`, `alhaj` | `Chaldal Ltd` → `chaldal` |
| M5 | Strip punctuation and symbols; keep `[\p{L}\p{N} ]` only | `Sultan's Dine` → `sultans dine` |
| M6 | Collapse internal whitespace, trim | `  meena   bazar ` → `meena bazar` |
| M7 | **ICU Bengali→Latin transliteration**, version-pinned | `স্বপ্ন` → `sbapna` |
| M8 | Result is `normalized_key`. The raw NFC form from M1 is retained as a `merchant_alias` row | — |

**"Unaccented" is meaningless for Bengali conjuncts.** There is no accent-stripping step and adding
one would be a bug.

**The ICU version is pinned in the gazetteer file header and stamped on every seeded row.** A change
to the transliteration table re-keys the entire gazetteer, so it is a versioned rebuild — new
`gaz-bd-<version>`, full re-seed, re-run of the eval set — never a silent library bump. CI asserts
that the ICU version used at match time equals the one recorded at seed time.

### 5.6 Matching and thresholds

```
match(raw) :=
  M1..M8(raw) -> key
  S1  exact hit on merchant.normalized_key                      -> score 1.00
  S2  exact hit on merchant_alias.normalized_alias              -> score 0.98
  S3  block: pg_trgm similarity(normalized_key, key) >= 0.45, take top 25 candidates
  S4  rescore each candidate:
        score = 0.60 * (1 - normalized_levenshtein(key, cand))
              + 0.40 * token_set_ratio(key, cand)
  S5  decide on the best score
```

| Band | Decision | Effect |
|---|---|---|
| `score >= 0.82` | **Accept** | `merchant_id` set, `prov_merchant.source='model'` with the score as confidence. The merchant's `default_category_id` enters the category precedence at level 4. |
| `0.70 <= score < 0.82` | **Disambiguation chip** | Top 2 candidates offered as a one-tap chip in review. The row is at best `provisional`. |
| `score < 0.70` | **Store verbatim** | `merchant_raw` kept, `merchant_id` NULL, a `proposed` merchant row queued for the monthly batch review. Never a guess. |

All three numbers live in `app_config` (`merchant.match.accept`, `.chip`, `.block`) and are
changeable without a release.

**Jaro-Winkler is explicitly rejected.** It weights shared prefixes, and Bengali transliteration
variance is **medial**: Shwapno / Swapno / Shopno differ in the middle, which is exactly where
Jaro-Winkler stops paying attention. Trigram blocking plus the Levenshtein/token-set composite is
the correct shape for this alphabet.

**The 0.45 blocking threshold is a recall knob, not a measurement.** It is set to the lowest value
that holds recall ≥0.70 on the §5.7 eval set while keeping the candidate list at 25, and is re-tuned
whenever the gazetteer version changes.

### 5.7 Evaluation

Two different numbers, often confused:

| Metric | Set | Definition | Bar |
|---|---|---|---|
| Gazetteer resolution quality | 300 hand-labelled merchant mentions, held separate from the golden set | Precision = accepted matches that are correct; recall = correct mentions that were accepted | **precision ≥0.95, recall ≥0.70** |
| `merchant_match` (nightly accuracy gate) | The sealed golden-set holdout | Trigram similarity ≥0.80 on the transliterated key against the labelled truth | target **≥0.88**, fail if < baseline − 3.0 pp with a significant two-proportion z-test |

The first measures the gazetteer. The second measures the end-to-end pipeline and is a release gate.
A gazetteer change that improves the first and regresses the second does not ship.

### 5.8 Merchant strings are untrusted input

A stored merchant string re-enters the prompt through merchant memory, which makes it a
**second-order prompt injection** channel. Therefore `transaction.merchant_normalized_key` is
constrained to `≤64 characters` matching `[\p{L}\p{N} .\-]` (`DM-INV-108`), and every merchant string
placed in a prompt is wrapped in an untrusted-content envelope marked data-not-instructions. This is
part of the ≥40-case adversarial corpus, which must produce **zero auto-commits** to pass.

---

## 6. Bangla lexical assets that are config, not code

These belong to the parser but are seeded from the same market file, and the taxonomy loader is what
puts them in place.

| Asset | Location | Notes |
|---|---|---|
| Scale words | `markets/BD.yaml → numerals.scale` | হাজার ×10³, লাখ/লক্ষ ×10⁵, কোটি ×10⁷, শ/শো/শত ×10², `k` ×10³ |
| Fractional multipliers | `markets/BD.yaml → numerals.fractional` | দেড়=1.5, আড়াই=2.5, সাড়ে X=X+0.5, সোয়া X=X+0.25, পৌনে X=X−0.25 — applied to the **following** unit |
| Currency tokens | `markets/BD.yaml → currency.tokens` | ৳ · Tk · TK · BDT · টাকা · টা · ৳- |
| Relative-date terms | `markets/BD.yaml → dates.relative` | aj/আজ 0 · gotokal −1 · kal (no tense) −1 at confidence ≤0.70 · agamikal +1 · porshu ±2 · gato shoptahe −7 |
| Category hints | `categories/core.yaml → hints`, `markets/BD.yaml → hints` | Lexical seeds only; never an override |
| Review threshold | `markets/BD.yaml → review_threshold` | Per-market constant, isotonic-calibrated |
| Receipt-likelihood prior | `markets/BD.yaml → receipt_prior` | Printed receipts exist at 10–20% of BD transactions by count |

The normalizer implementation (`N1`–`N7`) and its ≥120-case fixture file are code and live with the
AI pipeline; only the **lexicons they consume** are config. That split is the point: adding a scale
word for a new market is a config change, changing how scale words compose is a code change with a
fixture suite behind it.

---

## 7. The one exception to "config, not a migration"

Adding a market requires **no** migration for: categories, merchants, aliases, payment-method values,
locale strings, currency tokens, numerals, thresholds, priors or prompts.

It **does** require a migration for exactly one thing: **adding a new currency row** if the market's
currency is not already in `currency` (DM-010), because the minor-unit exponent is reference data
seeded by migration. That is one `INSERT` in a forward-only migration file, and it is the complete
list.

Everything else that looks like it might need a migration was deliberately shaped not to:
`payment_method` is a shape check rather than an enum (§4.3), category ids are deterministic UUIDv5
of the slug so seeding is idempotent, and the parser's category enum is generated from the table at
prompt-build time rather than hardcoded in the prompt.

---

## References

- [domain-model.md](./domain-model.md) — entities, states, invariants
- [data-dictionary.md](./data-dictionary.md) — `DM-018 category`, `DM-019 merchant`, `DM-020 merchant_alias`, `DM-021 merchant_category_rule`
- [../04-architecture/ai-pipeline.md](../04-architecture/ai-pipeline.md) — the N1–N7 normalizer, confidence, injection defence
- [../02-requirements/glossary.md](../02-requirements/glossary.md) — domain terms and the Bangla number lexicon
- [../06-quality/eval-gates.md](../06-quality/eval-gates.md) — the nightly accuracy gate and its bands
