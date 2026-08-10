---
status: stub
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 3-architecture
---

# API contracts

**Stub.** Nothing below the outline is written yet.

## Purpose

This document is the wire-level contract for every server surface the device talks to: the five Edge
Functions (`capture-intake`, `sync-push`, `mint-signed-url`, `push-register`, `account-delete`) and
the two Postgres RPCs (`sync_push`, `sync_pull`). Each surface gets an `API-nnn` identifier, a
request and response schema, an exhaustive error-code table, idempotency semantics, rate limits and
auth requirements — so that a client implementation can be written against this file alone, and so
that a contract test can be generated from it. It exists separately from
[`architecture.md`](./architecture.md) because that document explains *why* the boundaries fall where
they do, while this one is the frozen detail that changes on a different cadence and must be
versioned against shipped clients. The behaviours are already specified in prose in
[`architecture.md`](./architecture.md) §3 and §5.4 and in
[`sync-protocol.md`](./sync-protocol.md) §5–§6; this file turns them into schemas.

## Section outline

1. **Conventions** — versioning, `X-Request-Id` propagation, idempotency keys, auth headers,
   pagination, timestamp and money encoding (`bigint` minor units + ISO-4217), error envelope.
2. **API-001 `capture-intake`** — request, response, idempotency on `capture_id`, the
   transactional enqueue guarantee, error codes.
3. **API-002 `sync-push`** — batch shape, per-op and per-field results, **the 409 partial-commit
   contract**, `op_id` deduplication, batch limits.
4. **API-003 `sync_pull`** — cursor parameters, page shape, `has_more`, tombstone semantics,
   `410 resync_required`.
5. **API-004 `mint-signed-url`** — upload (15 min) vs read (≤60 s) modes, ownership check, quota
   headroom check, path derivation.
6. **API-005 `push-register`** — token upsert, platform enum, de-registration.
7. **API-006 `account-delete`** — tombstone, job enqueue, published SLA, deletion receipt.
8. **API-007 export** — step-up auth, ZIP manifest, 24 h signed URL, CSV formula-escaping rules.
9. **Error-code catalogue** — one table, every code, retryable vs terminal, and which codes accrue
   toward the stalled-after-8 rule in [`sync-protocol.md`](./sync-protocol.md) §9.
10. **Rate limits and quotas** — per-user, per-IP, per-function.
11. **Compatibility policy** — additive-only within a major version; how an old client is gated by
    `app_config` when a field is added.
12. **Contract tests** — the generated suite and what it asserts.

## Blocked on

**Blocked on** [ADR-0003](./adr/0003-mobile-stack.md) closing (SPK-4, due 2026-08-24) — the client
half of every contract, including the resumable-upload and background-refresh semantics, depends on
which stack's networking layer is used — and on the `03-domain` data dictionary reaching `review`, so
that field names and types are frozen before they are published in a wire schema.
