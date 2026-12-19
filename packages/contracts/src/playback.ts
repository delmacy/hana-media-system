import { isHanaId, parseHanaId, type ApiErrorEnvelope, type HanaId } from "./index.js";

/** Proposed request for POST /api/v1/playback/authorizations. Episode scope only. */
export type PlaybackAuthorizationRequest = {
  readonly episodeId: HanaId;
};

/** Proposed response DTO. This shape contains no media locator or playback credential. */
export type PlaybackAuthorizationResponse = {
  readonly episodeId: HanaId;
  /** UTC ISO 8601 instant; the applicable lifetime remains a product/security policy decision. */
  readonly expiresAt: string;
};

/** Endpoint failures use the shared safe ApiErrorEnvelope contract. */
export type PlaybackAuthorizationError = ApiErrorEnvelope;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Parse a strict episode-only body; extra selectors and malformed bodies are rejected. */
export function parsePlaybackAuthorizationRequest(value: unknown): PlaybackAuthorizationRequest {
  if (!isRecord(value) || Object.keys(value).length !== 1 || !isHanaId(value.episodeId)) {
    throw new TypeError("Invalid playback authorization request");
  }
  return { episodeId: parseHanaId(value.episodeId) };
}

function isUtcIsoInstant(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value;
}

/** Validate the proposed response shape without implying that it represents a real grant. */
export function isPlaybackAuthorizationResponse(value: unknown): value is PlaybackAuthorizationResponse {
  return isRecord(value)
    && Object.keys(value).length === 2
    && isHanaId(value.episodeId)
    && isUtcIsoInstant(value.expiresAt);
}

export type SyntheticPlaybackExpiryConfig = {
  /** Synthetic fixture lifetime only; there is deliberately no production default. */
  readonly validityMs: number;
};

/** Build deterministic synthetic DTO data using an injected clock and fixture config. */
export function createSyntheticPlaybackAuthorizationResponse(
  request: PlaybackAuthorizationRequest,
  config: SyntheticPlaybackExpiryConfig,
  now: () => Date,
): PlaybackAuthorizationResponse {
  if (!Number.isSafeInteger(config.validityMs) || config.validityMs <= 0) {
    throw new RangeError("Synthetic validity must be a positive safe integer");
  }
  const issuedAt = now();
  if (!(issuedAt instanceof Date) || !Number.isFinite(issuedAt.getTime())) {
    throw new TypeError("Synthetic clock must return a valid Date");
  }
  return {
    episodeId: request.episodeId,
    expiresAt: new Date(issuedAt.getTime() + config.validityMs).toISOString(),
  };
}
