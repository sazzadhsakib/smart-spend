# SmartSpend AI — design system

A personal finance tracker for Bangladesh where **you never type a transaction**. You speak a spend
or photograph a receipt, dismiss, and it parses in the background. The dashboard is table stakes;
the capture button is the product.

## The rules this system encodes

1. **Calm, not alarming.** This is a ledger of someone's money. Destructive rose has exactly two
   permitted meanings — a discard confirmation, and a capture we failed to read. Being over budget
   uses review amber. Recording uses the accent. Every extra red costs the two that must land.
2. **The ledger must never look more confident than the data is.** An unconfirmed amount cannot
   render identically to a confirmed one. It carries a **solid** hairline baseline in the review
   colour — not dotted, because a dotted rule reads as a spelling error.
3. **Every AI-written value is distinguishable without colour.** Redundant cues, always: the
   baseline, a lowercase state word, and a screen-reader suffix. Several previews carry a greyscale
   frame for exactly this check — if two states become identical there, a cue is missing.
4. **Errors are the app's fault, never the user's.** No error colour on form fields, no "you did
   this wrong" state anywhere, and no dead end: every failure hands over a working alternative.
   Manual entry accepts Bengali numerals, stray spacing and a typed currency mark, silently.
5. **Surface lightness never encodes state.** The ramp spans 1.26:1 end to end and adjacent steps
   are 1.03–1.10:1 — enough to lift a sheet off the page, nowhere near enough to say "selected".

## How to use it

- `styles.css` is **generated** from `design/tokens.json` in the repo. Do not edit it here.
- Every preview links `../styles.css` and uses only `var(--…)` values. A literal hex in a component
  is a bug, and `npm run design:check` fails the build on one.
- Sizes are sp/dp. Everything must survive 200% text and a long Bangla string.
- `npm run design` rebuilds both outputs and runs the checks: undefined classes, literal colours,
  nested buttons, missing `@dsCard` markers, and the type sheet's printed values against the tokens.

## Where things live

| | |
|---|---|
| `foundations/color` | Every token with its **measured** contrast ratio |
| `foundations/type` | 11 steps, English and Bangla, at 100% and 200% |
| `foundations/layout` | Spacing, radius, the surface ramp with measured steps, touch targets |
| `foundations/icons` | The five mandatory state glyphs and the app set |
| `components/` | Transaction row (start here — it is most of the product), spend trend, capture, states, buttons, forms, sheets, budget meter, navigation |
| `templates/` | Full screen compositions, named by their `SCR-` ID |

M1 screens: first run (SCR-1) · capture voice (SCR-2) · capture camera (SCR-3) · permission primer
(SCR-4) · ledger (SCR-5). Row states (SCR-6) is the transaction-row component, not a separate
screen. M2 and M3 screens are deliberately not designed yet — they will change once M1 has been
used on a phone.

Product spec: `PRD.md`. Screen list and build order: `features-matrix.xlsx` → `Screens`.
Design process and tooling: `DESIGN.md`.
