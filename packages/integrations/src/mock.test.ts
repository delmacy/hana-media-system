import test from "node:test";
import assert from "node:assert/strict";
import { assertProviderAllowed } from "./contracts.js";
import { ChannelMock, MediaMock, MetadataMock, MockProviderError, PaymentMock } from "./mock.js";

test("payment mock is deterministic and idempotent by key", async () => {
  const mock = new PaymentMock();
  const first = await mock.createIntent("order-1");
  assert.deepEqual(first, await mock.createIntent("order-1"));
  assert.equal((await mock.createIntent("order-2")).reference === first.reference, false);
  assert.equal(first.status, "pending");
});

test("media, channel and metadata mocks return isolated fixtures", async () => {
  const media = new MediaMock();
  const asset = await media.createAsset("episode-1");
  assert.equal(asset.status, "registered");
  assert.deepEqual(await media.createAsset("episode-1"), asset);
  const channel = new ChannelMock();
  await channel.send("test-recipient", "hello");
  assert.equal(channel.messages.length, 1);
  assert.deepEqual(await new MetadataMock({ "tv-1": "Synthetic title" }).lookup("tv-1"), { externalId: "tv-1", title: "Synthetic title" });
});

test("mock timeouts and unavailability are deterministic and do not record side effects", async () => {
  await assert.rejects(new PaymentMock("timeout").createIntent("order-timeout"), (error: unknown) => error instanceof MockProviderError && error.code === "MOCK_TIMEOUT");
  const channel = new ChannelMock("unavailable");
  await assert.rejects(channel.send("test-recipient", "hello"), (error: unknown) => error instanceof MockProviderError && error.provider === "channel");
  assert.deepEqual(channel.messages, []);
  await assert.rejects(new MediaMock("timeout").createAsset("episode-timeout"), (error: unknown) => error instanceof MockProviderError && error.code === "MOCK_TIMEOUT");
  await assert.rejects(new MetadataMock({ "tv-1": "Synthetic title" }, "unavailable").lookup("tv-1"), (error: unknown) => error instanceof MockProviderError && error.code === "MOCK_UNAVAILABLE");
});

test("production rejects mock adapters", () => {
  assert.throws(() => assertProviderAllowed("production", "mock"), /forbidden/);
  assert.doesNotThrow(() => assertProviderAllowed("test", "mock"));
});
