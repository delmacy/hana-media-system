import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { enqueueNotification, migratePostgres } from "@hana/database";
import { ChannelMock } from "@hana/integrations";
import { dispatchOneNotification } from "./notification-dispatch";

test("production rejects a mock before accessing the queue", async () => {
  await assert.rejects(dispatchOneNotification({} as Pool, { environment: "production", providerName: "mock", provider: new ChannelMock(),
    leaseMs: 1000, maxAttempts: 2, retryDelayMs: 0, resolve: async () => ({ recipient: "test", message: "test" }) }), /forbidden/);
});

test("notification worker retries a failed mock send and records acceptance", { skip: !process.env.DATABASE_URL }, async () => {
  await migratePostgres(process.env.DATABASE_URL!);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const accountId = randomUUID();
  try {
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1,'active')", [accountId]);
    const id = await enqueueNotification(pool, { accountId, eventKey: "worker:" + accountId, templateKey: "test" });
    const options = { environment: "test" as const, providerName: "mock", leaseMs: 60_000, maxAttempts: 2, retryDelayMs: 0,
      resolve: async () => ({ recipient: "synthetic", message: "synthetic notification" }) };
    assert.equal(await dispatchOneNotification(pool, { ...options, provider: new ChannelMock("timeout") }), true);
    const channel = new ChannelMock();
    assert.equal(await dispatchOneNotification(pool, { ...options, provider: channel }), true);
    assert.equal(channel.messages.length, 1);
    assert.equal((await pool.query("SELECT state, attempts FROM notification_outbox WHERE id = $1", [id])).rows[0].state, "accepted");
  } finally {
    await pool.query("DELETE FROM notification_outbox WHERE account_id = $1", [accountId]);
    await pool.query("DELETE FROM identity.accounts WHERE id = $1", [accountId]);
    await pool.end();
  }
});
