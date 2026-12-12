import test from "node:test";
import assert from "node:assert/strict";
import { assertProviderAllowed } from "./contracts.js";
import { ChannelMock, MediaMock, MetadataMock, PaymentMock } from "./mock.js";

test("payment mock is deterministic and idempotent by key", async () => {
  const mock = new PaymentMock();
  assert.deepEqual(await mock.createIntent("order-1"), await mock.createIntent("order-1"));
});

test("media, channel and metadata mocks return isolated fixtures", async () => {
  assert.equal((await new MediaMock().createAsset("episode-1")).status, "registered");
  const channel = new ChannelMock();
  await channel.send("test-recipient", "hello");
  assert.equal(channel.messages.length, 1);
  assert.deepEqual(await new MetadataMock({ "tv-1": "Synthetic title" }).lookup("tv-1"), { externalId: "tv-1", title: "Synthetic title" });
});

test("production rejects mock adapters", () => {
  assert.throws(() => assertProviderAllowed("production", "mock"), /forbidden/);
  assert.doesNotThrow(() => assertProviderAllowed("test", "mock"));
});
