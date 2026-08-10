---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 2-requirements
---

# Ledger and dashboard

This is the table-stakes half of the product. Capture is the differentiator; the ledger is what makes
capture worth doing. It has to be correct, fast and boring. Every ambition in this area belongs to
v1.1 or later, and §8 says so explicitly.

`FR-` IDs are defined in [functional.md](./functional.md); this file is the behavioural detail behind
the `FR-TXN-*` and `FR-BUD-*` series. Numeric gates live in
[non-functional.md](./non-functional.md); row states originate in
[capture-spec.md](./capture-spec.md) and are consumed here.

| Requirement | Priority | Elaborated in |
|---|---|---|
| `FR-TXN-001` minor-unit money | P0 | §1 |
| `FR-TXN-002` local-date period boundaries | P0 | §1 |
| `FR-TXN-003` list, day grouping, day and period totals | P0 | §2 |
| `FR-TXN-004` category breakdown | P0 | §4 |
| `FR-TXN-005` edit and delete offline, audit-logged | P0 | §2.4 |
| `FR-TXN-006` flow semantics | P0 | §1 |
| `FR-TXN-007` provisional rows | P0 | §3 |
| `FR-TXN-008` search and filtering | **P1** | §2.3, §8 |
| `FR-BUD-001` one monthly budget | P0 | §5 |
| `FR-BUD-002` per-category limits | P0 | §5 |
| `FR-BUD-003` budget spend definition | P0 | §5 — **see the open conflict in §5.1** |
| `FR-BUD-004` alerts suppressed for unconfirmed rows | P0 | §5 |
| `FR-BUD-005` templated weekly summary | P0 | §6 |
| `FR-BUD-006` rollover | **P1** | §8 |

## 1. Money, dates and totals — the rules everything else depends on

**[FR] Money is `bigint` minor units + an ISO-4217 currency code + a per-currency exponent. Never a
float.** Every total, budget, chart segment and export field is computed in minor units and formatted
only at render.

**[FR] Every period boundary is driven by `occurred_local_date`**, derived from the timezone offset
stored at capture time. Not the device's current timezone, not a formatted string. A capture made at
23:55 in Dhaka belongs to that day forever, including when the user opens the app in Riyadh.

| Concept | Definition |
|---|---|
| Day | one `occurred_local_date` |
| Week | Saturday to Friday for BD. `week_starts_on = 5` (Saturday), from `config/markets/BD.yaml` |
| Month | calendar month of `occurred_local_date` in the market timezone |
| Spend total | sum of `amount_minor` where `direction = expense`, plus `fee_minor` on **every** row including transfers |
| Income | `direction = income`. Excluded from spend totals and from all budget maths |
| Transfer | `direction = transfer`. **Only the fee counts as spend.** The principal never does. Where both legs of a transfer are captured, they are paired by a group ID so the principal is counted zero times, not twice |
| Refund | a negative `expense` against the original category. Reduces the period spend total and the budget; never rendered as income |

**Fees always count as expense.** A ৳5 cash-out fee on a ৳5,000 transfer contributes ৳5 to spend and
৳0 of principal. This is the single most common way a naive MFS ledger overstates spending by an
order of magnitude.

**[FR] Number formatting is ICU-backed.** South Asian grouping (`1,00,000`) for `bn-BD`, Western
grouping for `en-NG`. Amounts are wrapped in bidi isolates. No hand-rolled grouping anywhere
(`NFR-I18N-007`).

## 2. Transaction list

The default surface. One scrolling list, grouped by day, newest first.

### 2.1 Structure

```
╭─ Saturday, 9 August ───────────── ৳2,140 ─╮   ← sticky day header: label + day total
│  [av] Shwapno            Groceries  ৳1,250 │
│  [av] CNG                Transport    ৳120 │
│  [av] Sultan's Dine      Dining      ৳770 │
╰────────────────────────────────────────────╯
╭─ Friday, 8 August ─────────────── ৳   85 ─╮
│  [av] Tea stall          Tea & snacks  ৳85 │
╰────────────────────────────────────────────╯
```

- **[FR]** Day headers are sticky, carry the localised day label (`Today`, `Yesterday`, then the
  date — all ICU messages, never concatenated) and the **day total** in spend terms per §1.
- **[FR]** Sort: `occurred_local_date` descending, then `occurred_at` descending, then `created_at`
  descending as a deterministic tiebreak. Two rows never swap positions between renders.
- Pending and processing rows appear **at the top of the list**, above today, as real rows —
  countable, tappable, deletable. No modal, no blocking spinner.
- Row anatomy: merchant avatar (one of the four token pairs), merchant name, category chip, payment
  method glyph, state indicator, amount right-aligned in tabular figures with the tight numeric
  tracking token.
- Windowing: 50 rows per page, paged on scroll. The scroll performance gate is `NFR-PERF-006`.

### 2.2 Running totals

Three totals, all computed locally from the ledger, all recomputed on every mutation:

| Total | Scope | Excludes |
|---|---|---|
| Day total | in the sticky day header | income; transfer principal; `needs_review`; `processing` |
| Period total | in the header of the current month view | same |
| Unconfirmed strip | a separate line: "3 to check · ৳2,400 unconfirmed" | shown only when non-zero |

**[FR] Untrusted amounts are never silently folded into a total.** A `needs_review` row's amount
failed its confidence bar, so including it corrupts the number the user came for. It is surfaced in
the unconfirmed strip instead, where the user can see the magnitude without the ledger claiming it.

### 2.3 Filtering and navigation

v1 P0 carries exactly three: a month switcher, a category filter (single-select from the breakdown),
and tap-through to the entry detail. **Search and the wider filter set are `FR-TXN-008`, which is
P1** — they ship when the P0 surface is done, not before. Anything else is scope creep.

### 2.4 Edit and delete

**[FR]** Any row can be edited or deleted by the user, fully offline. Every change writes an audit
diff and is marked user-sourced, so it beats any later model value in a merge. Deletion is a
tombstone, not a physical delete; it removes the row from every total immediately, purges its
evidence within 24 hours, and is recoverable from entry history for 30 days. Deleting a capture that
produced several sibling transactions deletes all of them.

## 3. Row states and how they read

**[FR]** Every state is distinguished by **icon plus text label**, with colour and line treatment as
reinforcement only. Category food and the primary accent are the same hex token, so colour is never
load-bearing anywhere in this product (`NFR-A11Y-005`).

| State | Indicator | Amount shown | In day/period total | In category chart | Triggers budget alert | Tap does |
|---|---|---|---|---|---|---|
| `processing` | ◷ chip "Processing" | placeholder dashes | no | no | no | opens the capture, offers manual entry |
| `needs_review` | ⚠ chip "Check this" | model value, dimmed, in italic | **no** | no | no | opens the review card |
| `provisional` | ● chip "Guessed category" | full weight, normal | **yes** | yes, **dashed segment** | **no** | opens the review card, category chip focused |
| `stalled` | ⚠ chip "Couldn't parse" | blank | no | no | no | opens a prefilled manual-entry draft |
| `confirmed` | none | full weight | yes | yes, solid segment | yes | opens entry detail |
| `manual` | none | full weight | yes | yes, solid | yes | opens entry detail |

Two consequences worth stating plainly, because they are the ones people get wrong:

- **A provisional row raises the spend total immediately but can never fire a "budget exceeded"
  notification.** The amount is trusted; the category is not; and a category the model guessed must
  not be the reason a user gets pushed at.
- **A `needs_review` row is in the list, visible, tappable and deletable — it is simply not in the
  arithmetic.** It is never hidden, because hiding it is how a capture gets forgotten.

## 4. Category breakdown

One view, one period, no drill-down beyond a filtered list.

- **[FR]** Top 6 categories by spend plus an aggregated "Other"; each segment shows the category
  name, the amount, the percentage of period spend and the entry count. Names are always rendered —
  a legend is not a substitute for a label.
- Provisional spend within a category renders as a **dashed portion of that segment**, with a line
  underneath: "৳340 from guessed categories". A dash pattern, not a lighter colour — the distinction
  has to survive a greyscale render (`NFR-A11Y-005`).
- Tapping a segment filters the transaction list to that category for the period.
- Empty categories are omitted rather than shown at zero.
- Colours come from the category tokens; the mapping is stable across periods so a category does not
  change colour month to month.
- Income and transfer principal are absent from this view entirely. Fees appear under
  `cat.bills.mfs_fee`.

## 5. Budget

**One monthly budget, with optional per-category limits.** That is the whole feature.

```yaml
budget:
  period_start: from config; default the calendar month boundary in the market timezone
  period_basis: occurred_local_date
  currency: home currency from market config
  total_limit_minor: bigint | null
  category_limits:
    - { category_id: cat.food.groceries, limit_minor: bigint }
  thresholds_percent: [70, 90, 100]
```

### 5.1 `spent_minor` — one definition, and one open conflict

**[FR] `spent_minor` definition** — this is the number every alert and progress bar reads, and it has
exactly one definition:

> Sum of `amount_minor` for non-deleted rows in the period where `direction = expense` and state ∈
> {`confirmed`, `manual`, `provisional`}, **plus** `fee_minor` for all non-deleted rows in the period
> in those states regardless of direction.

Excluded: income; transfer principal; `needs_review`; `processing`; `stalled`; deleted rows.

> **Open conflict, must be resolved before G2 passes.** `FR-BUD-003` currently defines budget spend
> over states *"needs_review or confirmed"*. That wording both **includes** an amount that failed its
> confidence bar and **excludes** provisional rows, which `FR-TXN-007` requires to be counted. The two
> requirements cannot both be satisfied. The definition above is the one this document asserts, on two
> grounds: an amount below its confidence bar is not a number we are willing to put in a budget, and
> a provisional row's amount already cleared its bar so excluding it understates real spending. If the
> conflict is resolved the other way, `FR-TXN-007`, §2.2 and §3 of this file all have to move with it.

Rules:

- **[FR]** Threshold notifications fire only on **confirmed** and **manual** rows. A provisional row
  moves the bar but never sends the push. When a provisional row is confirmed and that confirmation
  crosses a threshold, the notification fires then.
- Each threshold fires at most once per period per scope (total, or a given category).
- Per-category limits need not sum to the total limit. If they exceed it, the budget screen shows a
  one-line warning; it is not an error and nothing is blocked.
- A category with no limit shows spend without a bar.
- Deleting or correcting an entry recomputes the period immediately and **retracts** any alert whose
  condition no longer holds, with the line "Updated after your correction".
- No multiple budgets, no per-week or per-day budgets. Rollover is `FR-BUD-006`, **P1** — when it
  ships, unspent budget may carry forward and a deficit never does.
- Budget copy contains no advice verbs. It states numbers; it does not recommend.

## 6. Weekly summary — templated, zero LLM

**[FR] Every number and every sentence in the weekly summary is templated from computed aggregates.
No model call is made. No free-form text is generated.** This is both a cost decision (an LLM digest
was ~17% of modelled COGS for zero measured value) and a risk decision (anything containing a number
that a model wrote is a number we cannot defend).

| Property | Value |
|---|---|
| Period | the completed Saturday–Friday week (`week_starts_on = 5`) |
| Delivered | Saturday 09:00 in the user's stored timezone |
| Channel | in-app card, plus one notification if permission was granted on day 7 |
| Suppressed when | fewer than 3 confirmed entries in the week, or the user has been active fewer than 7 days |
| Content | total spend; change versus the previous week as an absolute amount and a percentage; top 3 categories with amounts; entry count by capture modality; count of entries still to check; budget position if a budget exists |
| Not content | advice, predictions, comparisons to other users, encouragement, streaks, emoji-as-judgement |

Slots are ICU messages with full plural coverage (`NFR-I18N-002`). A worked example of the template
shape, not final copy:

```
{total, number, ::currency/BDT} spent this week.
{delta_direction, select,
  up   {{delta, number, ::currency/BDT} more than last week}
  down {{delta, number, ::currency/BDT} less than last week}
  same {About the same as last week}}
Top: {c1_name} {c1_amount}, {c2_name} {c2_amount}, {c3_name} {c3_amount}.
{to_check, plural, =0 {} one {# entry to check.} other {# entries to check.}}
```

The advice-pattern classifier and banned-verb lexicon in
[copy-deck.md](../05-ux/copy-deck.md) run over every summary template in CI. A template containing
`should`, `invest`, `switch to`, `take a loan` or a provider name fails the build.

## 7. Empty, loading, error and offline states

Every surface below specifies all four. A surface missing one is an incomplete surface.

| Surface | Empty | Loading | Error | Offline |
|---|---|---|---|---|
| Transaction list | First-run: a single line explaining capture plus the capture control, no fake sample rows. Later periods: "No entries in August" with a month switcher. | Skeleton rows, no spinner; local read only, so this is <100 ms in practice | "Couldn't read your ledger" + retry; capture remains available and is stated to be available | **Fully functional.** Local-first store. One quiet line: "Some entries haven't synced yet" only when the outbox is non-empty. Never an error. |
| Category breakdown | "Nothing to chart yet" plus the count of entries needed | Skeleton ring | Falls back to a plain category list computed locally | Fully functional; computed locally |
| Budget | "Set a monthly budget" with a single amount field | Skeleton bar | "Couldn't load your budget" + retry; the ledger is unaffected | Fully functional; limits are local, synced opportunistically |
| Weekly summary | Suppressed entirely below 3 confirmed entries — an empty summary is worse than none | Skeleton card | Card omitted rather than showing an error | Fully functional; computed locally |
| Entry detail | n/a | Skeleton | "Couldn't open this entry" + retry | Fully functional; original media may show "Available when you're back online" (distinct from "Original expired" — see [review-correction-spec.md](./review-correction-spec.md) §6.2) |

**Offline is not an error state anywhere in this product.** The ledger is a local database. A network
failure changes what is *synced*, never what is *shown*.

## 8. Explicitly deferred

Not in v1. Listed so that "we forgot" is never confused with "we decided".

| Capability | Status | Why |
|---|---|---|
| **Insights engine** | deferred | Advice about money is a regulated-adjacent claim, and none of it is defensible before we have measured data. Anything with a number in it would have to be templated anyway. |
| **Goals** | deferred | Goals need a savings model the product does not have and a retention story the product has not earned. |
| **Recurring detection** | deferred | Requires several months of a user's confirmed history to be anything other than a wrong guess, and a wrong recurring guess pollutes budgets silently. |
| **Transaction splits** | deferred | Multiplies the review surface and the data model for a case that manual entry already covers. |
| **Multi-account / account balances** | deferred | We hold no balances and read no feeds; a balance we cannot verify is a lie in the UI. `balance_after` from a wallet screenshot is stored as evidence only and is never presented as an account balance. |
| **FX / multi-currency per transaction** | deferred | One currency per market in v1. The money model (minor units + code + exponent) is already FX-ready; the UI and the rate source are not. |
| **LLM-written digest** | v1.1 | See §6. |
| **Receipt line items, VAT and subtotal breakdown** | v1.1 | Total, merchant, date and currency are the fields that matter; line items multiply extraction cost for a fraction of the value. |
| **Budget rollover** | **P1** (`FR-BUD-006`) | One budget is the table stake. Rollover is specified but not in the P0 build. |
| **Multiple budgets, weekly and daily budgets** | deferred | A preference, not a need. |
| **Search and the wider filter set** | **P1** (`FR-TXN-008`) | The month switcher plus the category filter covers the v1 ledger size. |
| **Shared / household ledgers** | deferred | A second person in the data model changes RLS, consent and conflict resolution simultaneously. |
| **Widgets, QS tile, Siri and Assistant shortcuts** | P1 | Capture surfaces in v1 are the in-app capture screen, the share-sheet target for `image/*`, and manual entry. |

## 9. Design tokens used here

From [design-system.md](../05-ux/design-system.md), dark-first. Restated only where this surface
constrains their use.

- Surfaces: `background` #0c0e13, `card` #151820, `secondary` #1d212c.
- Text: `foreground` #f5f7fa for amounts and merchant names, `muted-foreground` #858c9e for
  secondary labels (4.78:1 on `secondary` — the least headroom in the palette, so it is never used
  for an amount).
- **`border` #252a35 is decorative only** — 1.12–1.34:1 against every surface. It may separate rows.
  It may never be the sole carrier of a state, a selection or a focus ring.
- Category colours: food #b7a2ff, transport #75c8c1, home #e7a7c7, other #e0b36c. Food is the same
  hex as the primary accent, which is why §3 and §4 require labels and hatching rather than colour.
- Amounts use `Geist Mono` tabular figures with the tight tracking token (−.04em to −.06em). Dense
  labels 10–13 px. Radius token 0.9rem.
- Merchant avatars use the four foreground/background pairs (6.63–7.27:1, all passing).
