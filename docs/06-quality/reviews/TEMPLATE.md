# Reviewer verdict template

Copy to `docs/06-quality/reviews/<YYYY-MM-DD>-<gate>.md`. The **main session** writes this file
from the reviewer agent's output — reviewer agents are read-only and never create it themselves
(doc-lifecycle §6). The YAML header below is the machine-parseable verdict schema exactly as the
`.claude/agents/*` reviewer prompts specify (see `product-critic.md` §4); the header comes first,
verbatim from the reviewer, then any preserved prose.

```yaml
verdict: FAIL                       # PASS | PASS-WITH-CONDITIONS | FAIL
reviewer: <agent-name>              # e.g. product-critic, requirements-auditor
gate: G1                            # the gate this run guards
scope:                              # every doc actually read, with its frontmatter version
  - docs/<path>/<file>.md@<version>
findings:                           # most severe first; blocker > major > minor
  - id: XX-001                      # reviewer prefix (PC/RA/AR/AE/SP/UX/IL/CO/AX) + sequence
    severity: blocker               # blocker | major | minor
    at: "docs/<path>/<file>.md#<anchor>"   # file#anchor, always
    defect: "<what is wrong, one sentence>"
    fix: "<an action a writer could execute today>"
    ids: []                         # affected FR-/NFR-/A-/R-/D-/Q-/ADR- IDs, [] if none
conditions: []                      # non-empty iff verdict is PASS-WITH-CONDITIONS; each names the finding and when it is fixed
no_blocker_because: null            # required ONLY when findings is empty: one sentence on what was checked and why it held
```

Verdict rules (from the agent prompts): any `blocker` ⇒ `FAIL`. Only `major`/`minor` ⇒
`PASS-WITH-CONDITIONS`, with every item named in `conditions` and copied into `session/STATE.md`
open loops. Nothing above `minor` and nothing outstanding ⇒ `PASS`.

## Objection preserved (unresolved)

<Only present when the two-FAIL stop rule fired (doc-lifecycle §7): the reviewer's objection,
verbatim, plus the D-nnn that records the founder's ruling. Delete this section otherwise.>
