---
status: stub
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: 3-architecture
---

# Observability

**Stub.** Nothing below the outline is written yet.

## Purpose

This document defines what we can see when something goes wrong, and what we are forbidden from
seeing even then. It specifies request-id propagation from the device through the Edge Function, the
`pgmq` payload, the worker and the provider call into `audit_log`; the OpenTelemetry span tree for
`capture.create → upload → enqueue → parse → persist`; the metric catalogue with names, types and
labels; the SLOs those metrics are measured against; and the alert rules with their thresholds and
routing. It also specifies the privacy floor for telemetry — no amounts, no merchants, no
transcripts, no media, no PII to any third party, event names and counts only — and the offline
buffering rules for client-side telemetry, since a device that is offline for a week must not lose
its crash reports and must not block capture to send them. The single most important thing this
document will define is how we would notice that captures are being lost, because
**capture-never-lost is a 100% SLO and any breach is a Sev-1**.

## Section outline

1. **Privacy floor for telemetry** — what may never be emitted; crash-reporter configuration
   (PII scrubbing on, screenshot capture off); 30-day server log retention; the CI assertion that
   catches a forbidden field name in an event payload.
2. **Request-id propagation** — UUIDv7 minted at intake, carried as `X-Request-Id` → `pgmq` payload →
   worker → `audit_log.request_id` → provider call metadata.
3. **Trace model** — OTel spans, attributes, and sampling policy (100% of errors, sampled success).
4. **Metric catalogue** — `capture_to_parsed_seconds` (p50/p95/p99), `escalation_rate`,
   `parse_failure_rate`, `outbox_depth`, `outbox_oldest_age`, `cost_micro_usd_per_capture`,
   `stt_latency`, `409_conflict_rate`, `auto_commit_rate`, `wrong_amount_rate`,
   `stalled_items`, `objects_past_ttl`, `dlq_depth`.
5. **Client-side telemetry** — offline buffering, flush on foreground, never on the capture path,
   size caps.
6. **SLOs** — parse p95 ≤30 s online / ≤4 h deferred; **capture-never-lost = 100%**; crash-free
   sessions ≥99.5%; sync push p95; ledger render p95 on LOW.
7. **Alerts** — `outbox_oldest_age > 6 h`; `parse_failure_rate > 5%` over 30 min;
   `cost/day > 1.5×` the 7-day median; `dlq_depth > 50`; **`objects_past_ttl > 0` on two consecutive
   reaper runs**; RLS-suite failure on `main`. Routing, severity, and who is paged.
8. **Dashboards** — the capture funnel, the parse funnel, the cost dashboard, the quality dashboard.
9. **How we would detect a lost capture** — the reconciliation query, its cadence, and the Sev-1
   trigger.
10. **Runbook links** — one per alert, into `../07-ops/incident-runbook.md`.

## Blocked on

**Blocked on** the metric names being emitted by real code, which requires
[ADR-0003](./adr/0003-mobile-stack.md) to close before the client half can be specified, and on
[`../07-ops/incident-runbook.md`](../07-ops/incident-runbook.md) existing so every alert can link to
a response. The SLO numbers themselves are already settled and are restated from
[`../02-requirements/non-functional.md`](../02-requirements/non-functional.md) rather than being
re-decided here.
