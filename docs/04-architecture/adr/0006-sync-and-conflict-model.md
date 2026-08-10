---
status: draft
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 3-architecture
---

# ADR-0006 — Sync and conflict model

| | |
|---|---|
| **Status** | **Proposed** |
| Deciders | founder |
| Related | [ADR-0002](./0002-hybrid-offline-capture.md), [ADR-0007](./0007-local-store-engine.md), [`../sync-protocol.md`](../sync-protocol.md) |

## Context

Offline-first capture plus cloud parsing means the same row is written by two independent actors:
the **user**, correcting a value in the review queue — possibly offline, possibly on a second
device — and the **parse worker**, writing or re-writing model output, possibly under a newer prompt
version.

Those writes will race. The specific race that matters:

> A user corrects an amount from ৳455 to ৳520 while offline. Overnight, a re-parse under a new prompt
> version writes ৳459 to the same row. The user reconnects.

Any protocol that lets the model's value survive has destroyed the most valuable data the product
produces — a human correction — and has done it silently. Any protocol that resolves this by clock
comparison is trusting a device clock in a market where device clocks are routinely wrong.

Additional constraints: sync must work over ~50 kbps with 5% loss; a device may be dormant for
months; two devices per account must be supported; and money-critical semantics may not be delegated
to a library whose failure modes we would discover in production.

## Options considered

| Option | For | Against |
|---|---|---|
| **Row-level last-write-wins on a timestamp** | Trivial | Trusts client clocks; loses a whole row's worth of edits when two devices touch different fields; loses the user's correction to a later model write. Wrong on all three counts |
| **Server-authoritative, client always yields** | Simple, no conflicts by definition | An offline correction is discarded whenever anything else touched the row. Turns the review queue — the product's differentiator — into a lottery |
| **CRDT (Automerge / Yjs)** | Principled convergence, no conflict UI needed | Enormous machinery for a domain of scalar fields; opaque merge semantics for money; large payloads on metered 2G; and "converged" is not the same as "the user's number won" — a CRDT would happily converge on the model's value |
| **Managed sync engine (PowerSync, ElectricSQL, WatermelonDB)** | Much less code | The merge policy is theirs, not ours, and the policy *is* the product decision here. Adds a vendor to the most correctness-critical path. Rejected on ownership, not quality |
| **`rev` + `field_rev` field-level merge with source precedence** | Non-overlapping edits never conflict; user beats model by rule rather than by timing; no client clock involved; explicit 409 contract with server values for anything refused | Hand-rolled; requires per-field version and per-field source tracking; a real conflict UI for the same-field case |

## Decision

**`rev` + `field_rev` field-level merge, with user-source precedence over model-source, arbitrated by
the server, which never blind-clobbers.**

Per-field acceptance:

```
accept(f) :=  incoming.base_field_rev[f] >= stored.field_rev[f]
           OR ( incoming.source = 'user' AND stored.source[f] = 'model' )
```

with the symmetric write-path rule: **a model-source write to a field whose stored source is `user`
is dropped**, logged for attribution, and does not bump `rev`.

Supporting decisions:

1. `rev` and `field_rev` are **server-assigned**; `updated_at` is server `now()`. Client clocks are
   carried as `client_updated_at` for audit and display only, and are used for nothing that affects
   an outcome.
2. Push is a **Postgres function** (`sync_push`) invoked via RPC, because PostgREST cannot express
   conditional per-field merge — as table writes this degrades to row-level LWW.
3. **HTTP 409 carries the server's values for every rejected field, and accepted fields are still
   committed.** A 409 is information, not a rollback.
4. Pull uses a compound `(updated_at, id)` cursor. `updated_at` alone is not unique, and a page
   boundary inside a run of equal timestamps skips or repeats rows.
5. Tombstones are returned by pull and retained 180 days; a device beyond that is forced into a full
   resync via `410 resync_required`.
6. A same-field user-vs-user conflict raises a **one-tap resolution card**; the default with no action
   is the server value, and the losing value is retained in `audit_log` for 30 days. No automatic
   re-push — that would produce an edit war between two devices.

## Consequences

**Positive**

- The correction loop is safe by construction: a user edit cannot be overwritten by a model, ever,
  across any number of future prompt versions and model swaps.
- Non-overlapping concurrent edits merge silently, so the multi-device case is mostly invisible.
- No dependence on device clocks.
- The merge rule is 12 lines of SQL and can be unit-tested exhaustively.

**Negative / accepted**

- Per-field version and per-field source must be maintained on every write path, including the
  worker's. A write path that forgets to stamp source is a silent correctness bug — covered by test
  `TC-SYN-user-beats-model`.
- `field_rev` is `jsonb` and grows with the field count; negligible at this schema size, but it is a
  per-row cost.
- The 409-with-partial-commit contract is unusual and will be mis-implemented by anyone who assumes
  409 means "nothing happened". Called out explicitly in the protocol doc.
- A conflict UI must exist, be localised, and be ≤2 taps.

**Neutral**

- The same merge rule covers the model-vs-model case (later attempt wins by `field_rev`) with no
  special handling.

## Evidence needed

| # | Evidence | When |
|---|---|---|
| E1 | The §8.1 worked timeline reproduces exactly in an integration test, including the later re-parse being dropped | M1 |
| E2 | 409 round-trip: same-field edits from two devices produce one conflict card, sibling field committed | M2 |
| E3 | Cursor pagination across 600 rows sharing one `updated_at`: no skips, no repeats | M1 |
| E4 | Full network matrix E2E: offline, 50 kbps / 800 ms / 5% loss, mid-upload kill, connectivity flap, expired JWT | M1 exit |
| E5 | `sync_push` p95 under a 200-op batch at 10k transactions per user | M2 |
