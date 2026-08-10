---
status: stub
owner: founder
version: 0.1.1
updated: 2026-08-10
phase: 4-ux
---

# Copy deck

**STUB.** The full en + bn-BD string set is written in phase 4. Two sections are written out in full
below because they are **legal and regulatory commitments** rather than editorial preference, they are
short, and downstream documents already depend on them:

- **§1 Copy principles for AI mistakes** — the trust contract. Referenced by
  [review-correction-spec.md](../02-requirements/review-correction-spec.md) and by principle P4 in
  [design-system.md](./design-system.md).
- **§2 Banned-verb and banned-claim lexicon** — a machine-checkable list. It is the copy-lint input
  and the mitigation for R-012 (insight reads as regulated advice) and R-013 (store rejection).

Both sections are **normative and complete**. Everything else in this file is outline (§3).

**Authoring rules that apply to every string, including the ones below.**

- Bengali is **authored, not translated**. bn-BD below is a first draft and carries
  `status: needs-native-review`; no bn-BD string ships without a native BD reviewer's sign-off,
  and G4 does not pass on machine-translated Bengali.
- Strings live in `config/locales/*.json`, never in code. Changing copy is a config change.
- Permission strings are ≤140 characters and are a **legal commitment** — they must match the actual
  retention and upload behaviour in [security-privacy.md](../06-quality/security-privacy.md).
  If retention changes, the string changes in the same PR.
- Amounts render with Latin digits and the `৳` sign in both locales
  ([design-system.md §4.3](./design-system.md#43-numeric-rendering)).

---

## 1. Copy principles for AI mistakes

Nine rules. Each is enforceable at review; each has a wrong example so the failure is recognisable.

### 1.1 The app is wrong, never the user

There is no user-input error in this product. Manual entry accepts anything and normalises it. A
mis-heard amount is our mis-hearing. Use first person for the app's action.

| | |
|---|---|
| **Do** | "I read ৳1,250 — check?" |
| **Do** | "I heard *dedh hajar*. Is that ৳1,500?" |
| **Don't** | "You entered the wrong amount." |
| **Don't** | "Invalid amount." · "Please correct your input." · "Entry failed." |
| bn-BD *(draft)* | "৳1,250 পড়েছি — একটু দেখে নেবেন?" |

Corollary: the words *invalid*, *incorrect*, *error* and *failed* never attach to something the user
typed, said or photographed. They may attach to our upload, our parse or our network.

### 1.2 Always show the evidence, adjacent to the questioned field

A question about a value appears **next to the proof**, never on its own. Voice → the transcript with
the number highlighted. Image → the cropped region of the receipt around the amount. No evidence
means no question: if we cannot show why we think the amount is ৳1,250, we do not ask about ৳1,250 —
we route to manual entry instead.

Derived evidence (transcript, cropped amount region, extraction JSON) is retained for the life of the
entry precisely so a review card is never evidence-less. When the original media has aged out under
its retention setting, the derived evidence is still shown, with an explicit label:

| | |
|---|---|
| **Do** | "Original photo expired (you keep photos {{image_retention_days}} days). Here's what we read from it." |
| **Do** | "You keep recordings off — here's what we heard." |
| **Don't** | Silently showing a card with no evidence. |
| **Don't** | "Evidence unavailable." |

### 1.3 Always one tap to undo, and say so on the same surface

Every accept, every correction, every auto-commit that the user notices is reversible in one tap for
10 seconds in the snackbar, and reversible from the activity log for 30 days. The undo affordance is
in the same surface as the action — never in a menu, never behind a long-press.

| | |
|---|---|
| **Do** | "Saved to Food. **Undo**" |
| **Do** | "Changed to ৳1,050. **Undo**" |
| **Don't** | "Saved." (with no undo) |
| **Don't** | "Are you sure?" — a confirmation dialog is not a substitute for undo |
| bn-BD *(draft)* | "Food-এ সেভ হয়েছে। **ফিরিয়ে আনুন**" |

The 10-second window is a spec'd behaviour, not a design choice
([design-system.md §5.4](./design-system.md#54-motion)); reduce-motion never shortens it.

### 1.4 Never use a confident voice for a low-confidence value

Confidence is **computed, not model-reported**, and it is expressed as **language and grammar, never
as a percentage**. A user is never shown "87% confident". The voice changes with the routing decision:

| Routing | Voice | Pattern | Example |
|---|---|---|---|
| auto-commit | Declarative, no hedge, no question | `{amount} at {merchant}` | "৳1,250 at Shwapno" |
| provisional / high | Declarative **with the source named** | `I {heard\|read} {amount}` | "I read ৳1,250 from the receipt" |
| `needs_review` / medium | Question with the alternative offered | `Is this {a} or {b}?` | "Is this ৳1,250 or ৳1,050?" |
| `needs_review` / low | Question, no value asserted | `I couldn't tell — {field}?` | "I couldn't tell the amount — what was it?" |
| `stalled` / failed | Statement of fact plus the next action | `I couldn't {verb} this one. {action}?` | "I couldn't read this one. Type it?" |

Hedging words (*maybe*, *possibly*, *approximately*, *around*) are **banned on amounts** — they read
as a rounded figure rather than an uncertain one. Uncertainty is carried by the interrogative and by
the visual state (dotted rule + glyph), not by a modifier on the number.

### 1.5 Correcting one field never reopens the form

Copy must not imply a re-entry. The correction card names the single field in question.

| | |
|---|---|
| **Do** | "Amount — tap to change" |
| **Don't** | "Edit this entry" · "Review and re-enter the details" |

### 1.6 Failure copy names what *we* will do next

The user is never asked to fix our infrastructure, and is always told where their capture went.
Nothing is ever lost: capture persists locally regardless of network, quota or auth state.

| | |
|---|---|
| **Do** | "Saved on your phone. I'll read it when you're back online." |
| **Do** | "Still trying — 3 waiting to send." |
| **Do** | "I've tried this one 8 times. Want to type it in? Your recording is still here." |
| **Don't** | "Network error." · "Upload failed. Please try again." · "Check your connection." |
| bn-BD *(draft)* | "ফোনে সেভ হয়ে আছে। নেট ফিরলে পড়ে নেব।" |

### 1.7 Quota and cost copy states the fact, then the unlimited path

AI captures are quota'd; **manual entry never is**. Any message about a quota offers manual entry in
the same surface. Quota is enforced on parsing, never on capture — never tell a user they cannot
record.

| | |
|---|---|
| **Do** | "You've used your 30 AI captures this month. Typing them in is unlimited — and it's free." |
| **Don't** | "Limit reached. Upgrade to continue." (there is no paid tier in v1) |
| **Don't** | "You can't record any more this month." (false — capture always works) |

### 1.8 Corrections are thanked plainly, never rewarded or gamified

A correction is the user doing our job. Acknowledge it once, without praise, streaks, or "you're
helping train our AI!" — the latter is also a consent claim we cannot make without `improve_ai`.

| | |
|---|---|
| **Do** | "Got it. Next time I'll put Shwapno in Groceries." |
| **Don't** | "Thanks for the feedback! 🎉 You've corrected 12 entries." |
| **Don't** | "Your correction helps improve our AI." (unless `improve_ai` is granted — see [security-privacy.md](../06-quality/security-privacy.md)) |

### 1.9 A retraction is stated, not hidden

When a correction invalidates a downstream number (a category total, a budget bar, the weekly
summary), the change is labelled where the number lives.

| | |
|---|---|
| **Do** | "Updated after your correction" |
| **Don't** | Silently recomputing |

---

## 2. Banned-verb and banned-claim lexicon

Normative. Every entry applies to **en and bn-BD**, to UI strings, notifications, store listings,
onboarding, the weekly summary, and any model-generated framing sentence. `copy-lint` runs over
`config/locales/*.json` and the store-listing files in CI and **fails the build on a match**; the
advice-pattern classifier runs over any non-templated sentence at generation time.

### 2.A Banned — blames the user

| Banned | Why | Use instead |
|---|---|---|
| you entered / you typed / you said (in a fault context) | Violates §1.1 | "I read" / "I heard" |
| wrong, incorrect, invalid, mistake, mistaken | Fault language pointed at input | "Let's check this one" |
| failed to, couldn't be processed, rejected | Passive blame | "I couldn't read this one" |
| you forgot, you missed, you didn't | Nagging | "3 captures are waiting" |
| please correct, please fix, please re-enter | Commands the user to repair our output | "Tap to change" |
| bn-BD: ভুল, অবৈধ, ব্যর্থ, আপনি ভুল করেছেন | Same | "একটু দেখে নিন" |

### 2.B Banned — constitutes financial advice (regulatory, R-012)

We are not licensed and give no advice. Anything containing a number is templated from computed
aggregates; free-form text is a framing sentence only and must pass the classifier.

| Banned | Why |
|---|---|
| you should, we recommend, we suggest, we advise, our advice, best for you | Advisory voice |
| invest, investment, portfolio, return, yield, ROI | Investment advice |
| loan, borrow, credit, EMI, instalment plan, interest rate, সুদ, ঋণ, লোন, কিস্তি | Credit advice |
| insurance, premium, policy, বীমা | Insurance advice |
| savings plan, savings scheme, DPS, FDR, fund | Product advice |
| switch to, move your money to, open an account with, this provider, use {brand} | Steering + affiliate exposure |
| cut back, spend less, you're overspending, you can't afford, live within your means | Judgement dressed as advice |
| guaranteed, risk-free, safe bet, grow your money | Investment claim |
| bn-BD: আপনার উচিত, আমরা পরামর্শ দিচ্ছি, সবচেয়ে ভালো, বিনিয়োগ, মুনাফা | Same |

Allowed factual alternatives: "You're ৳2,300 over your Food budget." · "Food was 41% of last month."
· "Groceries: ৳8,400 in July." Numbers only from computed aggregates, never from a model.

### 2.C Banned — overstates certainty or capability

| Banned | Why | Use instead |
|---|---|---|
| automatically, automatic | Implies zero human check; the review queue exists | "I read it" / "saved" |
| always, never miss, never forget, every time | Absolute | "usually" is also banned — say nothing |
| 100%, perfectly, flawless, accurate, precise, নিখুঁত, শতভাগ | Accuracy claim | Say nothing about accuracy |
| detects, detected, recognises, understands, knows | Implies certainty | "read" (image) / "heard" (voice) |
| instantly, real-time, immediately (about parsing) | Parsing is queued and asynchronous | "when you're back online" |
| smart, intelligent, AI-powered (as a benefit claim) | Marketing adjective; also §1.8 | Describe the action |
| confidence: any numeric percentage shown to a user | §1.4 — confidence is language, never a number | The voice table in §1.4 |
| maybe, possibly, approximately, around, roughly (**on an amount**) | Reads as rounding, not uncertainty | Ask a question instead |

### 2.D Banned — factually false about this system

| Banned claim | Why it is false |
|---|---|
| "Never type again" | Manual entry is a first-class, unlimited P0 surface, and the fallback under every failure |
| "Your data never leaves your device" | Parsing is cloud-side by design (ADR-0002) |
| "Works offline" (unqualified) | Capture works offline; parsing does not. Always qualify: "Capture works offline" |
| "Deleted immediately" / "erased instantly" | Storage ≤24 h, DB ≤30 d, backup horizon 7 d. Publish those three numbers, never "instant" |
| "We don't collect your data" | We do, and we say what and for how long |
| "Bank-grade" / "military-grade" security or encryption | Meaningless and unverifiable |
| "End-to-end encrypted" | It is not — the parser must read the content |
| "We never share your data" | Redacted content goes to a named AI subprocessor under a DPA. Say that instead |
| "Free forever" / "always free" | v1 is free and invite-capped; monetisation is an open v1.1 decision |
| "Reads your SMS" / "connects to your bank" / "syncs your wallet" | We read no SMS, have no bank feed and no wallet API. Not now, not on the roadmap |
| "Unlimited AI captures" | 30/month, 20/day burst |
| Any accuracy or WER figure in user-facing copy | Gate metrics are internal; a published figure becomes a promise |

### 2.E Banned — trademark and naming (R-013, store rejection)

- **Never** use bKash, Nagad, Rocket or Upay logos, marks, colours, or brand typography anywhere in
  the product, the icon, screenshots, or the store listing.
- **Never** use an MFS name in a feature name, screen title, button label, or app-store subtitle
  ("bKash Tracker", "Nagad Import" — both banned).
- **Allowed:** plain-text description of the user's own file in body copy — "Share a bKash screenshot
  to SmartSpend" — with no mark, no logo, no colour reference.
- Never imply partnership, affiliation, integration or endorsement with any MFS, bank, or regulator.
- Never use a real bank or MFS screenshot in marketing material.

### 2.F Numeric-claim discipline

1. **Every number in user-facing copy is templated from a computed aggregate.** A model never
   produces a digit that reaches a user. Free-form model text is limited to one framing sentence
   containing no numerals, and it passes the advice classifier before display.
2. Amounts are `bigint` minor units formatted at the boundary — never string-concatenated, never
   rounded in copy.
3. Budget and total figures **exclude unconfirmed entries**, and copy must not imply otherwise.
   Any figure that includes provisional rows says so: "including 2 entries you haven't checked."
4. Dates render in the user's local timezone from the stored offset; relative dates ("yesterday") are
   computed from `occurred_local_date`, never from device time at render.

---

## 3. Outline — to be written

Everything below is outline only.

| § | Section | Contents |
|---|---|---|
| 3.1 | String table format | `key · en · bn-BD · max chars · screen (SCR-) · notes · status` in `config/locales/*.json` |
| 3.2 | Permission strings | Mic and camera, en + bn-BD, ≤140 chars, `{{ai_region}}` kept out of the store string. Verbatim source in [security-privacy.md](../06-quality/security-privacy.md) |
| 3.3 | Pre-permission cards | Four lines each: what is recorded · where it goes · how long it is kept · how to turn cloud AI off. Sequencing: mic on mic tap, camera on receipt tap, notifications on day 7 |
| 3.4 | Consent and disclosure | `cloud_ai`, `improve_ai`, `analytics`. Layered: inline note → "what's sent" expander → full disclosure on first review screen → settings toggle. No modal, no scroll-to-accept |
| 3.5 | Retention toggle copy | Audio 7 d / 30 d / Off; images 30 d / 180 d / Off. Off-state copy: "You'll still see what we heard, just not hear it back." |
| 3.6 | Capture surface strings | Armed, recording, auto-stop, discarded-too-short, saved, blur/framing gate |
| 3.7 | Review queue and correction card | Per §1 voice table; batch accept; stalled item as prefilled draft; evidence-expired labels |
| 3.8 | Failure, offline and retry | Per §1.6. Pending count, backoff, stalled at 8 server-acked failures |
| 3.9 | Quota and cost | Per §1.7. 70%-of-cap banner, hard cutoff to manual entry |
| 3.10 | Ledger, budget, weekly summary | Fully templated; §2.F applies to every figure |
| 3.11 | Onboarding and account | First 60 seconds, anonymous start, the account offer framed as "so you don't lose this", phone OTP |
| 3.12 | Export, deletion, incident | The three published deletion numbers; DSAR timelines; incident notice template lives in [07-ops](../07-ops/incident-notice-template.md) |
| 3.13 | Notifications | No amounts, merchants, balances or dates in any preview or lock-screen notification |
| 3.14 | Disclaimer | One at onboarding, one in settings. Not on every card |
| 3.15 | Copy-lint spec | The §2 lexicon as a regex/token list, its CI job, and its bn-BD equivalents |
| 3.16 | Bengali register guide | Formality level, code-switching policy (Banglish is accepted as *input*, never used in *output*), numeral policy, term glossary |

## 4. Related documents

- [design-system.md](./design-system.md) — P4 ("errors are the app's fault"), the provisional-value rendering contract
- [screens.md](./screens.md) — where each string lives
- [review-correction-spec.md](../02-requirements/review-correction-spec.md) — the 10 s undo and evidence contracts
- [security-privacy.md](../06-quality/security-privacy.md) — retention numbers the permission strings commit to
- [positioning.md](../01-product/positioning.md) — claims we will not make
- [risk-register.md](../01-product/risk-register.md) — R-012, R-013
