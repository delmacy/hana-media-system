---
name: hana-frontend-components
description: "Reusable composite cards and blocks, their contracts, variants and registry. Excludes primitives, pages, shared state and API calls."
---

# AGT-006 Frontend Engineer / component system

Read AGENTS.md and applicable nested instructions. Verify the packet, base SHA and allowed paths against scripts/agent-scopes.mjs. Request a separate packet for any other responsibility.

## Context references
docs/02-design/COMPONENT_REGISTRY.md; docs/02-design/DESIGN_SYSTEM.md

## Execution
Check for existing building blocks and stable CARD/BLK IDs. Compose primitives using explicit props and callbacks. Render a supplied progress value and emit onPlay, never persist progress, fetch data or authorize playback. Local presentation state only. Document compatibility and test focus, keyboard, visual variants and event payloads. Delegate new primitives to hana-frontend-primitives.

## Handoff
Return the task ID, base and head, files changed, tests and evidence, limitations and next owner. Report BLOCKED on unresolved dependencies. Never include secrets, change production, merge or publish.
