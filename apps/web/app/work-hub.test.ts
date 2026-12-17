import test from "node:test";
import assert from "node:assert/strict";
import { canOpenFixturePlayback, getSafeWorkHubReturnPath, getWorkHubFixture, workHubFixtures } from "../features/work-hub/work-hub-model.ts";
import { parsePceReturnState } from "../features/catalog/pce-return.ts";
import { catalogFixtures } from "../features/catalog/fixtures.ts";

test("work hub fixture keeps production state, HANA availability, rights and rating separate", () => {
  const work = getWorkHubFixture("fixture-moonlit-station");
  assert.ok(work);
  assert.equal(work.productionState, "completed");
  assert.equal(work.hanaAvailability, "not-configured");
  assert.equal(work.rightsState, "unverified");
  assert.equal(work.rating, undefined);
  assert.equal(canOpenFixturePlayback(work), false);
});

test("work hub playback requires both verified rights and available publication", () => {
  assert.equal(canOpenFixturePlayback({ hanaAvailability: "available", rightsState: "verified" }), true);
  assert.equal(canOpenFixturePlayback({ hanaAvailability: "available", rightsState: "unverified" }), false);
  assert.equal(canOpenFixturePlayback({ hanaAvailability: "not-configured", rightsState: "verified" }), false);
});

test("work hub fixture relations resolve and unknown IDs stay missing", () => {
  assert.ok(workHubFixtures.every((work) => work.relatedWorkIds.every((id) => Boolean(getWorkHubFixture(id)))));
  assert.equal(getWorkHubFixture("not-a-fixture"), undefined);
});

test("work hub return path rejects external and malformed destinations", () => {
  assert.equal(getSafeWorkHubReturnPath("/dev/catalogo?pais=Jap%C3%A3o&layout=grid"), "/dev/catalogo?pais=Jap%C3%A3o&layout=grid");
  assert.equal(getSafeWorkHubReturnPath("/dev/buscar?q=Letters%20by%20the%20Sea"), "/dev/buscar?q=Letters%20by%20the%20Sea");
  assert.equal(getSafeWorkHubReturnPath("/dev/biblioteca"), "/dev/biblioteca");
  assert.equal(getSafeWorkHubReturnPath("https://example.com"), "/dev/home");
  assert.equal(getSafeWorkHubReturnPath("//example.com"), "/dev/home");
  assert.equal(getSafeWorkHubReturnPath("/dev/catalogo\\\\evil"), "/dev/home");
});

test("work hub return path accepts known local Work Hub routes and still rejects unknown slugs", () => {
  assert.equal(getSafeWorkHubReturnPath("/dev/obra/fixture-moonlit-station"), "/dev/obra/fixture-moonlit-station");
  assert.equal(getSafeWorkHubReturnPath("/dev/obra/fixture-blue-postcard?returnTo=%2Fdev%2Fobra%2Ffixture-moonlit-station"), "/dev/obra/fixture-blue-postcard?returnTo=%2Fdev%2Fobra%2Ffixture-moonlit-station");
  assert.equal(getSafeWorkHubReturnPath("/dev/obra/not-a-fixture"), "/dev/home");
  assert.equal(getSafeWorkHubReturnPath("/dev/obra/%2F%2Fevil.example"), "/dev/home");
});

test("every visible catalog fixture has a local synthetic Work Hub destination", () => {
  assert.deepEqual(workHubFixtures.map(({ work }) => work.id).sort(), catalogFixtures.filter(({ status }) => status === "available").map(({ id }) => id).sort());
});

test("PCE return snapshot accepts only a hub-bound context with finite position", () => {
  const valid = JSON.stringify({ selection: { workId: "fixture-moonlit-station", shelfId: "new", anchorId: "card-new-fixture-moonlit-station", index: 0, scrollX: 0, scrollY: 230, focusId: "work-new-fixture-moonlit-station-select" }, preview: "idle", destination: "hub" });
  assert.equal(parsePceReturnState(valid)?.destination, "hub");
  assert.equal(parsePceReturnState("not json"), null);
  assert.equal(parsePceReturnState(JSON.stringify({ ...JSON.parse(valid), destination: "home" })), null);
  assert.equal(parsePceReturnState(JSON.stringify({ ...JSON.parse(valid), selection: { ...JSON.parse(valid).selection, scrollY: "invalid" } })), null);
});
