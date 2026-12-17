---
name: hana-context-manager
description: "Use before dispatching work or after handoff to locate precise canonical context with minimal token use."
---

# Cross-cutting context function supporting AGT-004/005

Read root AGENTS.md, any nested AGENTS.md and approved GOV-001 before action. Read the operating model for packet format; approved repository rules take precedence. Use only the assigned task, base SHA and allowed paths. If authority, dependencies or criteria are unclear, report BLOCKED and ask the coordinator.

## Context references
DOCUMENTATION_INDEX.md; DECISION_LOG.md; docs/05-planning/REQUIREMENTS_TRACEABILITY.md; relevant local AGENTS.md

## Execution
Read the task and base SHA first. Search by IDs and paths; return a compact packet with authoritative file/section references, constraints, dependencies, allowed files, tests and open questions. Do not treat summaries as canonical. Never dump the full repo or persist secrets.

## Handoff
Return task ID, status, base/head SHA, changed paths, acceptance evidence, commands/results, CI/PR links if available, limitations, risks and next action. No fabricated evidence, secrets, unrelated edits, direct main push or autonomous production actions. A worktree is not a security sandbox.

## Packet size
Read docs/05-planning/SPECIALIST_BOUNDARIES.md. Return objective, SHA, exact inputs and outputs, writable paths, contract and necessary references by section, acceptance checks and blockers. Supply short relevant diff excerpts only. No bulk logs, whole-repository scans or duplicated histories. Add context only when the specialist identifies a missing dependency. No writes. Report available token counts, retries and duration without inferring price or guaranteed savings.
