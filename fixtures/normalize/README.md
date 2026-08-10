# fixtures/normalize — deterministic Bangla amount-normalizer fixtures

`bn-amounts.csv` seeds the fixture corpus for the N1–N7 normalizer (owner:
`docs/04-architecture/ai-pipeline.md` §6; lexicon source: `docs/02-requirements/glossary.md` §6).

- Columns: `input` (utterance as transcribed), `expected_minor` (BDT **minor units** — poisa,
  exponent 2), `rule` (the N1–N7 families exercised), `notes`.
- **Target: ≥120 rows, 100% passing in PR CI** (glossary §6.11, D-010, eval-gates G-20; run as
  check #4 in `docs/07-ops/ci-pipeline.md`). The 14 seed rows here cover sho/hajar/lakh, shaŗe,
  deŗ, aŗai, poune, Bengali numerals and code-switched forms; every row of glossary §6.7–§6.10 must
  be covered before the floor is met.
- Non-deterministic outcomes (digit-sequence candidates, ascending chains) belong in a separate
  routes-to-review fixture set, not in this file — every row here must have exactly one correct
  `expected_minor`.
