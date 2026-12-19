import test from "node:test";
import assert from "node:assert/strict";
import { CatalogApiError, getCatalogWork, searchCatalog } from "./catalog.ts";

const context = { scope: "consumer", territory: "BR", channel: "web" } as const;
const workId = "0af76519-7d9c-4d88-bf4f-84d8b4e66157";
const seasonId = "1af76519-7d9c-4d88-bf4f-84d8b4e66157";
const episodeId = "2af76519-7d9c-4d88-bf4f-84d8b4e66157";

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

test("search encodes query and caller context and keeps the server canonical title for alias matches", async () => {
  let requestedUrl = "";
  let requestedInit: RequestInit | undefined;
  const result = await searchCatalog({
    baseUrl: "https://catalog.example",
    context,
    q: "letters & tea",
    fetcher: async (input, init) => {
      requestedUrl = String(input);
      requestedInit = init;
      return jsonResponse({ items: [{ id: workId, slug: "moonlit-station", title: "Moonlit Station" }], nextCursor: null });
    }
  });
  const url = new URL(requestedUrl);
  assert.equal(url.origin, "https://catalog.example");
  assert.equal(url.pathname, "/api/v1/search");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    q: "letters & tea", scope: "consumer", territory: "BR", channel: "web"
  });
  assert.equal(requestedInit?.method, "GET");
  assert.deepEqual(result, { items: [{ id: workId, slug: "moonlit-station", title: "Moonlit Station" }], nextCursor: null });
});

test("search passes optional limit and opaque cursor without changing them", async () => {
  let requestedUrl = "";
  await searchCatalog({
    baseUrl: "https://catalog.example/",
    context,
    q: "orbit",
    limit: 17,
    cursor: "opaque+/=&token",
    fetcher: async input => {
      requestedUrl = String(input);
      return jsonResponse({ items: [], nextCursor: "next/opaque" });
    }
  });
  const url = new URL(requestedUrl);
  assert.equal(url.pathname, "/api/v1/search");
  assert.equal(url.searchParams.get("limit"), "17");
  assert.equal(url.searchParams.get("cursor"), "opaque+/=&token");
});

test("work detail encodes its id and maps only the contracted fields", async () => {
  let requestedUrl = "";
  const result = await getCatalogWork({
    baseUrl: "https://catalog.example",
    context,
    id: workId,
    fetcher: async input => {
      requestedUrl = String(input);
      return jsonResponse({
        id: workId, slug: "moonlit-station", title: "Moonlit Station", facets: ["ignored"],
        seasons: [{
          id: seasonId, number: "1", title: null, extra: true,
          episodes: [{ id: episodeId, number: "01", title: "First Light", durationMs: 1260000, extra: "ignored" }]
        }]
      });
    }
  });
  const url = new URL(requestedUrl);
  assert.equal(url.pathname, `/api/v1/catalog/works/${workId}`);
  assert.deepEqual(Object.fromEntries(url.searchParams), context);
  assert.deepEqual(result, {
    id: workId, slug: "moonlit-station", title: "Moonlit Station",
    seasons: [{ id: seasonId, number: "1", title: null, episodes: [{ id: episodeId, number: "01", title: "First Light", durationMs: 1260000 }] }]
  });
});

test("work ID input must use canonical UUID syntax and is rejected before transport", async () => {
  let called = false;
  await assert.rejects(
    getCatalogWork({ baseUrl: "https://catalog.example", context, id: "work-1", fetcher: async () => { called = true; return jsonResponse({}); } }),
    /canonical UUID/
  );
  assert.equal(called, false);
});

test("search and work response IDs require canonical UUID syntax", async () => {
  const invalidResponses = [
    () => searchCatalog({ baseUrl: "https://catalog.example", context, q: "orbit", fetcher: async () => jsonResponse({ items: [{ id: "work-1", slug: "x", title: "X" }], nextCursor: null }) }),
    () => getCatalogWork({ baseUrl: "https://catalog.example", context, id: workId, fetcher: async () => jsonResponse({ id: "work-1", slug: "x", title: "X", seasons: [] }) }),
    () => getCatalogWork({ baseUrl: "https://catalog.example", context, id: workId, fetcher: async () => jsonResponse({ id: workId, slug: "x", title: "X", seasons: [{ id: "season-1", number: "1", title: null, episodes: [] }] }) }),
    () => getCatalogWork({ baseUrl: "https://catalog.example", context, id: workId, fetcher: async () => jsonResponse({ id: workId, slug: "x", title: "X", seasons: [{ id: seasonId, number: "1", title: null, episodes: [{ id: "episode-1", number: "1", title: null, durationMs: null }] }] }) })
  ];
  for (const request of invalidResponses) {
    await assert.rejects(request(), (error: unknown) => error instanceof CatalogApiError && error.kind === "malformed-response");
  }
});

test("non-2xx responses become safe errors without reading response details", async () => {
  const error = await searchCatalog({
    baseUrl: "https://catalog.example", context, q: "secret query",
    fetcher: async () => new Response("private upstream detail", { status: 503 })
  }).then(() => undefined, rejected => rejected);
  assert.ok(error instanceof CatalogApiError);
  assert.equal(error.kind, "http");
  assert.equal(error.status, 503);
  assert.equal(error.message, "Catalog request failed");
  assert.ok(!error.message.includes("private upstream detail"));
  assert.ok(!error.message.includes("secret query"));
});

test("valid API error envelopes preserve only the typed safe fields", async () => {
  const error = await searchCatalog({
    baseUrl: "https://catalog.example", context, q: "orbit",
    fetcher: async () => jsonResponse({
      code: "INVALID_QUERY", message: "Search query is invalid", correlationId: "request-42",
      fieldErrors: { q: ["Enter a valid query"] }, internal: "must be ignored"
    }, 400)
  }).then(() => undefined, rejected => rejected);
  assert.ok(error instanceof CatalogApiError);
  assert.equal(error.status, 400);
  assert.equal(error.kind, "http");
  assert.equal(error.code, "INVALID_QUERY");
  assert.equal(error.message, "Search query is invalid");
  assert.equal(error.correlationId, "request-42");
  assert.deepEqual(error.fieldErrors, { q: ["Enter a valid query"] });
});

test("malformed API error envelopes fall back without exposing their contents", async () => {
  const bodies = [
    { code: "INVALID", message: "Sensitive upstream text", correlationId: "request-43", fieldErrors: { q: ["safe", 7] } },
    { code: "INVALID", message: "Sensitive upstream text", correlationId: " " },
    { code: "INVALID", message: "Sensitive upstream text", correlationId: "request-44", fieldErrors: "invalid" }
  ];
  for (const body of bodies) {
    const error = await searchCatalog({
      baseUrl: "https://catalog.example", context, q: "private query",
      fetcher: async () => jsonResponse(body, 422)
    }).then(() => undefined, rejected => rejected);
    assert.ok(error instanceof CatalogApiError);
    assert.equal(error.status, 422);
    assert.equal(error.message, "Catalog request failed");
    assert.equal(error.code, undefined);
    assert.equal(error.correlationId, undefined);
    assert.equal(error.fieldErrors, undefined);
    assert.ok(!error.message.includes("Sensitive upstream text"));
    assert.ok(!error.message.includes("private query"));
  }
  const unreadable = await searchCatalog({
    baseUrl: "https://catalog.example", context, q: "orbit",
    fetcher: async () => new Response("secret body", { status: 500 })
  }).then(() => undefined, rejected => rejected);
  assert.ok(unreadable instanceof CatalogApiError);
  assert.equal(unreadable.message, "Catalog request failed");
  assert.equal(unreadable.code, undefined);
});

test("malformed JSON and malformed contract shapes become safe errors", async () => {
  await assert.rejects(
    getCatalogWork({ baseUrl: "https://catalog.example", context, id: workId, fetcher: async () => new Response("not-json") }),
    (error: unknown) => error instanceof CatalogApiError && error.kind === "malformed-response"
  );
  await assert.rejects(
    searchCatalog({ baseUrl: "https://catalog.example", context, q: "orbit", fetcher: async () => jsonResponse({ items: [{ id: "x", slug: "x" }], nextCursor: null }) }),
    (error: unknown) => error instanceof CatalogApiError && error.kind === "malformed-response"
  );
});

test("forwards the caller abort signal to the transport", async () => {
  const controller = new AbortController();
  let forwardedSignal: AbortSignal | null | undefined;
  await searchCatalog({
    baseUrl: "https://catalog.example", context, q: "orbit", signal: controller.signal,
    fetcher: async (_input, init) => {
      forwardedSignal = init?.signal;
      return jsonResponse({ items: [], nextCursor: null });
    }
  });
  assert.equal(forwardedSignal, controller.signal);
});

test("preserves cancellation while translating other transport failures safely", async () => {
  const controller = new AbortController();
  const abort = new DOMException("cancelled", "AbortError");
  await assert.rejects(
    searchCatalog({ baseUrl: "https://catalog.example", context, q: "orbit", signal: controller.signal, fetcher: async () => { throw abort; } }),
    (error: unknown) => error instanceof DOMException && error.name === "AbortError" && error.message === "Catalog request was cancelled"
  );
  const error = await searchCatalog({
    baseUrl: "https://catalog.example", context, q: "private query",
    fetcher: async () => { throw new Error("private query was logged at https://catalog.example"); }
  }).then(() => undefined, rejected => rejected);
  assert.ok(error instanceof CatalogApiError);
  assert.equal(error.kind, "network");
  assert.equal(error.message, "Catalog request failed");
});

test("normalizes AbortError while reading success and error response bodies", async () => {
  const responseWithAbort = (status: number): Response => {
    const response = new Response(null, { status });
    Object.defineProperty(response, "json", { value: async () => { throw new DOMException("sensitive body detail", "AbortError"); } });
    return response;
  };
  for (const status of [200, 503]) {
    await assert.rejects(
      searchCatalog({ baseUrl: "https://catalog.example", context, q: "orbit", fetcher: async () => responseWithAbort(status) }),
      (error: unknown) => error instanceof DOMException && error.name === "AbortError" && error.message === "Catalog request was cancelled"
    );
  }
});
