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

## 4. Current consumer pass

`GET /api/v1/me/passes/doramas` reports whether the authenticated consumer's Single Pass for Doramas is currently valid. It is a status query only and never authorizes media playback. The server derives the account from the authenticated consumer session; callers cannot select an account, universe, evaluation time, or status.

For API clients, send one opaque consumer session credential in `Authorization: Bearer <token>` over TLS. Do not put credentials in the URL, logs, QR codes, or browser storage. Reject missing, invalid, inactive, expired, revoked, administrative, or ambiguous credentials with the generic `401` error envelope. Do not add cookie authentication to this route. The [web identity adapter](WEB_IDENTITY.md) converts the protected browser cookie into this Bearer request on the server.

The [account library contract](ACCOUNT_LIBRARY.md) lists the private Next.js and NestJS operations for favorites, episode history, preferences and playback checkpoints. Playback requires a session-bound reservation.

Successful responses use the client-safe `MyPassResponse` shape defined in `packages/contracts/src/my-pass.ts`:

```json
{"active":true,"validUntil":"2027-02-28T12:00:00.000Z"}
```

```json
{"active":false,"validUntil":null}
```

The timestamp is UTC in ISO 8601 format. An active pass requires both its related subscription and entitlement to be active for the server-derived account and canonical Doramas universe, with the server's single request instant satisfying `start <= now < end`. No current valid pair returns `active: false`. This response contains no account, history, price, internal ID, or media URL.

Reject caller-supplied account, universe, time, or status parameters with `400` and the standard safe `ApiErrorEnvelope`. Return `503` with a generic safe error envelope for unavailable storage or contradictory records. Do not include database, credential, or exception details in responses or logs. Every success and error response carries `Cache-Control: private, no-store`; errors also follow the common correlation ID contract in section 2. Do not cache or infer playback authorization from this status.

The current package export map exposes only `@hana/contracts` through `src/index.ts`; this slice defines the response type in its own source file and leaves package exports unchanged. A later package export change must be authorized and must not rely on an unsafe deep import.

### Web identity

The same-origin Next.js boundary accepts POST at `/api/identity/{action}`. It requires JSON, a configured exact origin and host, and `X-Hana-Request: 1`. There is no caller-supplied account or role. The private NestJS service receives POST at `/api/v1/web-identity/{action}` with a separate web service credential. Only the pass lookup uses the existing GET endpoint above. These are private, uncached responses. The browser receives selected fields, never the upstream credential response.

| Browser operation | JSON fields | Result |
|---|---|---|
| methods | none | available WhatsApp challenge method |
| challenge | phone in E.164 | neutral acceptance, protected challenge cookie |
| verify | phone, six-digit code | new consumer cookie, consumed challenge |
| session | none | consumer kind and self-service permissions |
| sessions | none | own active consumer session references, current marker, last activity and expiry |
| revoke | sessionId | sign-out flag, 404 for unavailable or unrelated targets |
| logout, others, all | none | revoke current, other or all consumer sessions respectively |
| pass | none | active and validUntil |

Invalid payloads get 400, invalid or expired sessions get 401, denied operations get 403 and unavailable dependencies get 503. Unknown actions are not forwarded. Administrative and playback access are not web identity grants.

## 5. Proposed synthetic playback authorization contract (pending policy)

This is a versioned contract proposal for S006-01, pending product, rights, entitlement and security decisions. A synthetic-only endpoint now exists for fixture-backed acceptance; product playback rights, production TTL, media/CDN delivery and production authorization remain pending and out of scope. Product policy remains outside S006-01. The route is `POST /api/v1/playback/authorizations`; its request body contains only one episode identifier:

```json
{"episodeId":"4e97a742-44da-4c5a-b4d3-936cd477db64"}
```

`episodeId` is a canonical HANA UUID string. Malformed JSON, non-object bodies, malformed IDs, and extra request properties are rejected as client errors; account, universe, right, evaluation time, and status cannot be selected by the caller. The route's status mapping and safe error codes remain to be decided with the endpoint implementation. Error bodies follow the shared `ApiErrorEnvelope` contract from section 2, with generic safe messages and no credentials, exception details, or rights data.

The proposed success DTO is `{ "episodeId": "<canonical UUID>", "expiresAt": "<UTC ISO 8601 instant>" }`. `expiresAt` is a response field to validate, not a production TTL promise. Contract fixtures derive it from an injected synthetic clock and explicit test-only validity configuration; no production duration or default is defined. The DTO carries no account selector, rights code, media URL, CDN token, bearer secret, or claim that access was actually granted. Authorization checks, rights evaluation, session behavior, simultaneous playback policy, response caching and media delivery are not defined here. This section and `@hana/contracts` exports remain proposed pending the owning policy decisions and endpoint slice.

## 6. Cross-database events

The minimum event envelope is `eventId`, `aggregateId`, `aggregateType`, positive aggregate `revision`, event `type`, positive `schemaVersion`, and object `payload`. IDs are stable HANA UUID strings. Payload fields are domain-owned and versioned with the event schema. The authority-specific outbox and consumer inbox persist these values transactionally in their own database; delivery is at least once, so consumers deduplicate and apply revisions idempotently.

The envelope follows ARQ-11. It does not make cross-database writes atomic, authorize playback, or define domain payloads before their owning work package. Event names are scoped by domain and versioned by `schemaVersion`; unknown envelope additions are tolerated by consumers where safe.

## 7. Evolution and validation

Contract changes are additive by default. A breaking field or semantic change requires a new API version or event schema version, compatibility plan, migration/replay strategy where applicable, and approval under GOV-001. The shared package contains client-safe types and small runtime guards only; database drivers, provider adapters, credentials, and server-only domain rules stay outside it.

`@hana/contracts` tests canonical IDs, error envelope validation, event version fields, and malformed inputs. Endpoint-specific OpenAPI schemas and consumer contract tests are added with the corresponding API slices; no placeholder endpoint is published here.
