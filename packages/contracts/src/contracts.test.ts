import test from "node:test";
import assert from "node:assert/strict";
import { isApiErrorEnvelope, isHanaId, isIntegrationEvent, parseHanaId } from "./index.js";

const id = "4e97a742-44da-4c5a-b4d3-936cd477db64";

test("HANA IDs accept canonical UUID strings without fixing the generation strategy", () => {
  assert.equal(isHanaId(id), false); // Intentional failure for isolated GATE-00 CI proof; this branch will never merge.
  assert.equal(isHanaId("fixture-1"), false);
  assert.equal(isHanaId(10), false);
  assert.equal(parseHanaId(id), id);
  assert.throws(() => parseHanaId("fixture-1"), /canonical UUID/);
});

test("API error envelope validates required safe fields and optional field errors", () => {
  assert.equal(isApiErrorEnvelope({ code: "NOT_FOUND", message: "Not found", correlationId: "request-42" }), true);
  assert.equal(isApiErrorEnvelope({ code: "INVALID", message: "Invalid input", correlationId: "request-43", fieldErrors: { title: ["Required"] }, future: true }), true);
  assert.equal(isApiErrorEnvelope({ code: "", message: "Invalid", correlationId: "request-44" }), false);
  assert.equal(isApiErrorEnvelope({ code: "INVALID", message: " ", correlationId: "request-44" }), false);
  assert.equal(isApiErrorEnvelope({ code: "INVALID", message: "Invalid", correlationId: "request-44", fieldErrors: { title: [1] } }), false);
  assert.equal(isApiErrorEnvelope(null), false);
});

test("integration events require versioned aggregate identity and object payload", () => {
  const event = { eventId: id, aggregateId: "eaa06e5c-5f5f-455a-924c-d497d67647c7", aggregateType: "Work", revision: 1, type: "catalog.work.updated", schemaVersion: 1, payload: { title: "Synthetic title" } };
  assert.equal(isIntegrationEvent(event), true);
  assert.equal(isIntegrationEvent({ ...event, revision: 0 }), false);
  assert.equal(isIntegrationEvent({ ...event, schemaVersion: 0 }), false);
  assert.equal(isIntegrationEvent({ ...event, aggregateId: "db-node-id" }), false);
  assert.equal(isIntegrationEvent({ ...event, payload: [] }), false);
  assert.equal(isIntegrationEvent({ ...event, payload: null }), false);
});
