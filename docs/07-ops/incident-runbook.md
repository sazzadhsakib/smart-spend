---
status: stub
owner: founder
version: 0.1.0
updated: 2026-08-10
phase: release
---

# Incident runbook

What the founder does in the first hour of a production incident, alone, at any hour. Sized for one
operator: severity ladder, first moves, and when users must be told. Required at G7; referenced by
copy-deck §3.12 and security-privacy (user-notice duties).

## Outline (to be written)

1. **Severity ladder** — Sev-1 (data loss, cross-tenant read, credential leak) / Sev-2 (parse
   pipeline down, queue not draining) / Sev-3 (degraded accuracy or latency). One example each.
2. **First hour, per severity** — detect → contain (kill switch: pause parse queue, revoke keys,
   flip provider off in `app_config`) → assess blast radius → record timeline.
3. **User notice** — when notice is mandatory, the clock, and the channel; body text comes from
   [incident-notice-template.md](./incident-notice-template.md).
4. **Vendor incidents** — a vendor-side breach is our incident too; DPA contacts from
   [dpa-status.md](./dpa-status.md).
5. **Postmortem** — blameless, written within 72 h, actions become `Q-nnn`/`D-nnn`.
6. **Rehearsal** — G7 requires the rollback and the Sev-1 path rehearsed, not just written.

**Blocked on:** architecture close (ADR-0003) for concrete kill-switch mechanics, and Q-003 for
breach-notification obligations under the BD data-protection posture.
