---
status: stub
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: release
---

# Release versioning

Version scheme, tagging, store submission and rollback for the mobile app. G7's artifact: both
platform builds submitted **from the same tagged commit** (D-001), rollback rehearsed, store
metadata matching the scope table (product-critic G7 checklist).

## Outline (to be written)

1. **Version scheme** — app semver + build number per platform; how doc versions, schema versions
   (`extraction-x.y.z`) and prompt versions relate to an app release.
2. **The release checklist** — G6 gates green, eval baseline pinned, store data-safety labels
   generated from the data inventory, permission strings match retention reality.
3. **Tagging** — one annotated tag per release; both store submissions reference it.
4. **Staged rollout** — stages, the halt criteria (NFR-OBS-006), and who flips them.
5. **Rollback** — app rollback vs server config rollback (prompt/threshold via `app_config`), and
   the rehearsal record G7 requires.

**Blocked on:** ADR-0003 (store/build tooling is stack-specific); nothing can ship before G5 exists.
