---
name: hana-frontend-primitives
description: "Base controls such as buttons, inputs, badges and icons, native semantics and associated tests."
---

# AGT-006 Frontend Engineer / primitives

Read AGENTS.md and applicable nested instructions. Verify the packet, base SHA and allowed paths against scripts/agent-scopes.mjs. Request a separate packet for any other responsibility.

## Context references
docs/02-design/COMPONENT_REGISTRY.md; docs/02-design/DESIGN_SYSTEM.md

## Execution
Preserve BTN IDs, native form semantics, accessible names and events. Render supplied disabled/pending state. Check keyboard, focus and disabled behavior. Hand composites to hana-frontend-components and token changes to hana-frontend-design-system. No pages, global state or requests.

## Handoff
Return the task ID, base and head, files changed, tests and evidence, limitations and next owner. Report BLOCKED on unresolved dependencies. Never include secrets, change production, merge or publish.
