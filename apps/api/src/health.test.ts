import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApi } from "./main";
import { healthStatus, readinessStatus } from "./health";
import { ApiErrorFilter } from "./api-error.filter";
import type { ArgumentsHost } from "@nestjs/common";

test("legacy health and liveness are independent of database configuration", async () => {
  const app = await createApi();
  try {
    await app.listen(0, "127.0.0.1");
    const address = app.getHttpServer().address() as AddressInfo;
    const base = `http://127.0.0.1:${address.port}`;
    const [legacy, live] = await Promise.all([fetch(`${base}/health`), fetch(`${base}/health/live`)]);
    assert.deepEqual(await legacy.json(), healthStatus());
    assert.deepEqual(await live.json(), healthStatus());
  } finally {
    await app.close();
  }
});

test("readiness checks both stores without returning connection details", async () => {
  const result = await readinessStatus({
    DATABASE_URL: "postgres://private-user:private-password@db.internal/private",
    GRAPH_URI: "neo4j+s://graph.internal",
    GRAPH_USER: "private-user",
    GRAPH_PASSWORD: "private-password",
  }, {
    postgres: async () => true,
    graph: async () => false,
  });
  assert.deepEqual(result, { status: "unavailable", checks: { postgres: true, graph: false } });
  assert.equal(JSON.stringify(result).includes("private-password"), false);
});

test("readiness is ok only when both stores respond", async () => {
  const result = await readinessStatus({
    DATABASE_URL: "postgres://localhost/hana",
    GRAPH_URI: "bolt://localhost:7687",
    GRAPH_USER: "neo4j",
    GRAPH_PASSWORD: "secret",
  }, {
    postgres: async () => true,
    graph: async () => true,
  });
  assert.deepEqual(result, { status: "ok", checks: { postgres: true, graph: true } });
});

test("missing readiness configuration reports unavailable without calling probes", async () => {
  const result = await readinessStatus({}, {
    postgres: async () => assert.fail("PostgreSQL probe must not run without configuration"),
    graph: async () => assert.fail("Graph probe must not run without configuration"),
  });
  assert.deepEqual(result, { status: "unavailable", checks: { postgres: false, graph: false } });
});

test("readiness endpoint returns 503 when either store is not configured", async () => {
  const names = ["DATABASE_URL", "GRAPH_URI", "GRAPH_USER", "GRAPH_PASSWORD"] as const;
  const original = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  for (const name of names) delete process.env[name];
  const app = await createApi();
  try {
    await app.listen(0, "127.0.0.1");
    const address = app.getHttpServer().address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${address.port}/health/ready`);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { status: "unavailable", checks: { postgres: false, graph: false } });
  } finally {
    await app.close();
    for (const name of names) {
      const value = original[name];
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("catalog search validates its public query and fails closed when catalog stores are absent", async () => {
  const names = ["DATABASE_URL", "GRAPH_URI", "GRAPH_USER", "GRAPH_PASSWORD"] as const;
  const original = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  for (const name of names) delete process.env[name];
  const app = await createApi();
  try {
    await app.listen(0, "127.0.0.1");
    const address = app.getHttpServer().address() as AddressInfo;
    const base = `http://127.0.0.1:${address.port}`;
    const invalid = await fetch(`${base}/api/v1/search?q=%20&scope=web-playback&territory=BR&channel=web`);
    assert.equal(invalid.status, 400);
    const unavailable = await fetch(`${base}/api/v1/search?q=Moon&scope=web-playback&territory=BR&channel=web`);
    assert.equal(unavailable.status, 503);
    assert.equal((await unavailable.json() as Record<string, unknown>).code, "INTERNAL_ERROR");
    const curation = await fetch(`${base}/api/v1/catalog/universes/00000000-0000-4000-8000-000000000001/curation?scope=web-playback&territory=BR&channel=web`);
    assert.equal(curation.status, 503);
  } finally {
    await app.close();
    for (const name of names) {
      const value = original[name];
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("readiness converts probe failures to an unavailable result", async () => {
  const result = await readinessStatus({
    DATABASE_URL: "postgres://localhost/hana",
    GRAPH_URI: "bolt://localhost:7687",
    GRAPH_USER: "neo4j",
    GRAPH_PASSWORD: "secret",
  }, {
    postgres: async () => { throw new Error("sensitive database detail"); },
    graph: async () => true,
  });
  assert.deepEqual(result, { status: "unavailable", checks: { postgres: false, graph: true } });
  assert.equal(JSON.stringify(result).includes("sensitive"), false);
});

test("unknown routes return a safe error envelope and replace invalid correlation IDs", async () => {
  const app = await createApi();
  try {
    await app.listen(0, "127.0.0.1");
    const address = app.getHttpServer().address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${address.port}/missing`, {
      headers: { "x-correlation-id": "not-a-uuid" },
    });
    const body = await response.json() as Record<string, unknown>;
    assert.equal(response.status, 404);
    assert.equal(body.code, "NOT_FOUND");
    assert.equal(body.message, "The requested resource was not found.");
    assert.match(String(body.correlationId), /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    assert.equal(response.headers.get("x-correlation-id"), body.correlationId);
    assert.equal("stack" in body, false);
  } finally {
    await app.close();
  }
});

test("unknown routes preserve valid UUID correlation IDs", async () => {
  const app = await createApi();
  const correlationId = "e6570cb4-d713-4e53-8436-21b99df682ad";
  try {
    await app.listen(0, "127.0.0.1");
    const address = app.getHttpServer().address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${address.port}/missing`, {
      headers: { "x-correlation-id": correlationId },
    });
    const body = await response.json() as Record<string, unknown>;
    assert.equal(response.status, 404);
    assert.equal(body.correlationId, correlationId);
    assert.equal(response.headers.get("x-correlation-id"), correlationId);
  } finally {
    await app.close();
  }
});

test("unexpected errors return a generic envelope without exception details", () => {
  let body: unknown;
  let statusCode = 0;
  const headers: Record<string, string> = {};
  const response = {
    setHeader: (name: string, value: string) => { headers[name] = value; },
    status: (code: number) => { statusCode = code; return response; },
    json: (value: unknown) => { body = value; },
  };
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ headers: { "x-correlation-id": "bad" } }),
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  new ApiErrorFilter().catch(new Error("database password leaked"), host);
  assert.equal(statusCode, 500);
  assert.deepEqual(body, {
    code: "INTERNAL_ERROR",
    message: "An internal error occurred.",
    correlationId: headers["x-correlation-id"],
  });
  assert.equal(JSON.stringify(body).includes("password"), false);
});
