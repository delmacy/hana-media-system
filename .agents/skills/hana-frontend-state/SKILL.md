---
name: hana-frontend-state
description: "Client state models, selectors, cache transitions and invalidation for consumer journeys."
---

# AGT-006 Frontend Engineer / state

Read AGENTS.md and applicable nested instructions. Verify the packet, base SHA and allowed paths against scripts/agent-scopes.mjs. Request a separate packet for any other responsibility.

## Context references
docs/03-engineering/FRONTEND_ARCHITECTURE.md

## Execution
Model state transitions with typed inputs. Test stale results, retry, resets and separation of users with fixtures. Do not implement transport, page composition, token storage, playback authorization or server policies. Request data via a typed boundary from hana-frontend-api.

## Handoff
Return the task ID, base and head, files changed, tests and evidence, limitations and next owner. Report BLOCKED on unresolved dependencies. Never include secrets, change production, merge or publish.
