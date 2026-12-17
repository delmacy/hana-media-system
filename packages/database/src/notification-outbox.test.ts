import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { enqueueNotification, finishNotification, leaseNotification } from "./notification-outbox.js";

test("notification requests reject unsafe keys", async () => {
  await assert.rejects(enqueueNotification({} as Pool, { accountId: randomUUID(), eventKey: "contains spaces", templateKey: "test" }), /key/);
});

test("PostgreSQL notification outbox deduplicates, leases and retries", { skip: !process.env.DATABASE_URL }, async () => {
  await migratePostgres(process.env.DATABASE_URL!);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const accountId = randomUUID();
  const request = { accountId, eventKey: "synthetic:" + accountId, templateKey: "subscription.updated" };
  try {
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1,'active')", [accountId]);
    const id = await enqueueNotification(pool, request);
    assert.equal(await enqueueNotification(pool, request), id);
    await assert.rejects(enqueueNotification(pool, { ...request, templateKey: "other" }), /conflicts/);
    const lease = await leaseNotification(pool, 60_000, 3);
    assert.ok(lease);
    assert.equal(lease.id, id);
    assert.equal(await finishNotification(pool, lease, { retryAfterMs: 0 }), true);
    assert.equal(await finishNotification(pool, lease, { deliveryId: "stale" }), false);
    const next = await leaseNotification(pool, 60_000, 3);
    assert.ok(next);
    assert.equal(next.attempts, 2);
    assert.equal(await finishNotification(pool, next, { deliveryId: "mock-1" }), true);
    assert.equal((await pool.query("SELECT state FROM notification_outbox WHERE id = $1", [id])).rows[0].state, "accepted");
  } finally {
    await pool.query("DELETE FROM notification_outbox WHERE account_id = $1", [accountId]);
    await pool.query("DELETE FROM identity.accounts WHERE id = $1", [accountId]);
    await pool.end();
  }
});
