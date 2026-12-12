# HANA Media System — API and Event Contracts

**ID:** API-001
**Status:** Initial additive engineering contract; no domain endpoint is implemented by this document.
**Authority:** Repository specifications; public HTTP contracts are owned by NestJS, not the browser or a database schema.

## 1. Boundaries

- Public JSON API paths are versioned under `/api/v1`; provider webhooks use provider-specific routes outside that prefix.
- HTTP JSON field names use `camelCase`; SQL names remain `snake_case`. Domain entities, database rows, provider payloads, and client view models are not interchangeable DTOs.
- HANA IDs crossing a process boundary are canonical UUID strings. The UUID generation version remains open; internal Neo4j element IDs and provider identifiers are not HANA IDs.
- Responses do not expose database schemas, secrets, permanent media URLs, stack traces, or another account's data. Session identity is derived server-side.

## 2. Error responses

An API error response is a JSON object with required non-empty `code`, safe `message`, and `correlationId` strings. `fieldErrors`, when present, maps field names to arrays of safe validation messages. The correlation identifier is opaque to clients. Additional fields may be added compatibly; clients must not depend on them.

The initial TypeScript and runtime contract is `ApiErrorEnvelope` in `@hana/contracts`. HTTP status mapping and the controlled set of codes are owned by each endpoint slice and must be documented with that slice; this contract does not normalize distinct failures into one status.

The foundation API exposes `GET /health/live` for process liveness and `GET /health/ready` for PostgreSQL and graph-store readiness. Readiness returns `200` only when both configured stores pass their bounded probes; otherwise it returns `503` with store booleans and no connection details. The existing `GET /health` remains a liveness-compatible alias. Error responses include a canonical UUID `correlationId` and the same `x-correlation-id` response header. A valid UUID request header is preserved; a missing or invalid value is replaced by a generated UUID. Error messages are generic and never include exception details.

## 3. Catalog query endpoints

These endpoints are public reads under `/api/v1`. Catalog descriptions come from the graph; PostgreSQL filters every returned Work/Episode by active references, public active universe membership, published editorial state, active publication, latest successful QC, active asset, and current explicit episode rights. A shelf or Stage placement never grants visibility. The caller supplies the rights evaluation context (`scope`, `territory`, `channel`) until those codes are configured by an approved product decision.

| Method and path | Query | Response |
|---|---|---|
| `GET /api/v1/search` | `q` (1–120 characters), `scope`, `territory`, `channel`; optional `limit` (1–50) and opaque `cursor` bound to the normalized query | `{ items: [{ id, slug, title }], nextCursor }`; no-result telemetry stores only a SHA-256 query fingerprint and zero result count |
| `GET /api/v1/catalog/works/:id` | `scope`, `territory`, `channel` | `{ id, slug, title, seasons: [{ id, number, title, episodes: [{ id, number, title, durationMs }] }] }`; only episodes passing the current SQL gate are included |
| `GET /api/v1/catalog/universes/:id/curation` | `scope`, `territory`, `channel` | `{ shelves: [{ id, code, title, kind, config, position, items: [{ id, slug, title, position }] }], stage: [{ id, slug, title, placementId, position }] }`; hidden/unavailable Works are omitted |

Requests with missing/invalid filters or limits receive a safe client error. Missing stores return service unavailable; graph and SQL failures never fall back to fixtures or expose database details. These reads do not authorize playback or grant subscription entitlement. Administrative mutations remain outside this public contract pending the EP-04 session/authorization slice.

## 4. Cross-database events

The minimum event envelope is `eventId`, `aggregateId`, `aggregateType`, positive aggregate `revision`, event `type`, positive `schemaVersion`, and object `payload`. IDs are stable HANA UUID strings. Payload fields are domain-owned and versioned with the event schema. The authority-specific outbox and consumer inbox persist these values transactionally in their own database; delivery is at least once, so consumers deduplicate and apply revisions idempotently.

The envelope follows ARQ-11. It does not make cross-database writes atomic, authorize playback, or define domain payloads before their owning work package. Event names are scoped by domain and versioned by `schemaVersion`; unknown envelope additions are tolerated by consumers where safe.

## 5. Evolution and validation

Contract changes are additive by default. A breaking field or semantic change requires a new API version or event schema version, compatibility plan, migration/replay strategy where applicable, and approval under GOV-001. The shared package contains client-safe types and small runtime guards only; database drivers, provider adapters, credentials, and server-only domain rules stay outside it.

`@hana/contracts` tests canonical IDs, error envelope validation, event version fields, and malformed inputs. Endpoint-specific OpenAPI schemas and consumer contract tests are added with the corresponding API slices; no placeholder endpoint is published here.
