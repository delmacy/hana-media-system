# EP-03 — Catalog and Media Acceptance

**Plan:** [PLN-001](IMPLEMENTATION_PLAN.md)  
**Gate:** GATE-03  
**Assessment:** Accepted for the EP-03 scope  
**Commit integrated:** `27324e597b3ffa7ccc21006fb0afdea0f615307b`  
**Evidence reviewed:** 2026-12-12

## Acceptance evidence

| Package | Evidence | Result |
|---|---|---|
| WP-03-01 — Catalog Identity & Universe | [PR #36](https://github.com/delmacy/hana-media-system/pull/36) | Work, Season and Episode graph records with SQL identities and universe membership. |
| WP-03-02 — Projection & Reconciliation | [PR #38](https://github.com/delmacy/hana-media-system/pull/38) | Durable outbox/inbox projection, idempotency, revisions, tombstones and replay. |
| WP-03-03 — Catalog Read & Search | [PR #46](https://github.com/delmacy/hana-media-system/pull/46); [catalog-read tests](../../packages/database/src/z-catalog-read.test.ts) | Canonical descriptions from Neo4j filtered by current PostgreSQL visibility and rights. |
| WP-03-04 — Backoffice Catalog | [PR #40](https://github.com/delmacy/hana-media-system/pull/40) | Revisioned catalog authoring and audit foundation. |
| WP-03-05 — Metadata Import | [PR #48](https://github.com/delmacy/hana-media-system/pull/48); [metadata import tests](../../packages/database/src/zz-metadata-import.test.ts) | Mock provider, namespaced deduplication and explicit manual review. |
| WP-03-06 — Local Ingestion | [PR #42](https://github.com/delmacy/hana-media-system/pull/42); [ingestion tests](../../packages/integrations/src/ingestion.test.ts) | Explicit manifests, local staging, integrity checks and protected logical references. |
| WP-03-07 — Rights & Publication | [PR #44](https://github.com/delmacy/hana-media-system/pull/44); [publication tests](../../packages/database/src/rights-publication.test.ts) | PostgreSQL rights, QC and progressive/integral/scheduled publication checks. |
| WP-03-08 — Editorial Curation | [PR #50](https://github.com/delmacy/hana-media-system/pull/50); [curation tests](../../packages/database/src/zzz-editorial-curation.test.ts) | Ordered, revisioned shelves and Stage; public reads reapply the SQL availability gate. |
| WP-03-09 — Catalog-to-Player | [PR #52](https://github.com/delmacy/hana-media-system/pull/52); [integrated slice test](../../apps/api/src/catalog-to-player.test.ts) | One synthetic Work/Episode flows through both real databases, local media, QC, rights, publication, curation and a scoped HTTP media ticket. Direct, altered, expired, traversing and symlink access is denied. |

## CI and local verification

- [PR Actions run 48974126728](https://github.com/delmacy/hana-media-system/actions/runs/48974126728) passed application checks with real PostgreSQL and Neo4j services, Compose, and browser E2E. The integrated catalog-to-player test passed with zero skips in the API workspace.
- [Integrated commit Actions run 48974324176](https://github.com/delmacy/hana-media-system/actions/runs/48974324176) verifies the same commit after it reached `main`.
- Local `npm run check` passed lint, typecheck, build and available tests. Local database integrations were skipped because this workstation has no PostgreSQL/Neo4j services.
- Local `npm run test:e2e` passed all five Playwright scenarios, including the player range request and absence of the former public media path.

## Scope and remaining dependencies

GATE-03 is accepted for the planned EP-03 catalog/media thin slice: the reproducible path exercises canonical descriptions in Neo4j, transactional/publication/rights authority in PostgreSQL, and protected synthetic local media. No production infrastructure, provider, licensed media, staging or production deployment was used.

The positive playback grant in the integrated test is an explicit synthetic test fixture only. It does not implement or represent account authentication, subscription, premium entitlement, or a production playback API. Those remain in EP-04. Bunny Stream remains the EP-05 adapter. Neither dependency is inferred complete by this gate.
