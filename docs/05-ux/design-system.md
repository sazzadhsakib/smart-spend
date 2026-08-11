---
status: draft
owner: founder
version: 0.1.2
updated: 2026-08-11
phase: 4-ux
---

# Design System — SmartSpend AI (mobile, dark-first)

Token system for the iOS + Android v1 app. Carried forward from the v0 web prototype
(`prototypes/web-v0/app/globals.css`) and adapted for a phone held at arm's length, outdoors, on a
2 GB Android device.

**Scope and authority.** This document owns colour, type, spacing, radius, elevation, motion,
iconography and the accessibility floor. It does not own screen layout ([screens.md](./screens.md))
or strings ([copy-deck.md](./copy-deck.md)). Where a token here conflicts with the prototype CSS,
this document wins — the prototype is read-only reference, not source.

**Two traps in the prototype, recorded so nobody re-derives them.**

1. `prototypes/web-v0/styles/globals.css` is an **orphaned duplicate that is not imported**. The live
   sheet is `prototypes/web-v0/app/globals.css`. Any token archaeology must read the latter.
2. The entire bespoke sheet is wrapped in `@layer components`, and there is **no light theme and no
   `.dark` block** — `:root` is the dark theme. There is nothing to port for light mode; see §9.

Units: **sp** for text (scales with the OS font setting), **dp** for everything else. Both are
platform-neutral names; the mobile stack is open ([ADR-0003](../04-architecture/adr/0003-mobile-stack.md)).

---

## 1. Design principles

Four principles. Each one exists because a specific failure mode would otherwise ship, and each
resolves to a token or a rule you can fail a review against.

### P1 — Calm, not alarming

This is a ledger of a person's money in a market where a mis-read amount is a real loss. Alarm is
reserved for the two things that genuinely need it: a capture that failed after 8 server-acknowledged
attempts, and a destructive action. Everything else — a queued capture, a parse in flight, an item
waiting for review — is a **neutral or warm-neutral** state, never red.

*Token consequence:* `state.queued` is a cool slate, `state.review` is a warm amber, and
`state.failed` is the only rose in the state set. Budget overspend uses `state.review` amber, not
`destructive` — being over budget is information, not an error. Push notification previews carry no
amounts at all (risk register R-7, R-21).

### P2 — The ledger must never look more confident than the data actually is

Confidence in this product is **computed**, not model-reported, and it is expressed to the user as
**language and state, never as a percentage**. A number the system is unsure about must not render in
the same weight, colour and tracking as a number the user has confirmed. A screen that renders every
row identically is a lie about the pipeline.

*Token consequence:* the numeric display tokens have two variants — `numeric.confirmed` and
`numeric.provisional`. Provisional amounts render in `text.primary` with a 1.5 dp dotted rule
underneath in the row's state colour. Confirmed amounts have no rule. Provisional rows are excluded
from budget alerts (risk §6a) and the budget bar renders their contribution as a hatched segment, not
a solid one.

### P3 — Every AI-written value is visibly distinguishable from a user-confirmed one, without colour

The distinction must survive greyscale, colour-blindness, a sunlit screen and a screen reader. Colour
alone is not a mechanism.

*Token consequence:* three redundant cues on every AI-written value — (a) the dotted rule of P2,
(b) a mandatory state glyph from §6, (c) a screen-reader suffix in the accessibility label
("1,250 taka, needs review"). Removing any one of the three is a review blocker. The dotted rule is
removed at the same moment the row transitions to `confirmed`, in the same frame as the state glyph
swap — never on a delay, never as a separate animation.

### P4 — Errors are the app's fault, never the user's

There is no user-input error state in this product. Manual entry accepts anything and normalises it.
A failed parse is our failure; a mis-heard amount is our mis-hearing. The visual system must not
offer a component that means "you did this wrong".

*Token consequence:* there is **no `error` colour on form fields**. Field-level `destructive`
treatment is banned; the only `destructive` uses are the delete-account and discard-capture
confirmations. Failure copy uses `state.failed` on the *capture row*, not on the input the user
touched. See the banned-verb lexicon in [copy-deck.md](./copy-deck.md#2-banned-verb-and-banned-claim-lexicon).

---

## 2. Colour tokens

All ratios below are **computed** WCAG 2.x relative-luminance contrast ratios (sRGB), not estimates.
Each token is measured against its *intended* background. Where a token is permitted on more than one
surface, the ratio shown is the **worst case** across permitted surfaces, and the worst-case surface
is named.

### 2.1 Surfaces

The dark theme carries elevation by surface lightness, not by shadow (§5). The ramp stops at
`surface.3` — **`surface.3` #202530 is the lightest surface any text may sit on**, and every text
token below is verified against it.

| Token | Hex | Usage | Contrast vs. neighbour |
|---|---|---|---|
| `surface.0` | `#0c0e13` | App background, scroll container | — (base) |
| `surface.nav` | `#101218` | Bottom tab bar, system-bar scrim | 1.03 vs `surface.0` |
| `surface.1` | `#151820` | Card, list row, bottom sheet, dialog, popover | 1.09 vs `surface.0` |
| `surface.2` | `#1d212c` | Raised chip, segmented control, menu item hover/press | 1.10 vs `surface.1` |
| `surface.3` | `#202530` | Text field, pressed state, inset well | 1.05 vs `surface.2` |
| `scrim` | `#0c0e13` @ 72% | Behind sheets and dialogs | — |

**The steps are 1.03–1.10:1 apart.** That is deliberate for calm (P1) but it means **surface lightness
is not a contrast mechanism and must never encode state or hierarchy on its own** — in Dhaka daylight
on a low-nit panel the whole ramp collapses to one shade. Anything that must be distinguishable at
arm's length uses `border.strong`, a state colour, a glyph, or type weight — never a surface step.

Bottom sheets and dialogs use `surface.1` **plus** `scrim`, not a lighter surface. This keeps every
text-bearing surface inside the tested ramp instead of adding a fifth level that quietly breaks
`text.subtle` (a `#2a3040` sheet drops `text.subtle` to 4.45:1 — a fail; measured, then rejected).

`sidebar #101218` from the contract has no mobile equivalent as a sidebar. It is retained and renamed
`surface.nav` for the bottom tab bar, where the same "recessed chrome" role applies.

### 2.2 Text

| Token | Hex | Usage | Worst-case bg | Ratio | Verdict |
|---|---|---|---|---|---|
| `text.primary` | `#f5f7fa` | Amounts, merchant names, headings, body | `surface.3` | **14.30** | PASS |
| `text.secondary` | `#e9edf5` | Text on `surface.2` chips, secondary emphasis | `surface.3` | **13.08** | PASS |
| `text.muted` | `#9299ab` | Supporting text, field labels, tab labels | `surface.3` | **5.38** | PASS |
| `text.subtle` | `#8f96a8` | **Floor.** Timestamps, meta lines, legend labels, separators | `surface.3` | **5.18** | PASS |
| `text.onAccent` | `#15121f` | Text/icon on `accent` fill | `accent` | **8.46** | PASS |
| `text.onPositive` | `#0b1f19` | Text/icon on `positive` fill | `positive` | **10.89** | PASS |
| `text.onDestructive` | `#180b0e` | Text/icon on `destructive` fill | `destructive` | **7.84** | PASS |
| `text.onReview` | `#1f1708` | Text/icon on `state.review` fill | `state.review` | **11.81** | PASS |
| `text.disabled` | `#5f6a83` | Disabled control label only | `surface.1` | 3.28 | Exempt (WCAG 1.4.3 disabled exception) — see §2.6 |

**`text.subtle` #8f96a8 is a hard floor. No greyer text token may be added.**

### 2.3 Contrast failures found in the prototype, and their corrections

The brief flagged `#858c9e`, `#747c8d` and `#646b7b` on `#151820` as *likely* failures. Computed,
that guess is two-thirds right and one-third wrong. The actual results:

| Prototype value | Prototype use | on `#151820` | on `#0c0e13` | Verdict | Correction |
|---|---|---|---|---|---|
| `#858c9e` (`--muted-foreground`) | `.stat-change` | **5.27** | 5.74 | **PASS** — but 4.56 on `surface.3`, ~1% headroom | Retired into `text.subtle` `#8f96a8` for headroom, not because it fails |
| `#858c9d` | `.legend span` | 5.27 | 5.73 | PASS | Duplicate of the above; collapse to `text.subtle` |
| `#858b9b` | `.balance span` (currency suffix) | 5.21 | 5.67 | PASS | Collapse to `text.subtle` |
| `#a7a7ba` | `.ai-copy` | 7.50 | 8.16 | PASS | Collapse to `text.muted` |
| `#747c8d` | `.transaction-main span` — the date/category meta line | **4.23** | 4.61 | **FAIL** on card | → `text.subtle` `#8f96a8` (**6.00** / 6.52) |
| `#737b8c` | `.profile-email` | **4.18** | 4.54 | **FAIL** on card | → `text.subtle` `#8f96a8` |
| `#646b7b` | `.nav-label` | **3.32** | **3.61** | **FAIL** on both | → `text.subtle` `#8f96a8` |
| `#646c7d` | `.chart-labels` (at 9px) | **3.37** | **3.66** | **FAIL** on both | → `text.subtle` `#8f96a8` |
| `#545b6a` | `.slash` breadcrumb separator | **2.60** | **2.83** | **FAIL** on both | → `border.strong` `#6a7794` if decorative, `text.subtle` if it carries meaning |
| `#555d6d` | `.transaction-main span i` (bullet dot) | **2.68** | **2.92** | **FAIL** on both | → `border.strong` `#6a7794` (3.73 on card, non-text 3:1 met) |

Six failures. All six collapse into **one** token, `text.subtle` `#8f96a8`. The prototype's six
near-identical greys (`#747c8d`, `#737b8c`, `#646b7b`, `#646c7d`, `#545b6a`, `#555d6d` — a 13-point
lightness spread carrying no semantic difference) were a desktop-density affectation. On mobile they
are three failures of WCAG 1.4.3 and three of 1.4.11 for no information gain.

**Derivation of the corrected value.** Holding the prototype grey family constant (HSL H≈223°,
S≈11%), the minimum lightness that clears 4.5:1 on each surface is: `#727a8f` on `surface.0`,
`#798094` on `surface.1`, `#80889a` on `surface.2`, `#848b9d` on `surface.3`. The binding constraint
is `surface.3`; `#8f96a8` sits ~4 lightness points above it, giving 5.18:1 there and 6.52:1 on the app
background — enough headroom to survive a device colour filter, a night-shift warm tint, or an OEM
"vivid" display profile without dropping under the floor.

### 2.4 Brand, semantic and category colours

| Token | Hex | Usage | Intended bg | Ratio | Verdict |
|---|---|---|---|---|---|
| `accent` / `primary` | `#b7a2ff` | Primary button fill, active nav, capture arm cue, focus ring, progress fill | `surface.1` | **8.13** | PASS |
| `accent.on` | `#15121f` | Foreground on `accent` fill | `accent` | **8.46** | PASS |
| `positive` | `#83dfc6` | Positive delta, confirmed state, income row | `surface.1` | **11.27** | PASS |
| `destructive` | `#ff7d8d` | Delete / discard confirmation, failed capture | `surface.1` | **7.24** | PASS |
| `destructive.on` | `#180b0e` | Foreground on `destructive` fill | `destructive` | **7.84** | PASS |
| `border` | `#252a35` | Decorative hairline between rows and cards | `surface.1` | 1.23 | **Decorative only** — see §2.6 |
| `border.strong` | `#6a7794` | **New.** Field outline, unselected chip, checkbox, any border that is a control's sole affordance | `surface.3` | **3.42** | PASS (1.4.11 non-text 3:1) |
| `focus.ring` | `#b7a2ff` | 2 dp ring, 2 dp offset gap in the underlying surface | `surface.1` | **8.13** | PASS |
| `category.food` | `#b7a2ff` | Food & groceries swatch / chart segment | `surface.1` | **8.13** | PASS |
| `category.transport` | `#75c8c1` | Transport swatch / chart segment | `surface.1` | **9.12** | PASS |
| `category.home` | `#e7a7c7` | Home & bills swatch / chart segment | `surface.1` | **9.08** | PASS |
| `category.other` | `#e0b36c` | Other / uncategorised swatch | `surface.1` | **9.16** | PASS |

`border` `#252a35` at 1.23:1 is fine as a decorative hairline and **cannot** be the only thing that
identifies a control. Every prototype use of `--border` on an interactive element (`.icon-button`,
`.outline-button`, `.manage-button`, `.workspace-switcher`) must move to `border.strong` on mobile.

**Focus ring geometry matters.** `focus.ring` is the same hex as `accent`, so a ring drawn directly on
an `accent`-filled button is 1.0:1 — invisible. The ring is therefore always drawn with a **2 dp gap
in the underlying surface colour** between the control edge and the ring, satisfying 1.4.11 against
both the control and the page.

**Category colour is never the only encoding.** `category.food` `#b7a2ff` and `category.home`
`#e7a7c7` are separated by ~77° of hue but converge under deuteranopia and protanopia. Every category
swatch is accompanied by the category name in `text.muted` and, in the breakdown chart, a direct
label — never a colour-keyed legend alone.

### 2.5 Merchant avatar pairs

Four fixed foreground/background pairs, unchanged from the prototype. All four clear 4.5:1 for the
initial glyph.

| Pair | Foreground | Background | Ratio | Verdict |
|---|---|---|---|---|
| `avatar.mint` | `#baf0db` | `#245648` | **6.63** | PASS |
| `avatar.pink` | `#ffc0d2` | `#5a2c48` | **7.27** | PASS |
| `avatar.blue` | `#b9d8ff` | `#27425c` | **7.09** | PASS |
| `avatar.amber` | `#ffe0a3` | `#59472a` | **6.97** | PASS |

Rules:

- Assignment is `pair = pairs[stable_hash(merchant.slug) % 4]` on the **normalised merchant slug**, so
  the same merchant gets the same colour on every device and after a reinstall. Never derive the pair
  from category — colour here identifies a merchant, not a class.
- The initial is the **first grapheme cluster** of the display name, not the first code unit. Bengali
  conjuncts (ক্ত, শ্র) and matra-bearing letters are single clusters and must not be split.
- Avatar backgrounds sit at 1.60–2.11:1 against `surface.1`. That is below 3:1, which is correct: the
  avatar chip is decoration, the initial inside it is the information, and the initial clears 4.5:1
  against its own fill.
- **Never render a merchant's real logo**, and never use bKash / Nagad / Rocket / Upay marks anywhere
  in the UI. Trademark exposure plus a reliable store rejection ([risk-register.md](../01-product/risk-register.md), R-013).

### 2.6 Non-text and exempt cases

| Case | Rule |
|---|---|
| Decorative hairline (`border`) | Exempt from 1.4.11 — must never be a control's only affordance |
| Disabled control (`text.disabled`) | Exempt from 1.4.3. Disabled controls are **banned on the capture path entirely**; a capture control is either present and live or absent |
| State tint fills (§3) | 1.20–1.45:1 vs `surface.1` — exempt as they always carry text **and** a glyph inside, never a bare colour block |
| Chart segments | 1.4.11 applies. All four category colours clear 8:1 vs `surface.1` |
| `glow.accent` (`0 8dp 25dp #b7a2ff1e`) | Purely decorative; carries no state |

---

## 3. Semantic state colours for capture and confidence — **new, the prototype has none**

The v0 prototype has no notion of a row that is queued, processing, or unconfirmed — it renders a
finished ledger. That is the single largest gap between the prototype and this product, because
**the product is a capture appliance with a ledger attached** and the interesting states are all
pre-ledger. This set is proposed here, keeping the palette's temperature: cool, desaturated darks;
mid-lightness, medium-saturation accents; nothing at full chroma except the existing rose.

These map 1:1 onto `capture_state` / `txn_state` from
[domain-model.md](../03-domain/domain-model.md) — the design system does not invent states, it colours
the ones the domain already has.

| Token | Hex | Domain state | Meaning to the user | Glyph (mandatory) | vs `surface.1` | vs `surface.0` |
|---|---|---|---|---|---|---|
| `state.queued` | `#8fa2c9` | `queued`, `uploading` | Saved on your phone, waiting for network or Wi-Fi | `clock` | **6.91** | **7.52** |
| `state.processing` | `#b7a2ff` | `processing` | Being read right now | `spinner` | **8.13** | **8.85** |
| `state.review` | `#ffca7a` | `needs_review`, `provisional` | We read it, but it needs your eyes | `help-circle` | **11.81** | **12.85** |
| `state.confirmed` | `#83dfc6` | `confirmed` | You confirmed it. This one is solid | `check` | **11.27** | **12.26** |
| `state.failed` | `#ff7d8d` | `stalled` (8 server-acked failures) | We couldn't read it. Type it, or retry | `alert-triangle` | **7.24** | **7.88** |

All five clear 4.5:1 on both dark surfaces, so each may be used for its own status text, not only as a
dot.

### 3.1 Rationale for each choice

- **`state.queued` `#8fa2c9`** — new colour. A cool slate-blue at H≈215°, deliberately adjacent to the
  neutral grey family so a queued capture reads as *resting*, not *pending your action*. It must not
  be plain `text.muted` grey, or a queued row becomes indistinguishable from disabled text.
- **`state.processing`** — aliases `accent`. Violet is already the app-is-working colour in the
  prototype (`.ai-orb`, `.mini-progress`, `.brand-mark`); reusing it means the capture screen's arm
  cue and the parse spinner are the same signal.
- **`state.review` `#ffca7a`** — new colour. Warm amber: attention without alarm (P1). It is
  deliberately **lighter and more saturated** than `category.other` `#e0b36c` (L 74% / S 100% vs
  L 65% / S 65%) because the two are only ~5° apart in hue. See the disambiguation rule below.
- **`state.confirmed`** — aliases `positive`. Same semantics, same hex.
- **`state.failed`** — aliases `destructive`. Same hex, separately named so the light theme (§9) or a
  future "stalled ≠ dangerous" refinement can split them without a code change at the usage site.

### 3.2 The `state.review` / `category.other` hue collision — resolution

`state.review` `#ffca7a` and `category.other` `#e0b36c` are close in hue. They are kept apart by
**role separation**, enforced at review:

| Colour family | Permitted roles | Forbidden roles |
|---|---|---|
| `state.*` | 8 dp status dot with glyph · 2 dp leading rule on a list row · badge fill with text+glyph · provisional dotted underline | Chart segments, legend swatches, category chips |
| `category.*` | Legend swatch · chart segment · category chip fill | Status dots, row rules, badges, underlines |

The two sets therefore never appear in the same visual role at the same size. Combined with P3's
mandatory glyph and the "category is never colour-alone" rule (§7), no user decision depends on
telling `#ffca7a` from `#e0b36c`.

### 3.3 State tint surfaces (badges, banners, row backgrounds)

Flattened hex of the state colour at 16% over `surface.1`. Pre-flattened rather than alpha-composited
so the value is testable and identical across platforms.

| Token | Hex | Text on it | Ratio | vs `surface.1` |
|---|---|---|---|---|
| `state.queued.surface` | `#292e3b` | `state.queued` `#8fa2c9` | **5.28** | 1.31 |
| `state.processing.surface` | `#2f2e44` | `state.processing` `#b7a2ff` | **6.03** | 1.35 |
| `state.review.surface` | `#3a342e` | `state.review` `#ffca7a` | **8.17** | 1.45 |
| `state.confirmed.surface` | `#27383b` | `state.confirmed` `#83dfc6` | **7.78** | 1.45 |
| `state.failed.surface` | `#3a2831` | `state.failed` `#ff7d8d` | **5.61** | 1.29 |

`text.primary` `#f5f7fa` measures 11.41–12.81:1 across the five tints, so a tint may also carry
primary-weight text.

Tint fills are **1.29–1.45:1 against `surface.1`** — the badge boundary itself is not a 3:1 edge. That
is acceptable only because a tint never appears without text and a glyph inside it. A bare tinted
rectangle carrying meaning is a review blocker.

### 3.4 Provisional value treatment

The rendering contract for P2 and P3, stated once:

```yaml
confirmed_value:
  text: text.primary
  font: numeric.confirmed        # tabular, tracking -0.04em
  rule: none
  glyph: none
  a11y_suffix: ""

provisional_value:               # AI-written, not yet user-confirmed
  text: text.primary             # NOT dimmed — dimming implies "less important", not "less certain"
  font: numeric.provisional      # identical metrics to numeric.confirmed; no width shift on confirm
  rule: 1.5dp dotted, colour = the row's state.* colour, 3dp below baseline
  glyph: the row's mandatory state glyph, 16dp, leading the row
  a11y_suffix: ", needs review" | ", waiting to send" | ", being read"
```

The provisional and confirmed numeric fonts are metrically identical so confirming a row causes **no
reflow** — the dotted rule and the glyph disappear, nothing moves. Reflow on confirm makes rapid
review-queue clearing (10 items in 10 taps, per M2 exit) feel unstable.

---

## 4. Typography

### 4.1 Why the prototype scale is discarded

The prototype runs 9 px–13 px for all labels and meta text. Those sizes were set for a colour-managed
desktop display at 50–60 cm. This app is used at 30–45 cm, one-handed, frequently outdoors in Dhaka
daylight on a Redmi-class panel with a low peak brightness and an aggressive OEM colour profile —
often immediately after a purchase, while walking. Three specific failures:

1. **9 px chart labels and 10 px eyebrows** are below the practical legibility floor on a 320 dp-wide
   phone. Direct-sun contrast loss compounds the 3.3:1 colour failures found in §2.3 — small *and*
   low-contrast is the worst combination.
2. **The 10 px transaction meta line** carries the date and category — the two fields the review queue
   asks the user to verify. A field you are being asked to check cannot be the smallest text on the
   screen.
3. **Dense 10–12 px does not survive 200% OS text scaling** in a fixed-height 34 dp row (`.transaction`
   in the prototype). At 200% the text either clips or the row grows and the layout was never designed
   to let it.

The mobile floor is therefore **13 sp**, and the dense-label tier moves from 10 px to 12 sp with a
usage restriction.

### 4.2 Scale

| Token | Size / line-height | Weight | Tracking | Usage | Replaces (prototype) |
|---|---|---|---|---|---|
| `display.balance` | 40 / 44 sp | 630 | -0.045em | The one balance figure on the ledger header | 35–47 px `.balance` |
| `numeric.xl` | 28 / 34 sp | 620 | -0.03em | Stat card figure, budget total | 21–22 px `.stat-card > strong` |
| `numeric.md` | 17 / 24 sp | 600 | -0.02em | Transaction row amount | 12 px `.transaction-amount` |
| `title.lg` | 24 / 30 sp | 600 | -0.02em | Screen title | 27–35 px `.page-heading h1` |
| `title.md` | 20 / 26 sp | 600 | -0.01em | Sheet title, section header | — |
| `title.sm` | 17 / 24 sp | 600 | 0 | Card / panel header | 15 px `.panel h2` |
| `body.lg` | 17 / 24 sp | 400 | 0 | Merchant name, primary list text, sheet body | 12 px `.transaction-main strong` |
| `body` | 15 / 22 sp | 400 | 0 | Default body, settings rows, pre-permission card | 12–13 px |
| `label` | 15 / 20 sp | 600 | 0 | Buttons, chips, tab labels | 12 px `.primary-button` |
| `caption` | 13 / 18 sp | 400 | 0 | **Floor.** Timestamp, category meta, evidence caption, helper text | 9–11 px |
| `overline` | 12 / 16 sp | 600 | +0.08em | ALL-CAPS eyebrow, ≤20 chars | 10 px `.eyebrow`, `.nav-label` |

**`caption` 13 sp is a hard floor for any text the user must read.** `overline` at 12 sp is the single
exception and is restricted to short, all-caps, non-critical section labels — it may never carry an
amount, a date, a merchant, or an action, and **it is never used for Bengali** (all-caps is meaningless
in Bengali script and +0.08em tracking breaks conjunct shaping).

### 4.3 Numeric rendering

- Amounts use **tabular (monospaced) figures** so digits do not shift as a value updates or as a
  provisional row is confirmed. Geist Mono is the tabular face; Geist Sans tabular figures are
  acceptable where available.
- Tight negative tracking (-0.02em to -0.045em) applies to **Latin digits only**. It is never applied
  to Bengali text (§4.4).
- **The `৳` sign is U+09F3, in the Bengali Unicode block.** Geist Mono does not cover it. The currency
  symbol must be rendered from the Bengali face while the digits render from the mono face, or the
  amount will show a tofu box on at least one platform. This is a real, testable rendering bug — a
  fixture for `৳1,250` in both locales is required before G4.
- Amounts render with **Latin digits in both locales** (`numeral_system: latn` in
  `config/locales/*.json`), because BD users read prices in Latin digits on MFS confirmation screens
  and printed receipts. This is display only — the parser normalises Bengali numerals ০–৯ → 0–9 on
  input ([ai-pipeline.md](../04-architecture/ai-pipeline.md)).
- Money is `bigint` minor units + ISO-4217 code + per-currency exponent everywhere behind the token;
  the type system never sees a float ([data-dictionary.md](../03-domain/data-dictionary.md)).

### 4.4 Bengali font stack and line height

```
font.latin  : Geist, <platform system sans>, sans-serif
font.mono   : Geist Mono, <platform system mono>, monospace     # Latin digits only
font.bengali: "Noto Sans Bengali", "Kohinoor Bangla", "Bangla Sangam MN",
              "Noto Serif Bengali", sans-serif
```

**Noto Sans Bengali is bundled with the app, not relied on from the OS.** Reason: Bengali fallback on
Android is OEM-dependent, and MIUI / ColorOS / Funtouch substitute Bengali faces with different
metrics and different conjunct coverage. A permission string or a `needs_review` prompt that reflows
differently on every device is untestable. Bundling costs ~400 KB compressed for the variable face and
makes bn-BD rendering identical on every device in the matrix
([device-matrix.md](../02-requirements/device-matrix.md)).

**Bengali conjuncts need more line height than Latin.** Bengali builds vertical conjunct stacks below
the baseline (ক্ত, ঙ্গ, ন্ত্র, শ্র) while matras extend above and below the x-height (ি ী ু ূ ৃ ে ৈ ো ৌ)
and reph/hasanta add a further ascending mark. The inked box at a given em size is materially taller
than Latin's. At the Latin multiplier of 1.4 the descending conjunct of one line collides with the
matra of the next.

| Locale | Line-height multiplier | Base body size | Note |
|---|---|---|---|
| `en` | 1.40 | 15 sp | Scale as tabled in §4.2 |
| `bn-BD` | **1.60** | **16 sp** (+1 sp) | Bengali counters are smaller at the same em; the bump restores equivalent apparent size |
| `bn-BD` numerals | 1.40 | inherits | Latin digits, Latin metrics |

Additional bn-BD rules:

- **Never apply negative letter-spacing to Bengali.** It breaks conjunct shaping and collides matras.
  The tight-numeric tracking tokens apply only to runs of Latin digits.
- **Never use ALL-CAPS or `overline` for Bengali.** Bengali has no case.
- Bengali strings run 20–40% longer than English for the same content. Every component that holds a
  string must be tested at the bn-BD length; fixed-width buttons are banned.
- Bengali is authored, not machine-translated ([copy-deck.md](./copy-deck.md)).

---

## 5. Spacing, radius, elevation, motion

### 5.1 Spacing

4 dp base grid. Named steps only — arbitrary values are a review blocker.

| Token | dp | Usage |
|---|---|---|
| `space.0` | 0 | — |
| `space.1` | 4 | Icon-to-label, dot-to-text |
| `space.2` | 8 | Inside chips and badges |
| `space.3` | 12 | Between related lines in a row |
| `space.4` | 16 | **Default.** Screen gutter, card padding, list row vertical padding |
| `space.5` | 20 | Card padding on ≥ 400 dp width |
| `space.6` | 24 | Between sections |
| `space.8` | 32 | Between major blocks |
| `space.10` | 40 | Above a primary action at the bottom of a sheet |
| `space.12` | 48 | Top of an empty state |
| `space.16` | 64 | Reserved for the capture screen's thumb-reach dead zone |

Spacing is authored as **start/end and top/bottom** primitives, never left/right, so RTL support (a
later market, not v1) costs nothing.

### 5.2 Radius

Base is the contract's `--radius: 0.9rem` = 14.4 px. Rounded to whole dp for mobile.

| Token | dp | Usage |
|---|---|---|
| `radius.xs` | 8 | Badge, status pill, small chip |
| `radius.sm` | 10 | Icon button, avatar chip (`radius - 4`) |
| `radius.md` | 12 | Text field, secondary button (`radius - 2`) |
| `radius.lg` | **14** | **Base.** Card, list-row container, dialog |
| `radius.xl` | 18 | Bottom sheet top corners, large hero card (`radius + 4`) |
| `radius.full` | 999 | Capture button, FAB, progress bar caps |

### 5.3 Elevation

Dark UI: **elevation is surface lightness (§2.1), not shadow.** Shadows exist only for objects that
float over scrolling content and must be visually detached from it.

| Token | Value | Applies to |
|---|---|---|
| `elev.0` | none | Cards, list rows, everything in flow |
| `elev.fab` | `0 8dp 24dp rgba(0,0,0,0.45)` | Capture button, FAB |
| `elev.sheet` | `0 -8dp 32dp rgba(0,0,0,0.55)` | Bottom sheet, over `scrim` |
| `elev.snackbar` | `0 4dp 16dp rgba(0,0,0,0.50)` | Undo snackbar, offline banner |
| `glow.accent` | `0 8dp 25dp #b7a2ff1e` | Primary button and armed capture button only; decorative |

Carried from the prototype's `.primary-button` and `.brand-mark`; `glow.accent` must never be the only
indicator that capture is armed — the armed cue is a colour + glyph + haptic change, per P3.

### 5.4 Motion

| Token | ms | Curve | Usage |
|---|---|---|---|
| `motion.instant` | 0 | — | Capture arm cue, state colour swap on confirm |
| `motion.micro` | 120 | `standard` | Press feedback, checkbox, chip select |
| `motion.standard` | 200 | `standard` | Row expand, badge change, tab switch |
| `motion.sheet.enter` | 240 | `decelerate` | Bottom sheet in |
| `motion.sheet.exit` | 180 | `accelerate` | Bottom sheet out |
| `motion.undo.window` | **10 000** | — | Undo snackbar dwell — a **spec'd behaviour**, not a design choice |

```
standard    cubic-bezier(0.2, 0, 0, 1)
decelerate  cubic-bezier(0.0, 0, 0, 1)
accelerate  cubic-bezier(0.3, 0, 1, 1)
```

Three hard rules:

1. **No entrance animation on the capture screen.** The armed state must be legible on the first
   rendered frame. Animation must not sit in the critical path of the cold-launch-to-capture-armed
   budget (≤ 2.5 s p90 on LOW), which is owned by
   [capture-spec.md](../02-requirements/capture-spec.md) and measured by SPK-4.
2. `motion.undo.window` is not a design token that can be tuned for feel. 10 s is the undo contract in
   [review-correction-spec.md](../02-requirements/review-correction-spec.md); shortening it is a spec
   change.
3. **Reduce-motion** (`prefers-reduced-motion` / iOS Reduce Motion / Android Remove Animations):
   every transform becomes an opacity cross-fade at `motion.micro`; the recording waveform becomes a
   static level bar plus a numeric second counter; the parse spinner becomes a static glyph plus the
   text state. The undo window is **never** shortened or removed under reduce-motion.

---

## 6. Iconography

- **24 dp grid, 1.5 dp stroke, round caps and joins** — Lucide-compatible, matching the prototype's
  icon set. Optical sizes 16 / 20 / 24 dp; 16 dp is inline-with-text only.
- Icons are stroke-only. No filled icons except the five state glyphs, which are filled so they read
  at 16 dp in sunlight.
- **Every icon-only control carries a screen-reader label and a 44 dp minimum hit target** even when
  the glyph is 20 dp (§7).
- **Mandatory state glyphs** — the non-colour half of P3. These bindings are fixed; a state rendered
  without its glyph is a review blocker.

| State | Glyph | Filled | Notes |
|---|---|---|---|
| `queued` | `clock` | yes | Also used on the offline banner |
| `processing` | `loader` | animated; static under reduce-motion | Never the only processing signal — pair with a text state |
| `needs_review` | `help-circle` | yes | Not `alert-circle`. This is a question, not an alarm (P1) |
| `confirmed` | `check-circle` | yes | |
| `failed` | `alert-triangle` | yes | Reserved. Never used for a budget overspend |

- **Capture modality glyphs:** `mic` (voice), `camera` (receipt), `share` (share-sheet ingest),
  `pencil` (manual entry). These four are fixed across every surface — capture screen, review queue
  provenance chip, ledger row provenance, and settings — so a user learns the modality vocabulary once.
- Every AI-written row shows its **source modality glyph** at 16 dp in `text.subtle`. This is
  provenance, not state, and it persists after confirmation.

---

## 7. Accessibility floor

Non-negotiable. Each line is a G4 gate item and is checkable by the `a11y-reviewer` agent.

| # | Rule | Measure | How it is checked |
|---|---|---|---|
| A1 | Text contrast ≥ **4.5:1** against every surface it is permitted on | ratio | Token-table audit (§2) + automated scanner on built screens |
| A2 | Non-text contrast ≥ **3:1** for control boundaries, focus rings, chart segments and status glyphs | ratio | §2.4, §2.6 |
| A3 | Touch targets ≥ **44 dp** in both axes; ≥ **48 dp** for anything on the capture path; ≥ 8 dp between adjacent targets | dp | Layout inspector on the P0 screen set |
| A4 | **200% text scaling** renders without clipping or truncation on all P0 screens | pass/fail at 200% on LOW | No fixed row heights; amounts never truncate; ellipsis permitted on the merchant name only |
| A5 | **Category is never encoded by colour alone** — always name or icon + colour | pass/fail | Greyscale screenshot review of the ledger, budget and breakdown |
| A6 | **State is never encoded by colour alone** — always glyph + colour + a11y label (P3) | pass/fail | Greyscale + screen-reader pass |
| A7 | **Every icon-only control has a screen-reader label** describing the action, not the glyph ("Record a voice note", not "Microphone") | pass/fail | Accessibility tree dump per screen |
| A8 | Amounts are announced with currency and state: "1,250 taka, needs review" — never "৳1,250" read as a symbol | pass/fail | VoiceOver + TalkBack pass in `en` and `bn-BD` |
| A9 | Screen-reader language is set per-string, so bn-BD strings are announced by the Bengali TTS voice | pass/fail | TalkBack pass with a mixed en/bn screen |
| A10 | Focus order follows visual order; every interactive element is reachable by switch control / keyboard | pass/fail | Switch-access traversal on the P0 set |
| A11 | No information conveyed by motion alone; reduce-motion never removes a state or the undo window | pass/fail | §5.4 rule 3 |
| A12 | Haptic and audio cues are **redundant**, never the sole signal that capture armed or stopped | pass/fail | Capture screen review with sound off |

**Two product-specific additions beyond the standard floor:**

- **A13 — The capture path must work with the screen unreadable.** The armed / recording / stopped
  transitions each fire a distinct haptic, so a user can capture a spend without looking (walking out
  of a shop, in bright sun). The haptic is redundant with the visual, per A12, in both directions.
- **A14 — Evidence must be zoomable.** The cropped receipt region on a correction card is
  pinch-zoomable to at least 300%, because verifying an amount the app got wrong is exactly the moment
  a low-vision user needs magnification most, and the evidence image is not affected by OS text
  scaling.

---

## 8. Token usage discipline

- **Never write a raw hex at a usage site.** Components reference semantic names
  (`text.subtle`, `state.review`), never `#8f96a8`. This is what makes §9 a config change instead of a
  rewrite, and it is what lets the contrast audit be a table lookup instead of a code search.
- **Never reference a colour by its role in another layer.** A component wanting "the amber one" asks
  for `state.review` or `category.other` and the answer is determined by §3.2, not by taste.
- The `state.*` → `accent` / `positive` / `destructive` aliases in §3.1 are declared **once**, in the
  token file. Components use the `state.*` name so the alias can be broken later without touching them.
- Token names are stack-neutral. They are emitted to whatever the closed ADR-0003 stack consumes; the
  names here are the contract.

---

## 9. Light theme

**The prototype is dark-only.** `prototypes/web-v0/app/globals.css` defines the palette on bare
`:root` with no `.dark` block, no `prefers-color-scheme` block, and no light values anywhere. There
is nothing to port.

**Light theme is a v1.1 decision, not a v1 deliverable.** Reasons, recorded so it is not relitigated:

1. Every contrast number in §2 is measured against dark surfaces. A light theme is a second full
   palette and a second full audit, not a colour inversion — the state colours in §3 (`#ffca7a` at
   11.81:1 on `#151820`) are far too light to carry text on a light surface and would all need
   re-derivation.
2. v1 is invite-capped at 5,000 users in a single market. Shipping one theme that is correct beats two
   that are half-audited.
3. It costs nothing to defer, **provided the structure is prepared now**.

**Structure prepared for it, as of this document:**

- Every colour is referenced by semantic name at the usage site (§8). Adding a theme is adding a second
  value map, not editing components.
- Surfaces are a **named ramp by role** (`surface.0..3`, §2.1), not by lightness direction. In light
  theme the ramp inverts direction while the role names and their usage sites stay identical.
- Foreground-on-fill pairs are already explicit tokens (`text.onAccent`, `text.onPositive`,
  `text.onDestructive`, `text.onReview`) rather than assumed-white or assumed-black.
- `state.*` are named separately from their v1 aliases (§3.1), so the light theme can give
  `state.failed` a different value from `destructive` without a usage-site change.
- Non-colour cues (dotted rule, mandatory glyph, a11y suffix — P3) carry the state distinction
  independently of the palette, so a light theme cannot regress the trust affordances.

**Acceptance condition for the v1.1 light theme:** a complete §2/§3 table with computed ratios against
light surfaces, every pair ≥ 4.5:1 (text) and ≥ 3:1 (non-text), before any component work begins.
Tracked as a v1.1 item in [roadmap.md](../01-product/roadmap.md).

---

## 10. Related documents

- [screens.md](./screens.md) — P0 screen inventory and the five-state rule
- [copy-deck.md](./copy-deck.md) — strings, AI-mistake copy principles, banned lexicon
- [capture-spec.md](../02-requirements/capture-spec.md) — latency budgets that constrain §5.4
- [review-correction-spec.md](../02-requirements/review-correction-spec.md) — the 10 s undo contract, evidence rules
- [non-functional.md](../02-requirements/non-functional.md) — NFR-A11Y-*, NFR-I18N-*
- [device-matrix.md](../02-requirements/device-matrix.md) — LOW/MID devices and the OEM font-substitution matrix
- [security-privacy.md](../06-quality/security-privacy.md) — evidence retention that §3.4 depends on
