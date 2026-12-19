import test from "node:test";
import assert from "node:assert/strict";
import {
  createSyntheticPlaybackAuthorizationResponse,
  isApiErrorEnvelope,
  isPlaybackAuthorizationResponse,
  parsePlaybackAuthorizationRequest,
} from "./index.js";

const episodeId = "4e97a742-44da-4c5a-b4d3-936cd477db64";

test("playback request accepts only a canonical episode ID", () => {
  assert.deepEqual(parsePlaybackAuthorizationRequest({ episodeId }), { episodeId });
  assert.throws(() => parsePlaybackAuthorizationRequest(null), /Invalid playback authorization request/);
  assert.throws(() => parsePlaybackAuthorizationRequest([]), /Invalid playback authorization request/);
  assert.throws(() => parsePlaybackAuthorizationRequest({ episodeId: "episode-1" }), /Invalid playback authorization request/);
  assert.throws(() => parsePlaybackAuthorizationRequest({ episodeId, accountId: "eaa06e5c-5f5f-455a-924c-d497d67647c7" }), /Invalid playback authorization request/);
  assert.throws(() => parsePlaybackAuthorizationRequest({ episodeId, universeId: "eaa06e5c-5f5f-455a-924c-d497d67647c7" }), /Invalid playback authorization request/);
});

test("synthetic response has an injected, configurable expiry and no credential or URL", () => {
  const request = parsePlaybackAuthorizationRequest({ episodeId });
  const response = createSyntheticPlaybackAuthorizationResponse(
    request,
    { validityMs: 90_000 },
    () => new Date("2026-12-19T12:00:00.000Z"),
  );

  assert.deepEqual(response, { episodeId, expiresAt: "2026-12-19T12:01:30.000Z" });
  assert.equal(isPlaybackAuthorizationResponse(response), true);
  assert.equal("accountId" in response, false);
  assert.equal("token" in response, false);
  assert.equal("url" in response, false);
  assert.equal(isPlaybackAuthorizationResponse({ ...response, mediaUrl: "https://example.invalid/video" }), false);
  assert.equal(isPlaybackAuthorizationResponse({ episodeId: "episode-1", expiresAt: response.expiresAt }), false);
});

test("synthetic expiry config and clock reject invalid fixtures", () => {
  const request = parsePlaybackAuthorizationRequest({ episodeId });
  assert.throws(() => createSyntheticPlaybackAuthorizationResponse(request, { validityMs: 0 }, () => new Date()), /positive safe integer/);
  assert.throws(() => createSyntheticPlaybackAuthorizationResponse(request, { validityMs: 1 }, () => new Date(Number.NaN)), /valid Date/);
});

test("playback error envelope is the shared generic safe contract", () => {
  const error = { code: "PLAYBACK_UNAVAILABLE", message: "Playback authorization is unavailable", correlationId: "4e97a742-44da-4c5a-b4d3-936cd477db64" };
  assert.equal(isApiErrorEnvelope(error), true);
  assert.equal(isApiErrorEnvelope({ ...error, fieldErrors: { episodeId: ["Invalid episode ID"] } }), true);
  assert.equal(isApiErrorEnvelope({ code: "", message: "Unavailable", correlationId: error.correlationId }), false);
});
