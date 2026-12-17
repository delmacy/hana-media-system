---
name: hana-backend-subscriptions
description: "Subscription terms, renewals, cancellation, regularization and expiry from verified business events."
---

# AGT-007 Backend Engineer / subscription lifecycle

Read AGENTS.md and the approved packet. Check SHA, dependencies and permitted files against scripts/agent-scopes.mjs. Read only the relevant sections below and any applicable approved decisions.

## Context references
docs/03-engineering/PAYMENT_ARCHITECTURE.md sections 8 and 9; docs/05-planning/SPECIALIST_BOUNDARIES.md; DECISION_LOG.md

## Execution
Apply approved state transitions to verified events. Preserve term boundaries, idempotency and the original offer version. Test duplicate renewal, stale event, cancellation and expiry with a controlled clock. Escalate undefined grace or refund policy. Never verify provider signatures, move money, set pricing or issue playback rights.

## Handoff
Return task ID, base/head, changed files, contract, commands and results, risks and next owner. Preserve atomicity across domains. Request separate packets for transport, SQL, schema, migrations and external adapters. Report BLOCKED on unresolved policy or out-of-scope writes. No secrets, real financial actions, merge, deployment or production changes.
