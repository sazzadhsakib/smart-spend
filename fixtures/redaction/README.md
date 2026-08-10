# fixtures/redaction — redaction fixture corpus

The corpus that proves nothing identifying leaves the backend for a vendor (NFR-PRIV-001, D-028,
security-privacy §5.3, eval-gates G-18; run as check #5 in `docs/07-ops/ci-pipeline.md`).

- **Floor: ≥35 fixtures** (ruling K-04 — the stricter of the two numbers that circulated). CI fails
  the build on **any** unmasked match.
- Fixtures are staff-generated bKash/Nagad/Rocket screenshot texts and receipt texts containing
  known-bad strings: MSISDNs (`(?:\+?880|0)1[3-9]\d{8}`), TrxIDs, card numbers, balance lines,
  personal names — in Western **and Bengali digits** (numeral normalisation runs before the
  patterns, glossary §6.1).
- Expected pipeline order per NFR-PRIV-001: normalize Bengali numerals → MSISDN mask → TrxID HMAC →
  card Luhn mask → balance drop → name placeholder.
- **No real user content, ever.** Staff-generated text only; no image media in the repo.

Blocked on: the redactor implementation (post-ADR-0003 worker) for the executable half; the corpus
texts themselves can be authored now.
