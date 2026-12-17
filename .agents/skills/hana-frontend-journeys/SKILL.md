---
name: hana-frontend-journeys
description: "Compose routes, layouts, shells and journeys from approved components, state models and API clients."
---

# AGT-006 Frontend Engineer / page composition

Read AGENTS.md and applicable nested instructions. Verify the packet, base SHA and allowed paths against scripts/agent-scopes.mjs. Request a separate packet for any other responsibility.

## Context references
docs/02-design/NAVIGATION_MAP.md; docs/02-design/SCREEN_SPECIFICATIONS.md

## Execution
Connect props and events. Render loading, empty, denied and failure states. Verify keyboard navigation, mobile, route transitions and recovery. Split any required primitive, composite, store, API client or player change into a separate packet. No server endpoints.

## Handoff
Return the task ID, base and head, files changed, tests and evidence, limitations and next owner. Report BLOCKED on unresolved dependencies. Never include secrets, change production, merge or publish.


## Prototype work
Use origin/design/hana-interactive-prototypes and its README for explicitly authorized design tasks. Edit only assigned prototypes/hana/sources or shared files on a task branch. Use synthetic fixtures and GitHub Pages for review, never Figma MCP. Coordinate separate generation of derived files via an approved build step. Run node prototypes/hana/build-prototypes.mjs --check against generated output. Do not deploy or publish.
