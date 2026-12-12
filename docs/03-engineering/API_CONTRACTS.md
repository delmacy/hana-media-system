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

## 3. Cross-database events

The minimum event envelope is `eventId`, `aggregateId`, `aggregateType`, positive aggregate `revision`, event `type`, positive `schemaVersion`, and object `payload`. IDs are stable HANA UUID strings. Payload fields are domain-owned and versioned with the event schema. The authority-specific outbox and consumer inbox persist these values transactionally in their own database; delivery is at least once, so consumers deduplicate and apply revisions idempotently.

The envelope follows ARQ-11. It does not make cross-database writes atomic, authorize playback, or define domain payloads before their owning work package. Event names are scoped by domain and versioned by `schemaVersion`; unknown envelope additions are tolerated by consumers where safe.

## 4. Evolution and validation

Contract changes are additive by default. A breaking field or semantic change requires a new API version or event schema version, compatibility plan, migration/replay strategy where applicable, and approval under GOV-001. The shared package contains client-safe types and small runtime guards only; database drivers, provider adapters, credentials, and server-only domain rules stay outside it.

`@hana/contracts` tests canonical IDs, error envelope validation, event version fields, and malformed inputs. Endpoint-specific OpenAPI schemas and consumer contract tests are added with the corresponding API slices; no placeholder endpoint is published here.
