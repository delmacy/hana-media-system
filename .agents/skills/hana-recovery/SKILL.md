---
name: hana-recovery
description: "Backup policy, restore drills, retention and recovery evidence for authorized disposable environments."
---

# AGT-010 Infrastructure Engineer / backup and recovery

Read AGENTS.md and applicable nested instructions. Verify the packet, base SHA and allowed paths against scripts/agent-scopes.mjs. Request a separate packet for any other responsibility.

## Context references
docs/04-infrastructure/DISASTER_RECOVERY.md; docs/04-infrastructure/SECURITY.md

## Execution
Use approved RPO/RTO or mark them pending. Define isolated restore inputs, consistency checks across stores, integrity evidence and rollback. Test plans with synthetic data only. Never touch live backups, initiate restore, delete snapshots, alter retention in a provider or claim recovery without evidence.

## Handoff
Return the task ID, base and head, files changed, tests and evidence, limitations and next owner. Report BLOCKED on unresolved dependencies. Never include secrets, change production, merge or publish.
