---
status: stub
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: architecture
---

# Cost model

**This file is the sole owner of every COGS number in the repository.** Per doc-lifecycle §5
(anti-drift), a cost figure written anywhere else is a copy defect: other docs link here, never
restate. The gates and decisions that read this file: eval-gates G-25/G-26 (cost gates), D-025
(≤$0.012/capture hard block, ≤$0.006 target), D-007/D-024 (invite-cap exposure ceiling), A-012, and
NFR-COST-001/002/006. Until SPK-3 produces measured numbers and Q-002 settles the STT billing unit,
every derived total in this file is a marker, not a commitment. The working arithmetic lives in
[ai-pipeline.md §10](../04-architecture/ai-pipeline.md) as *planning* material; this file is where
figures become citable once they are measured or sourced.

## Outline (to be written)

1. **Inputs** — one row per priced unit, each priced only from
   [pricing-snapshot.md](./pricing-snapshot.md) (dated, sourced) or marked `<TBD-Q-002>` /
   `<TBD-SPK-3>`.
2. **Variable COGS per capture** — STT line (both billing regimes until Q-002 closes), Tier A LLM,
   Tier B escalation increment, vision tokens, storage + egress, retry overhead. p50 and p95.
3. **Monthly cost per active user** — capture mix × quota (D-024); reconciliation method against
   vendor invoices (NFR-COST-001).
4. **Fixed monthly floor** — platform, worker, observability. `<TBD-SPK-3>`.
5. **Exposure ceiling** — worst case at the 5,000-user cap and the 30/month quota (D-007, D-024).
6. **Sensitivity and levers** — STT billing unit, prompt caching, escalation rate, batch API.
7. **Degraded paths** — defer-not-degrade ladder (owned by ai-pipeline §10.5; linked, not restated).
8. **Nightly eval cost line** — 180 holdout items × per-item cost (eval-gates §6).

**Blocked on:** SPK-3 (measured $/capture p50+p95) and Q-002 (STT billing unit). No committed number
can exist in this file before both resolve.
