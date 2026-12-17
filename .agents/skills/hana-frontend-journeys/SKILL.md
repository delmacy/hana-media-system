---
name: hana-frontend-journeys
description: "Use for Home, catalog, search, Work Hub, library and navigation; compose existing components into user journeys."
---

# AGT-006 Frontend Engineer / page composition

Read root AGENTS.md, any nested AGENTS.md and approved GOV-001 before action. Read the operating model for packet format; approved repository rules take precedence. Use only the assigned task, base SHA and allowed paths. If authority, dependencies or criteria are unclear, report BLOCKED and ask the coordinator.

## Context references
apps/web/AGENTS.md; docs/02-design/NAVIGATION_MAP.md; docs/02-design/SCREEN_SPECIFICATIONS.md; docs/02-design/COMPONENT_REGISTRY.md; docs/02-design/INTERACTION_SPEC.md; docs/03-engineering/API_CONTRACTS.md

## Execution
Own assigned route/feature integration; reuse component and engine contracts. Use real approved APIs when task requires them, fixtures only explicitly in DEV. Verify loading, empty, errors, permissions, mobile and keyboard; send shared changes to component specialist.

## Handoff
Return task ID, status, base/head SHA, changed paths, acceptance evidence, commands/results, CI/PR links if available, limitations, risks and next action. No fabricated evidence, secrets, unrelated edits, direct main push or autonomous production actions. A worktree is not a security sandbox.

## HANA screen design via GitHub Pages
For HANA screen design, use the code-based prototype in prototypes/hana. Do not call Figma MCP, require a Figma link, or assign new work to codex/figma-registry. Preserve past references and PR dependencies. For prototype tasks, plan and verify against origin/design/hana-interactive-prototypes, read prototypes/hana/README.md and use the existing Pages preview for visual review. Only when assigned prototype edits, use a separate task branch from that design base and change scoped sources/ or shared/ files. Regenerate with node prototypes/hana/build-prototypes.mjs and verify with --check. Keep examples synthetic and public-safe. Report results without publishing or merging unless authorized. Application tasks retain their own approved base and scope.
