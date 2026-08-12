# SmartSpend AI — design system

A personal finance tracker for Bangladesh where **you never type a transaction**. You speak a spend
or photograph a receipt, dismiss, and it parses in the background.

## The rules this system encodes

1. **Calm, not alarming.** This is a ledger of someone's money. Red is reserved for exactly two
   things: a destructive confirmation, and a capture we failed to read. Being over budget is
   information — it uses review amber, not destructive rose.
2. **The ledger must never look more confident than the data is.** An unconfirmed amount cannot
   render identically to a confirmed one. It carries a dotted rule beneath it.
3. **Every AI-written value is distinguishable without colour.** Three redundant cues, always: the
   row edge stripe, a mandatory state glyph, and a screen-reader suffix. View any screen in
   greyscale — if two states become identical, a cue is missing.
4. **Errors are the app's fault, never the user's.** There is no error colour on form fields and no
   "you did this wrong" state anywhere. Manual entry accepts anything and normalises it.

## How to use it

- `styles.css` is **generated** from `design/tokens.json` in the repo. Do not edit it here.
- Every preview links `../styles.css` and uses only `var(--…)` values. A literal hex in a component
  is a bug.
- Sizes are sp/dp. Everything must survive 200% text and a long Bangla string.

## Where things live

| | |
|---|---|
| `foundations/` | Colour with measured contrast, the type scale in English and Bangla |
| `components/` | Transaction row (the most important one), capture, states, buttons, fields |
| `templates/` | Full screen compositions, named by their `SCR-` ID |

Product spec: `PRD.md`. Screen list and build order: `features-matrix.xlsx` → `Screens`.
Design process and tooling: `DESIGN.md`.
