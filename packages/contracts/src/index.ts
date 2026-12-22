/** Stable HANA identifiers are UUID strings; storage may use independent keys. */
export type HanaId = string & { readonly __hanaId: unique symbol };

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | readonly JsonValue[];
export type JsonObject = { readonly [key: string]: JsonValue };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isHanaId(value: unknown): value is HanaId {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export function parseHanaId(value: unknown): HanaId {
  if (!isHanaId(value)) throw new TypeError("HANA ID must be a canonical UUID string");
  return value;
}

/** Safe API error shape from BACKEND_ARCHITECTURE; unknown fields are tolerated for additive evolution. */
export type ApiErrorEnvelope = {
  readonly code: string;
  readonly message: string;
  readonly correlationId: string;
  readonly fieldErrors?: Readonly<Record<string, readonly string[]>>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isApiErrorEnvelope(value: unknown): value is ApiErrorEnvelope {
  if (!isRecord(value)) return false;
  if (typeof value.code !== "string" || value.code.trim().length === 0) return false;
  if (typeof value.message !== "string" || value.message.trim().length === 0) return false;
  if (typeof value.correlationId !== "string" || value.correlationId.trim().length === 0) return false;
  if (value.fieldErrors === undefined) return true;
  if (!isRecord(value.fieldErrors)) return false;
  return Object.values(value.fieldErrors).every((errors) => Array.isArray(errors) && errors.every((error) => typeof error === "string"));
}

/** Minimum cross-database event metadata from ARQ-11; payload is domain-owned JSON. */
export type IntegrationEvent<TPayload extends JsonObject = JsonObject> = {
  readonly eventId: HanaId;
  readonly aggregateId: HanaId;
  readonly aggregateType: string;
  readonly revision: number;
  readonly type: string;
  readonly schemaVersion: number;
  readonly payload: TPayload;
};

export function isIntegrationEvent(value: unknown): value is IntegrationEvent {
  if (!isRecord(value) || !isHanaId(value.eventId) || !isHanaId(value.aggregateId)) return false;
  if (typeof value.aggregateType !== "string" || value.aggregateType.trim().length === 0) return false;
  if (typeof value.type !== "string" || value.type.trim().length === 0) return false;
  if (!Number.isSafeInteger(value.revision) || (value.revision as number) < 1) return false;
  if (!Number.isSafeInteger(value.schemaVersion) || (value.schemaVersion as number) < 1) return false;
  return isRecord(value.payload);
}

export {
  createSyntheticPlaybackAuthorizationResponse,
  isPlaybackAuthorizationResponse,
  parsePlaybackAuthorizationRequest,
} from "./playback.js";
export type {
  PlaybackAuthorizationError,
  PlaybackAuthorizationRequest,
  PlaybackAuthorizationResponse,
  SyntheticPlaybackExpiryConfig,
} from "./playback.js";

export type { AdminUniverse, MediaCategory, AdminEpisode, AdminSeason, AdminWork, AdminMedia, AdminCatalog } from "./admin-catalog.js";

export { universeTemplates } from "./admin-catalog.js";
export type { AdminBatchWork, AdminBatchResult, MediaAttachment, MediaProvenance, MediaRendition } from "./admin-catalog.js";

export { bunnyEnvironments } from "./admin-catalog.js";
export type { BunnyEnvironment, BunnyLibrary, BunnyCollection, BunnyVideo, BunnyCollectionVideos } from "./admin-catalog.js";
