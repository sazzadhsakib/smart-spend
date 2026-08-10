---
status: approved
owner: founder
version: 1.0.0
updated: 2026-08-10
phase: 3-architecture
---

# ADR-0002 — Hybrid pipeline: capture offline, parse in cloud

| | |
|---|---|
| **Status** | **Accepted** (2026-08-10) |
| Deciders | founder |
| Related | [ADR-0001](./0001-backend-supabase.md), [ADR-0004](./0004-asr-provider.md), [ADR-0005](./0005-parser-model-escalation.md), [ADR-0007](./0007-local-store-engine.md) |

## Context

The product's entire claim is that logging a spend is effortless: speak or snap, dismiss, done.
In Bangladesh that promise is made under conditions that break the naive design:

- Connectivity is intermittent and paid per megabyte. A market, a basement shop and a moving CNG are
  all normal capture locations.
- The capture moment is short. If the app asks the user to wait for a network round trip, the user
  puts the phone away and the spend is never logged — which is the exact failure that makes people
  abandon budget apps.
- The parsing that turns "চাল আর ডিম, দেড় হাজার" into a typed row needs a large multimodal model.
  Nothing that fits on a 2 GB Android device can do it: **on-device OCR cannot read Bengali at all**
  (no ML Kit Bengali recognizer, none in Apple Vision), and on-device ASR has weak-to-absent offline
  `bn-BD` and collapses code-switching into a single locale.

So the two halves of the job have opposite requirements: capture must be instant, local and
infallible; parsing must be large, remote and is allowed to be slow.

## Options considered

| Option | For | Against |
|---|---|---|
| **Fully on-device AI** | No network at all; no vendor, no PII egress, no per-capture cost | The capability does not exist. No Bengali on-device OCR; `bn-BD` offline ASR is weak or absent; a VLM that reads a crumpled thermal receipt does not fit on the reference device. Would ship a product that is wrong about the amount |
| **Fully cloud, capture requires network** | Simplest pipeline; one code path; no local store | Fails at the exact moment the product exists to serve. Every offline capture is a lost capture, and lost captures are unrecoverable — the user has already walked away |
| **Cloud with an optimistic local buffer** (buffer in memory / a temp file, upload on return) | Feels like the hybrid, less code | Nothing is durable across a process kill; a background kill on a 2 GB device loses the buffer silently. "Mostly durable" is indistinguishable from "durable" in testing and distinguishable in production |
| **Hybrid: durable local capture, cloud parse queue** | Capture never depends on connectivity, auth, quota or config; parsing gets the model it needs; failures are deferrals rather than losses | Two states to reconcile; a real sync protocol; retention clocks that must start at parse rather than capture; a review queue for what the model gets wrong |

## Decision

**Hybrid.** The device owns capture; the cloud owns parsing.

1. **Capture is local-only and provably zero-network.** Media is written and `fsync`ed, the row is
   committed to encrypted SQLite, and only then is the user acknowledged. No network call, no auth
   check, no quota check and no config read is on that path — enforced by an import-boundary lint, a
   socket-count assertion in E2E, and an airplane-mode + force-stop test. See
   [`../architecture.md`](../architecture.md) §2.
2. **Parsing runs in the cloud, asynchronously, off a durable queue**, and is permitted to fail,
   retry and defer.
3. **The queue is the contract between them.** Anything the parse path cannot do becomes latency or a
   review card, never data loss.
4. **Quota and consent gate parsing, never capture.** Over quota → the job is parked with
   `defer_until` and parsed later with the same models. Cloud-AI consent Off → the capture lands as a
   manual-entry draft with media local-only, and never queues.
5. **Retention clocks start at successful parse**, are suspended while a row is `needs_review`, and
   never expire sooner than 7 days after confirmation — because an offline-first queue means a capture
   can legitimately sit unparsed for weeks and must not be deleted while it waits.

## Consequences

**Positive**

- The product's central promise — "it is saved before the network comes back" — is a property of the
  architecture rather than a marketing claim.
- Cost control degrades **latency, never accuracy**: a deferred parse uses the same models later, so
  the accuracy delta is zero by construction.
- Vendor outages, quota exhaustion and cost caps are all survivable states with the same shape.

**Negative / accepted**

- A real sync protocol is required ([`../sync-protocol.md`](../sync-protocol.md)) — the largest single
  piece of non-differentiating engineering in v1.
- Two sources of truth exist transiently, with a defined handover and a field-level merge rule.
- Media accumulates on device until upload succeeds; the retention and storage-budget rules must
  account for a queue that can be days deep.
- A review queue is mandatory, because asynchronous parsing means the user is not present when the
  model is wrong.
- Every capture carries a device-side cost — encode, two `fsync`s, an encrypted insert — inside the
  tap-to-durable-write budget.

**Neutral**

- Manual entry is first-class, unlimited and never quota-counted. It is the floor under every failure
  in this ADR, and it costs nothing to keep.

## Evidence needed

| # | Evidence | When |
|---|---|---|
| E1 | 20/20 captures persist in airplane mode with the app force-stopped, one reboot mid-run | M1 exit |
| E2 | Socket-count assertion shows 0 connections between capture start and commit | M1 exit |
| E3 | Tap → durable local write within the p95 budget on the LOW device | M1 exit, via SPK-4 |
| E4 | A capture made offline appears as a correct parsed row after reconnect, exactly once, across the full network matrix | M1 exit |
| E5 | Deferred-parse path measured: accuracy identical to the online path on the same items | M2 |
