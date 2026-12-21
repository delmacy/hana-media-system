import test from "node:test";
import assert from "node:assert/strict";
import { FreeMediaGateway } from "./free-media-gateway.js";

test("free media gateway queries the allowlisted archive and classifies rights", async () => {
  let requested: URL | undefined;
  const gateway = new FreeMediaGateway({
    environment: "test",
    fetch: async (input) => {
      requested = new URL(String(input));
      return new Response(JSON.stringify({ response: { numFound: 2, docs: [
        { identifier: "public-film", title: "Public Film", rights: "Public Domain", year: "1920", length: "61" },
        { identifier: "unknown-film", title: "Unknown Film", description: "Needs review" },
      ] } }), { status: 200, headers: { "content-type": "application/json" } });
    },
  });
  const result = await gateway.search({ text: "public film", rows: 2 });
  assert.equal(requested?.origin, "https://archive.org");
  assert.equal(requested?.pathname, "/advancedsearch.php");
  assert.equal(requested?.searchParams.get("rows"), "2");
  assert.equal(result.total, 2);
  assert.equal(result.results[0]?.importable, true);
  assert.equal(result.results[0]?.rights, "public-domain");
  assert.equal(result.results[1]?.importable, false);
  assert.equal(result.results[1]?.landingUrl, "https://archive.org/details/unknown-film");
});

test("free media gateway fails closed in production unless explicitly enabled", () => {
  const prior = process.env.HANA_FREE_MEDIA_GATEWAY_ENABLED;
  delete process.env.HANA_FREE_MEDIA_GATEWAY_ENABLED;
  try { assert.throws(() => new FreeMediaGateway({ environment: "production" }), /disabled in production/); }
  finally { if (prior === undefined) delete process.env.HANA_FREE_MEDIA_GATEWAY_ENABLED; else process.env.HANA_FREE_MEDIA_GATEWAY_ENABLED = prior; }
});
