---
status: approved
owner: founder
version: 1.0.0
updated: 2026-08-10
phase: 3-architecture
---

# ADR-0001 — Backend platform: Supabase

| | |
|---|---|
| **Status** | **Accepted** (2026-08-10) |
| Deciders | founder |
| Related | [ADR-0002](./0002-hybrid-offline-capture.md), [ADR-0006](./0006-sync-and-conflict-model.md), [ADR-0008](./0008-media-residency-retention.md), [ADR-0009](./0009-identity-anonymous-auth.md) |
| Supersedes | — |

## Context

A solo founder is building a financial ledger for Bangladesh with a target of 5,000 invited beta
users. The backend must supply, on day one and without a platform team:

- Relational storage with real constraints — money is `bigint` minor units with foreign keys and
  check constraints, not documents.
- **Per-user data isolation enforced at the database**, because a leak of another user's spending is
  the single highest-impact failure in the risk register and application-layer filtering is one
  forgotten `WHERE` clause away from a breach.
- Object storage for audio and images, private by default.
- Auth including anonymous sessions and phone OTP.
- A transactional job queue — a capture row and its parse job must commit together.
- A migration story that a single person can operate and roll forward safely.

Constraints: no dedicated ops capacity; the region must be portable because Bangladesh may mandate
localization; total fixed infrastructure spend at launch must stay near $80/month.

## Options considered

| Option | For | Against |
|---|---|---|
| **Supabase** | Real Postgres with RLS as the isolation primitive; Storage, Auth, Edge Functions, `pg_cron`, `pgmq` in one product; `supabase-js` is the reference client; migrations are plain SQL under version control; exit path is a `pg_dump` into any Postgres | RLS is easy to get subtly wrong and the failure is silent; Edge Function CPU and wall-clock limits are restrictive; Storage has no lifecycle rules; PITR does not cover Storage; platform-level limits are the vendor's to change |
| **Firebase / Firestore** | Excellent offline SDK, mature push, generous free tier | Document store with no joins and no check constraints for a relational ledger; security rules are a bespoke language, harder to test than SQL policies than pgTAP; aggregation for budgets becomes application code or a second store; egress and read pricing punish a sync-heavy client |
| **Custom Postgres + Node on Fly.io** | Maximum control; no platform limits | Every one of Auth, Storage, signed URLs, OTP, push registration, migrations and backups becomes bespoke work for a solo founder. This is three months of undifferentiated build before the first capture parses |
| **Appwrite / PocketBase self-hosted** | Cheap, single binary, Postgres-adjacent | Operational burden lands on the founder; smaller ecosystem; Bangladesh-relevant SMS/auth integrations absent; backup and PITR are self-built |
| **PlanetScale / Neon + edge functions** | Serverless Postgres or MySQL, good DX | Only the database. Storage, Auth, queue and functions are separate vendors — four contracts, four DPAs, four failure modes |

## Decision

**Adopt Supabase**, with the platform's weaknesses converted into named, owned mechanisms rather than
assumptions:

1. **RLS is the security perimeter.** `ENABLE` + `FORCE ROW LEVEL SECURITY` on every table, one policy
   per verb, `WITH CHECK` on every write, a dedicated `migrator` role with `BYPASSRLS`, and default
   privileges revoked so new tables cannot silently inherit grants. A **generated** pgTAP cross-tenant
   suite blocks merge and fails automatically when a table appears without policies — including the
   inverse assertion that system catalog rows (`user_id IS NULL`) remain readable.
2. **Edge Functions stay short and off both the capture and parse paths.** Five functions, each under
   a second of work. Parsing runs in a containerized worker consuming `pgmq`.
3. **`pgmq` for the queue**, because it enqueues in the same transaction as the capture row.
4. **Retention is our job, not the platform's**, because Storage has no lifecycle rules: a `pg_cron`
   reaper deletes objects then rows, and alerts when anything is past TTL.
5. **Region is a config token**, never hardcoded, so a localization mandate is a migration.

Rationale in one sentence: Supabase is the only option that supplies database-enforced per-user
isolation, object storage, auth and a transactional queue as one product, and the isolation primitive
is the thing this product cannot afford to build itself.

## Consequences

**Positive**

- Cross-tenant isolation is enforced by the database and testable by generated SQL rather than by
  code review.
- One vendor, one DPA, one bill, one status page.
- The queue is transactional with the domain write — the hardest property to retrofit later.
- Exit is a `pg_dump` plus an object copy. Nothing in the schema is Supabase-specific except the
  policies, which are standard Postgres.

**Negative / accepted**

- Platform limits shape the architecture: no media through functions, no vision call in a function,
  Supavisor for pooling. All are documented in
  [`../architecture.md`](../architecture.md) §6.
- **PITR does not cover Storage objects.** Media deletion is irreversible; the published deletion SLA
  (Storage ≤24 h, DB ≤30 d, backups 7 d) reflects that rather than papering over it.
- Free-tier project pause is a data-availability hazard during beta; paid plan before beta is a hard
  prerequisite.
- Supabase's own roadmap is a dependency. Mitigated by keeping the schema portable and the worker
  outside the platform entirely.

**Neutral**

- The worker is deliberately outside Supabase, which means one more deploy target and one more
  secret store, and in exchange the most expensive component can be scaled and rolled independently.

## Evidence needed

| # | Evidence | When |
|---|---|---|
| E1 | Generated pgTAP cross-tenant suite green, including the system-rows-visible assertion | Before G3 exit |
| E2 | Anon-key smoke test against staging returns 0 rows from every table | Before G3 exit |
| E3 | Account-deletion integration test leaves zero Storage objects under `{user_id}/` | M2 |
| E4 | Measured p95 for `sync_pull` at 10k transactions per user | M2 |
| E5 | Confirmed plan limits and prices, dated, in `../../07-ops/pricing-snapshot.md` | Before beta |
