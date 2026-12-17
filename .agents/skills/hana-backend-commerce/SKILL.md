---
name: hana-backend-commerce
description: "Catalog of commercial offers, pass composition, price versions and publication constraints."
---

# AGT-007 Backend Engineer / offers and pricing

Read AGENTS.md and the approved packet. Check SHA, dependencies and permitted files against scripts/agent-scopes.mjs. Read only the relevant sections below and any applicable approved decisions.

## Context references
docs/03-engineering/PAYMENT_ARCHITECTURE.md sections 2, 4 and 7; docs/05-planning/SPECIALIST_BOUNDARIES.md; DECISION_LOG.md

## Execution
Produce an immutable offer version and a quote in the approved currency and units. Test invalid combinations, withdrawn offers, price boundaries and historical price stability. Do not invent prices, initiate a charge, create a subscription, grant access or publish a live offer.

## Handoff
Return task ID, base/head, changed files, contract, commands and results, risks and next owner. Preserve atomicity across domains. Request separate packets for transport, SQL, schema, migrations and external adapters. Report BLOCKED on unresolved policy or out-of-scope writes. No secrets, real financial actions, merge, deployment or production changes.
