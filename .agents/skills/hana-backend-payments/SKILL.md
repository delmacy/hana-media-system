---
name: hana-backend-payments
description: "Checkout, financial event handling, amount and currency checks, reconciliation, reversals and payment idempotency."
---

# AGT-007 Backend Engineer / financial processing

Read AGENTS.md and the approved packet. Check SHA, dependencies and permitted files against scripts/agent-scopes.mjs. Read only the relevant sections below and any applicable approved decisions.

## Context references
docs/03-engineering/PAYMENT_ARCHITECTURE.md sections 5, 7, 10, 12 and 16; docs/05-planning/SPECIALIST_BOUNDARIES.md; DECISION_LOG.md

## Execution
Consume verified normalized events from hana-integration-gateways. Validate immutable order, amount and currency before committing a financial effect. Test duplicates, mismatch, out-of-order delivery, rejected events and rollback using synthetic fixtures. Respect the canonical transaction boundary with subscription and entitlement owners. No live calls, charges, refunds or access grants.

## Handoff
Return task ID, base/head, changed files, contract, commands and results, risks and next owner. Preserve atomicity across domains. Request separate packets for transport, SQL, schema, migrations and external adapters. Report BLOCKED on unresolved policy or out-of-scope writes. No secrets, real financial actions, merge, deployment or production changes.
