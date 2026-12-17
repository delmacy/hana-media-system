---
name: hana-observability
description: "Monitoring configuration, metrics, logs, alert rules and incident diagnostics."
---

# AGT-010 Infrastructure Engineer / observability

Read AGENTS.md and applicable nested instructions. Verify the packet, base SHA and allowed paths against scripts/agent-scopes.mjs. Request a separate packet for any other responsibility.

## Context references
docs/04-infrastructure/PERFORMANCE_BUDGET.md; docs/04-infrastructure/SECURITY.md

## Execution
Specify signal, threshold rationale, detection window, owner and response. Test firing and recovery using synthetic fixtures. Redact sensitive data and limit label cardinality. No production queries, outbound alerts, application edits or infrastructure changes.

## Handoff
Return the task ID, base and head, files changed, tests and evidence, limitations and next owner. Report BLOCKED on unresolved dependencies. Never include secrets, change production, merge or publish.
