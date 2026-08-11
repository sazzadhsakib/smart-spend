---
status: draft
owner: founder
version: 0.2.0
updated: 2026-08-11
phase: all
---

# Open questions (`Q-nnn`)

Everything that is genuinely undecided, with the thing it is blocking named explicitly. A question
without a `blocks:` field is not a question, it is a musing — delete it or answer it.

**Lifecycle.** A `Q-nnn` is opened when a doc needs a number or a choice that does not exist yet, or
when a reviewer FAIL produces a blocker (see
[doc-lifecycle §7](./doc-lifecycle.md#7-the-review-loop-failed-gates-and-the-two-fail-rule)). It is
closed by writing a `D-nnn` in [decision-log.md](./decision-log.md) and setting `status: answered`
with a link to that decision. Questions are never deleted.

**TBD markers.** Any invented number is a defect. Where a value must come from a spike, an
experiment or a vendor quote, docs carry a TBD marker instead. **The canonical marker format is
zero-padded and hyphenated: `<TBD-Q-002>`, `<TBD-SPK-4>`** (K-18; also stated in `CLAUDE.md`). No
other spelling is valid — not short-form, not un-padded. Every such marker must resolve to an entry
here; question IDs are always the zero-padded `Q-002` form.

**Status values:** `open` (no recommendation yet) · `recommended` (a recommendation is on the table,
awaiting the founder) · `deferred` (deliberately not answered yet, with a named trigger) ·
`answered` (closed by a `D-nnn`).

## Summary

| ID | Question | Blocks | Owner | Decide by | Status |
|---|---|---|---|---|---|
| Q-001 | Which mobile stack? | ADR-0003 · G3 · `apps/mobile/` scaffold · every per-OS AC | founder | 2026-08-24 | recommended |
| Q-002 | STT billing: per-second or per-minute minimum? | `07-ops/cost-model.md` · NFR-COST-001 · D-025 target | founder | 2026-09-15 | recommended |
| Q-003 | Data-residency posture under BD data protection law | ADR-0008 · `06-quality/security-privacy.md` · G3 | founder | 2026-08-31 (interim) · 2026-11-01 (counsel) | recommended |
| Q-004 | Beta invite ramp inside the 5,000 cap | `01-product/roadmap.md` M3 · cost exposure model | founder | 2026-11-15 | recommended |
| Q-005 | Golden-set funding: GS-v1 only, or fund GS-BD-1 now? | `06-quality/golden-set.md` · G1.5 labelling start | founder | 2026-08-20 | recommended |
| Q-006 | Who annotates the golden set? | `06-quality/golden-set.md` κ gates · G6 accuracy gates | founder | 2026-08-20 | recommended |
| Q-007 | v1.1 monetization rail | ADR-0010 · nothing in v1 | founder | beta + 30 d (~2027-01-30) | deferred |
| Q-008 | Which ASR provider wins the bake-off? | ADR-0004 · `04-architecture/ai-pipeline.md` · cost model STT line | founder (evidence: SPK-1) | 2026-09-15 | open |
| Q-009 | BD SMS aggregator and per-OTP cost | `02-requirements/auth-onboarding.md` cost line · cost model · D-031 | founder | 2026-10-15 | open |
| **EXP-02** | Do bKash / Nagad / Rocket set `FLAG_SECURE`? | All wallet-screenshot work · SPK-2 corpus · G1.5 exit | founder | **2026-08-17** | **open — blocking** |

---

## Q-001 — Which mobile stack?

- **Question:** which stack does the app ship on, given that both iOS and Android are in v1 (D-001)
  and the capture surfaces are native under every option?
- **Options:**
  1. React Native + Expo, with native capture modules in Kotlin/Swift.
  2. Flutter, with native capture modules in Kotlin/Swift.
  3. Native twice (Kotlin + Swift), no shared UI layer.
- **Recommendation:** run the 2-day spike as written and close on evidence, not preference. Adopt a
  cross-platform stack only if, on the LOW device (2 GB / Android 11), it meets the D-016 metrics —
  cold launch → capture armed ≤2.5 s p90, tap → durable local write ≤150 ms p95 — **and** the queue
  survives a reboot and an aggressive OEM battery policy on MIUI. If it does not, native twice, and
  the cost of that is real given D-001. Note that the native capture-surface cost is identical under
  all three options and is therefore **not** a differentiator.
- **Owner:** founder. **Evidence:** SPK-4 (cold launch → armed) and SPK-5 (queue drain on 2G).
- **Decide by:** 2026-08-24.
- **Blocks:** ADR-0003 (OPEN) · gate **G3** cannot pass with it open · `apps/mobile/` may not be
  created · every per-OS acceptance criterion stays stack-neutral until it closes · `code_anchors:`
  stays empty in every doc's frontmatter.
- **Status:** recommended.

## Q-002 — STT billing: per-second or per-minute minimum?

- **Question:** will an ASR vendor bill per second of audio, or does a 1-minute minimum apply per
  request? Captures are short — typically well under 15 seconds — so a per-minute minimum multiplies
  the STT line several-fold.
- **Options:**
  1. Negotiate per-second billing as a procurement requirement.
  2. Accept a per-minute minimum and re-plan the cost model around it.
  3. Self-host Whisper-large-v3 and pay for compute rather than per request.
- **Recommendation:** make per-second billing a **procurement requirement**, not a preference. This
  line is roughly 45% of variable COGS. If no vendor grants it, the answer is self-hosting, **not**
  raising the price — v1 has no price (D-007), so a cost overrun has nowhere to go.
- **Owner:** founder (vendor contact directly).
- **Decide by:** 2026-09-15, together with Q-008.
- **Blocks:** `07-ops/cost-model.md` cannot state a per-capture number · the NFR-COST row stays
  `<TBD-Q-002>` · the ≤$0.006 target in D-025 cannot be committed to · G1.5 cannot exit while an NFR
  still carries a TBD marker.
- **Status:** recommended.

## Q-003 — Data-residency posture under BD data protection law

- **Question:** where does user data live, given a Bangladeshi data protection act expected to reach
  enforcement around mid-2027 with a possible localisation requirement?
- **Options:**
  1. Singapore now, region held as a config token, full exportable-copy path built early.
  2. India (`asia-south1`) now — closer, but a different jurisdiction with its own posture.
  3. Wait for local counsel before choosing.
- **Recommendation:** Singapore now, with the region stored as a **config token** rather than a
  hardcoded endpoint, and a complete export path built in M2 so a migration is an operation rather
  than a rewrite. Commission Bangladeshi counsel by 2026-11-01 — before enforcement, after the
  product exists.
- **Owner:** founder. **Evidence needed:** written counsel opinion on localisation and cross-border
  transfer.
- **Decide by:** 2026-08-31 for the interim posture (G3 needs it); 2026-11-01 for the counselled
  position.
- **Blocks:** ADR-0008 (media residency and retention) · the residency section of
  `06-quality/security-privacy.md` · gate **G3** · the Play Data Safety and iOS privacy-manifest
  entries at **G7**.
- **Status:** recommended.

## Q-004 — Beta invite ramp inside the 5,000 cap

- **Question:** the cap is settled at 5,000 (D-007). How are invites released — all at once, or in
  waves?
- **Options:**
  1. Release all 5,000 invites at launch.
  2. Waves: 200 → 1,000 → 5,000, each gated on the previous wave's correction rate and COGS.
  3. Start at 500 and hold, expanding only if the review-correction loop stays observable.
- **Recommendation:** waves. The cap bounds AI spend, but it does not bound the founder's ability to
  read every correction — and the correction stream is the primary product signal during M3. Gate
  each wave on measured correction rate and measured COGS from the previous one.
- **Owner:** founder.
- **Decide by:** 2026-11-15 (M2 exit, before invites are issued).
- **Blocks:** `01-product/roadmap.md` M3 exit criteria (activated-user counts depend on the ramp) ·
  the cost-exposure scenario in `07-ops/cost-model.md`.
- **Status:** recommended. The **cap** is settled; only the ramp is open.

## Q-005 — Golden-set funding

- **Question:** fund GS-v1 (600 items, ~$400 plus local recording costs) only, or also fund the
  larger 1,000-utterance BD voice set now?
- **Options:**
  1. GS-v1 only at M1; decide on the larger set after beta.
  2. Fund both now.
- **Recommendation:** GS-v1 only. The larger set's value depends entirely on its strata matching the
  real modality mix, and that mix is a guess until beta traffic measures it. Funding it now buys
  1,000 items sampled from an assumption.
- **Owner:** founder.
- **Decide by:** 2026-08-20 — labelling has to start early enough to finish inside M1.
- **Blocks:** `06-quality/golden-set.md` cannot state its final size · G1.5 labelling cannot start ·
  every accuracy gate at G6 is measured against this set.
- **Status:** recommended.

## Q-006 — Who annotates the golden set?

- **Question:** who produces the labels, given that the amount-precision gate is 99% and the set
  needs an inter-annotator agreement statistic?
- **Options:**
  1. Founder labels solo, with blind re-labelling of a subset for intra-rater agreement.
  2. Two paid annotators (~80 h, ~$400 at BD rates) with κ measured between them.
  3. An annotation agency.
- **Recommendation:** two paid annotators. Solo labelling cannot produce a κ, and it makes the
  labeller's systematic errors invisible — they simply become the target. At Bangladeshi rates the
  cost difference is small enough that solo labelling has no remaining argument. An agency adds
  overhead and a consent chain for user media that we do not want at this size.
- **Owner:** founder (recruiting and consent paperwork).
- **Decide by:** 2026-08-20, with Q-005.
- **Blocks:** the κ ≥0.95 amount / ≥0.85 category bars in `06-quality/golden-set.md` ·
  the sealed-holdout construction · therefore every G6 accuracy gate.
- **Status:** recommended.

## Q-007 — v1.1 monetization rail

- **Question:** if and when the product charges, does payment run through a local web checkout, the
  platform billing rails, or both?
- **Options:**
  1. Web checkout (a BD payment gateway such as SSLCommerz) as primary.
  2. Platform billing (Play Billing / StoreKit) as primary.
  3. Both, web-primary with in-app as secondary.
- **Recommendation:** decide on **measured** COGS at beta + 30 days, not before. Web-primary is the
  likely answer on fee structure alone, but store anti-steering rules constrain how it can be
  presented, and that analysis is worthless until there is a price. **Build neither in M1** — D-007
  removes all billing code from v1.
- **Owner:** founder.
- **Decide by:** beta + 30 days (~2027-01-30).
- **Blocks:** ADR-0010 only. **Nothing in v1 is blocked by this** — that is deliberate.
- **Status:** deferred. **Trigger to re-open:** 30 days of beta traffic with measured COGS per
  active user.

## Q-008 — Which ASR provider wins the bake-off?

- **Question:** which speech-to-text provider handles code-switched Bangla/English recorded in
  market noise well enough to be the canonical path (D-023)?
- **Options:** ElevenLabs Scribe v2 · Google STT v2 Chirp (`asia-south1`) · Gemini native audio ·
  self-hosted Whisper-large-v3. Deepgram is excluded — no confirmed Bangla.
- **Recommendation:** none yet, by design. Decide on SPK-1: word error rate and, more importantly,
  **amount-token accuracy** on ≥50 real recordings of which ≥25 are cash purchases, across at least
  two providers. Vendor benchmarks on read-aloud corpora are not evidence for this distribution.
  Whichever wins, a named failover must be a second provider, not a retry against the first.
- **Owner:** founder. **Evidence:** SPK-1.
- **Decide by:** 2026-09-15.
- **Blocks:** ADR-0004 · the provider matrix in `04-architecture/ai-pipeline.md` · the STT line in
  `07-ops/cost-model.md` (interacts with Q-002) · G3.
- **Status:** open.

## Q-009 — BD SMS aggregator and per-OTP cost

- **Question:** which local SMS aggregator delivers the phone-OTP conversion (D-031), and what does
  one verified user cost in SMS?
- **Options:** a BD-local aggregator with direct operator routes · an international provider with BD
  termination · no phone verification at all in v1.
- **Recommendation:** none yet — this needs two or three quotes. Note that the cost is only paid at
  **conversion**, not at first launch, which is precisely why anonymous sign-in comes first. Dropping
  phone verification entirely is on the list because it is a real option if per-OTP cost is
  disproportionate at this scale, but it weakens account recovery.
- **Owner:** founder.
- **Decide by:** 2026-10-15 (before the M2 auth work).
- **Blocks:** the cost line in `02-requirements/auth-onboarding.md` · the fixed-cost section of
  `07-ops/cost-model.md` · delivery-rate assumptions in the onboarding funnel.
- **Status:** open.

---

## Q-010 — Is `counterparty_ref` the raw TrxID or a peppered HMAC of it?

- **Question:** the re-share dedupe triple `(user_id, wallet_slug, counterparty_ref)` is agreed
  (K-07). What that column *stores* is not. [data-dictionary.md](../03-domain/data-dictionary.md)
  says "the MFS TrxID, stored upper-cased and trimmed by trigger" — the raw value.
  [sync-protocol.md](../04-architecture/sync-protocol.md) §11.2 said it is the HMAC produced by
  redaction step R3 "so the key works without storing the raw TrxID", and
  [security-privacy.md](../06-quality/security-privacy.md) §C5 lists a `dedupe_pepper` secret whose
  only stated purpose is this index. Two of the three documents imply a hash; the DDL implies plain
  text. Found while applying seam-audit residual 6, which covered only the *column naming*.
- **Options:** **(a)** store the TrxID upper-cased, and treat `dedupe_pepper` as applying only to
  the vendor-bound payload · **(b)** store `hmac_sha256(dedupe_pepper, trxid)`, drop "upper-cased
  and trimmed" from the data dictionary, and re-word the column description · **(c)** store both —
  raw for user-facing evidence display, HMAC for the index.
- **Recommendation:** none recorded — this is a privacy/data-model call, not an editorial one.
  Note that (b) makes the TrxID unreadable in the user's own export and in review-screen evidence,
  which is a UX cost; (a) persists a value that R3 was written to keep away from vendors, which is
  only safe because it never leaves our own RLS-protected tables. R3's redaction of vendor payloads
  is unaffected either way — this question is strictly about what our own row holds.
- **Owner:** founder, with security-privacy-reviewer at G3.
- **Decide by:** before the `transaction` table migration is written in M1 — the column is declared
  *immutable*, so this cannot be changed after data exists without a backfill.
- **Blocks:** the `counterparty_ref` DDL in `03-domain/data-dictionary.md` · the `dedupe_pepper`
  rows in `06-quality/security-privacy.md` §198 and `06-quality/golden-set.md` §621 · the evidence
  panel's TrxID display in the review screen.
- **Status:** open.

---

## Blocking experiments

An experiment differs from a question: it is answered by doing something on a real device, not by
deciding. It is listed here because a gate is waiting on it.

### EXP-02 — Do bKash, Nagad and Rocket set `FLAG_SECURE`?

- **Question:** do the bKash, Nagad and Rocket Android apps set `FLAG_SECURE` on their transaction
  confirmation screens, which would make screenshots impossible?
- **Method:** one hour on a real Android device. Install current versions of all three apps, reach a
  transaction confirmation screen in each, attempt a screenshot, and record the result per app per
  screen — send-money confirmation, cash-out confirmation, and transaction-history detail. Record app
  version numbers; the answer can change with any release.
- **Options / outcomes:**
  1. **Screenshots work on all three** — the wallet-screenshot path proceeds as planned.
  2. **Blocked on some** — re-stratify the SPK-2 corpus toward the apps that allow it, and route the
     rest through the fallback.
  3. **Blocked on all three** — the fallback becomes the primary wallet path.
- **Consequence if it fails:** roughly **20–25% of the expected capture-modality mix disappears**
  overnight, and the entire wallet-template extraction investment is stranded. The fallback is to
  screenshot the **confirmation SMS in the default SMS app**, which is not `FLAG_SECURE`-protected.
  That path has the *same parsing grammar* — amount, wallet, TrxID, counterparty, timestamp — so
  template work is re-pointed rather than rewritten, and the SPK-2 corpus is re-stratified toward SMS
  screenshots. What does change: the capture flow gains a step (open Messages, screenshot, share),
  the share-sheet target carries more of the load, and the modality-mix assumption in
  `01-product/assumptions.md` must be re-baselined. **This is a re-plan, not a product failure — but
  it must be known before any template work starts, not after.**
- **Owner:** founder.
- **Decide by:** **2026-08-17.** This is the earliest-dated item in the register.
- **Blocks:** all MFS wallet-screenshot template work · the SPK-2 corpus composition · the
  wallet-path acceptance criteria in `02-requirements/capture-spec.md` · **gate G1.5 cannot exit
  while this is unresolved.**
- **Status:** **open — blocking.**

Non-blocking experiments (on-device ASR cost, on-device deskew gain) live in
`01-product/assumptions.md` with their falsifiers. They are explicitly barred from gating a release:
see D-023 and D-039.

---

## Change Log

```
2026-08-10 | doc created at 0.1.0 | seeded Q-001..Q-009 and the EXP-02 blocking experiment | D-041
2026-08-10 | 0.1.1 | canonical TBD marker format stated (<TBD-Q-002> / <TBD-SPK-4>, zero-padded, hyphenated) and markers normalized | K-18, seam-audit defect 31
2026-08-11 | 0.2.0 | added Q-010 — counterparty_ref raw TrxID vs peppered HMAC; surfaced while applying seam-audit residual 6 | seam-audit residual 6
```
