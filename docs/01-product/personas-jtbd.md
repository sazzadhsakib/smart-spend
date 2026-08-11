---
status: approved
owner: founder
version: 0.1.1
updated: 2026-08-11
phase: discovery
---

# Personas and jobs to be done

Three personas, no more. Each is a composite, not a real person, and each exists only because it
changes a product decision. Each carries **one instrumented success signal with a number and a
measurement window** — a persona whose success cannot be counted in the beta telemetry is a mood
board, and we do not ship against mood boards.

All three signals are measured on the closed beta cohort ([roadmap.md](./roadmap.md) M3) and are
re-baselined against real traffic; the pre-beta numbers below are targets, not observations.

## Summary

| | P1 — Tanvir | P2 — Nusrat | P3 — Rehana |
|---|---|---|---|
| Who | Salaried professional, 29, Dhaka | Freelancer, 26, Chattogram → Dhaka | Household manager, 44, Mirpur |
| Money shape | Salary to bank → cash-out to MFS and cash | Irregular, lumpy, foreign inbound | Cash-dominant, receives via MFS |
| Primary capture modality | Voice | Wallet screenshot + receipt photo | Voice, then manual |
| The job in one line | Stop being surprised at month-end | Have a defensible record when someone asks | Know if there is money left this week |
| Primary signal | Day-coverage ≥ 60% over 28 days, ≥ 50% non-manual | ≥ 1 export/quarter with ≤ 15% `uncategorized` | ≥ 25 rows/month, budget checked ≥ 8×/month |
| Drives which decision | Cold-launch latency, voice quality bar | Evidence retention, export, receipt path | Manual parity, budget screen, shared-device privacy |

---

## P1 — Tanvir, 29, salaried professional in Dhaka

### Context
Mid-level role at a Dhaka firm; take-home in the Tk 55,000–90,000 band, paid into a bank account.
Withdraws most of it within days — some to cash, some to bKash and Nagad — and lives out of those
for the month. Rides a bike or Pathao/Uber, eats out three or four times a week, pays rent by
bKash or cash to a landlord who issues nothing, buys groceries at both a chain supermarket
(printed receipt) and the kacha bazar (nothing). Uses two wallets because different people accept
different ones.

Phone: Android mass tier, Tk 12,000–20,000, 4 GB, or an older 2 GB handset he has not replaced.
Speaks Bangla with English loanwords in the same sentence — *"Uber e 250 gelo"*, *"grocery koreci
1200"*. Captures happen on the street, in a lift, in a shared office, and in traffic.

He has installed at least one budget app before. He typed six or seven transactions into it, missed
two days, felt the backlog, and never opened it again. He does not blame the app; he blames himself.

### Current workaround
Mental arithmetic plus the bKash balance screen as a proxy for "am I okay". Occasionally a Notes
entry for a large purchase. At month-end he reconstructs nothing — he simply notices that the money
went and cannot say where. His actual budgeting instrument is *checking the balance and feeling
anxious*.

### The job
> **When** I spend money during a normal day,
> **I want to** record it in less attention than it takes to remember it,
> **so I can** reach the end of the month without being surprised by where it went.

Note what the job is not: he is not asking for advice, forecasts, or a savings plan. He is asking
for the surprise to stop. That is why insights are cut from v1
([brief.md §7](./brief.md)).

### Measurable success signal

| | Definition | Target | Window |
|---|---|---|---|
| **Primary** | **Day-coverage** — share of days carrying ≥ 1 committed transaction | **≥ 60% (≥ 17 of 28 days)** | Rolling 28 days, sustained across two consecutive months |
| **Primary, part 2** | Share of his committed rows originating from voice or share-sheet capture, not manual entry | **≥ 50%** | Same window |
| **Secondary** | Median lag between capture timestamp and the local end-of-day of the spend | **≤ 4 hours** (in-the-moment capture, not evening reconstruction) | Rolling 28 days |

Part 2 is the part that matters and the reason the signal is not simply "retention". A user who
retains but types everything has proven that a tracker works, not that *this* tracker works. If
day-coverage is high and non-manual share is low, the wedge is wrong and
[A-001](./assumptions.md) is falsified.

### What would make him churn

| Trigger | Threshold at which it becomes churn | Tracked as |
|---|---|---|
| A wrong amount lands in the ledger and he notices | **One** silently wrong amount. Trust does not degrade gradually here — it ends. | [R-003](./risk-register.md) |
| Capture is slower than remembering | Cold launch to armed > ~2.5 s on his device, felt three or four times | [R-005](./risk-register.md), metric (a) in [brief.md §5](./brief.md) |
| He has to correct most captures | Voice correction rate > 10% sustained | [R-001](./risk-register.md) |
| A capture is lost after a bad-network moment | **One** visible data loss | [R-015](./risk-register.md), [R-017](./risk-register.md) |
| The review queue becomes a chore | > 5 items pending at any time, or > 2 taps to clear one | [R-011](./risk-register.md) |
| A permission prompt arrives before he has seen any value | Mic prompt before the first capture is explained | [R-013](./risk-register.md) |

---

## P2 — Nusrat, 26, freelancer with irregular income

### Context
Design and front-end work for overseas clients through marketplaces and direct contracts. Income
arrives in lumps — nothing for three weeks, then a large inbound through a bank or remittance
channel, then a cash-out. Spending shape follows: a burst of catch-up purchases after payment
(equipment, dues, family transfers), then a long thin tail.

Mixed device base; iPhone over-indexes in this segment and in the diaspora, which is one of the
reasons **iOS ships in v1** rather than at GA. Works from home and cafés, so she can actually speak
a capture — but she is also the persona most likely to be capturing something *after* the fact, from
a screenshot she already has in her gallery.

Her problem is not forgetfulness. It is that she is periodically asked to account for money — by a
client disputing a billed expense, by a family member she supports, by an accountant at the point
where freelance income becomes a tax question, or by herself when deciding whether she can take a
month off. In each case she needs a record with something behind it.

### Current workaround
A spreadsheet she maintains for two weeks after each resolution to maintain it, plus a folder of
screenshots on her phone that is never reconciled with anything. Wallet transaction history in the
app itself, which she scrolls when she needs to find something and which only covers one wallet.

### The job
> **When** someone — a client, my family, or my own planning — asks me to account for money,
> **I want to** produce a categorised record with the evidence still attached,
> **so I can** answer without reconstructing a month from screenshots.

This persona is the reason **evidence retention outlives the media TTL**: the transcript, the
cropped amount region and the extraction JSON live for the life of the entry, so a row is never
evidence-less even after the audio or image expires
([security-privacy.md](../06-quality/security-privacy.md)). It is also the reason CSV + JSON export
is a v1 requirement and not a v1.1 nicety.

### Measurable success signal

| | Definition | Target | Window |
|---|---|---|---|
| **Primary** | Performs ≥ 1 successful **export** (CSV or JSON) | **≥ 1 per quarter** | Rolling 90 days |
| **Primary, part 2** | Share of exported rows sitting in `uncategorized` or with no merchant | **≤ 15%** | The exported period |
| **Secondary** | Share of her captures that arrive via the **share sheet** (an image already in the gallery) rather than live camera/voice | **≥ 30%** | Rolling 28 days |

The secondary signal is the tell that distinguishes her from P1: her capture is often
retrospective, from an artifact she already has. If the share-sheet share is near zero, the
share-sheet path is either undiscoverable or broken, and the segment is not being served.

Her retention shape is also different and must not be judged by P1's rule: **lumpy income produces
lumpy capture.** A 28-day day-coverage metric will read as churn for a healthy P2. Judge her on
export and completeness, not on daily streaks — and make sure the beta cohort analysis segments her
out before anyone concludes retention is bad.

### What would make her churn

| Trigger | Threshold | Tracked as |
|---|---|---|
| Export is missing, partial, or unusable in a spreadsheet | Any export that omits evidence references or currency/exponent | [R-019](./risk-register.md) |
| An old row's evidence has vanished when she goes to check it | **One** evidence-less review card or entry | [R-008](./risk-register.md), [R-017](./risk-register.md) |
| The share sheet does not accept a wallet screenshot, or extraction is unreliable | Wallet extraction accuracy below the [SPK-2](./spikes/SPK-2.md) pass bar | [R-002](./risk-register.md) |
| iOS is visibly the lesser build | Any P0 capture surface missing or slower on iOS | [R-023](./risk-register.md) |
| A quota wall appears mid-reconstruction of a lumpy month | Any capture that fails, rather than persisting locally and queueing | [R-018](./risk-register.md) |

---

## P3 — Rehana, 44, household manager tracking family cash

### Context
Runs a household of five in Mirpur. Money arrives as MFS transfers from a husband and an adult son,
and leaves mostly as cash: kacha bazar most mornings, rickshaw and CNG fares, tuition for two
children, utility bills, medicine, occasional supermarket runs. Very little of this generates a
receipt — the receipt-bearing share of her transactions is the smallest of the three personas
([A-009](./assumptions.md)).

Android mass tier, sometimes a handset shared with or borrowed by other family members. Bangla is
the working language and English loanwords are rarer than in P1's speech; amounts arrive as
colloquial number words far more often than as digits — *"aŗai sho"*, *"deŗ hajar"*, *"shaŗe teen
sho"*. Noise environment is the worst of the three: kacha bazar above 75 dBA.

Her question is not annual and it is not analytical. It is weekly and operational: **is there enough
left for the rest of the week, and what has to wait?**

### Current workaround
Memory, plus a physical notebook or the back of a calendar in some households, plus asking a family
member what they spent. Reconciliation happens through argument at the end of the month, not
through a record.

### The job
> **When** I am deciding whether to buy something this week,
> **I want to** see what the household has already spent and what is left in the budget,
> **so I can** decide now instead of finding out at the end of the month.

This persona is why **the ledger half is table stakes rather than optional**: for her, the budget
number *is* the product surface, and capture is what keeps it true. It is also why the single
monthly budget with per-category limits is in v1 while multiple budgets and rollover are not.

Two of her constraints drive privacy requirements directly. The handset is sometimes shared, so
**amounts must never be visible without unlock** — not in notifications, not on any P1 widget, not
in a preview. And household coercion is a real pattern in this market, which is why app lock is on
by default ([R-021](./risk-register.md)).

### Measurable success signal

| | Definition | Target | Window |
|---|---|---|---|
| **Primary** | Committed transactions per calendar month | **≥ 25** | Per month, two consecutive months |
| **Primary, part 2** | **Budget-remaining screen views** — the operational read that proves the number is being used to decide, not just to record | **≥ 8 per month, on ≥ 4 distinct days** | Per month |
| **Secondary** | Share of her committed rows flagged as cash payment method | **≥ 70%** | Rolling 28 days |

The secondary signal is the direct instrumented test of [A-001](./assumptions.md). If the cash share
across P3-shaped users is low, then cash is not the dominant channel we believe it is, and the
premise that voice must be the primary modality weakens.

Manual entry parity matters most here: at kacha-bazar noise levels, speaking may not work, and the
manual path must be at least as fast as the best typing product on the market
([competitive-landscape.md §1](./competitive-landscape.md), Monefy row).

### What would make her churn

| Trigger | Threshold | Tracked as |
|---|---|---|
| Voice fails repeatedly in market noise and manual entry is slower than a notebook | Amount accuracy in the market noise tier below the golden-set floor; or manual entry slower than the [capture-spec](../02-requirements/capture-spec.md) parity bar | [R-001](./risk-register.md) |
| A family member sees an amount on the shared handset | **One** amount visible without unlock, anywhere | [R-021](./risk-register.md) |
| Budget number is wrong because an unconfirmed row was counted | Any budget figure that silently includes a `needs_review` row without labelling it provisional | [R-011](./risk-register.md) |
| The app speaks to her in English or in translated-sounding Bangla | Any untranslated P0 string, or number grouping rendered as `100,000` instead of `1,00,000` | [R-024](./risk-register.md) |
| Onboarding demands a phone number before she has recorded anything | Any signup wall before the first capture | [R-013](./risk-register.md) |

---

## Who we are not designing for in v1

Not personas, recorded so nobody quietly adds a fourth: micro-merchants keeping a credit khata
(business bookkeeping — explicitly not this product), corporate employees filing reimbursement
claims, users whose primary payment instrument is a credit card, and non-Bangladesh users as a
first-class market. iOS ships in v1 and the diaspora is welcome; nothing is *built for* their market
until the market-2 gate in [roadmap.md](./roadmap.md) is met.

## How these personas get falsified

Personas are assumptions with faces. The specific falsifiers:

| Belief | Falsifier | Assumption |
|---|---|---|
| Cash and MFS dominance make voice the primary modality | Measured beta modality mix has voice below manual, or cash-flagged rows below half | [A-001](./assumptions.md) |
| Receipt-bearing transactions are a minority | Measured receipt-photo share materially exceeds the estimate | [A-009](./assumptions.md) |
| The salaried segment is the primary one | Day-coverage and non-manual share are higher in P2 or P3 cohorts than in P1 | [A-021](./assumptions.md) |
| A lumpy-income user is not churn | P2-segmented D30 tracks P1's despite different capture shape | [A-020](./assumptions.md) |

## Change log

| Version | Date | Change |
|---|---|---|
| 0.1.0 | 2026-08-10 | First draft. Three personas with instrumented signals, thresholds and measurement windows; per-persona churn triggers linked to the risk register; falsifier table linked to the assumption register. |
| 0.1.1 | 2026-08-11 | Seam-audit residual 2 (K-03): P2's primary signal and primary-part-2 signal measure the share of rows in `uncategorized`, not `cat.other` — the `cat.` prefix is not a slug and `uncategorized` is the only fallback. |
