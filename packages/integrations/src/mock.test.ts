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

test("mock payment creates a realistic checkout and verifies amount-bound idempotent webhook", async () => {
  const mock = new PaymentMock();
  const checkout = await mock.createCheckout({ idempotencyKey: "synthetic-order-1", amount: 990, currency: "BRL", externalReference: "synthetic-intent-1" });
  assert.match(checkout.checkoutUrl, /^http:\/\/localhost\/mock-checkout\//);
  assert.equal(checkout.status, "pending");
  const webhook = await mock.emitPaymentWebhook(checkout.reference);
  assert.deepEqual(webhook.body.data, { id: checkout.reference });
  assert.equal(webhook.body.live_mode, false);
  assert.match(webhook.headers["x-signature"], /^ts=0,v1=[a-f0-9]{64}$/);
  assert.deepEqual(mock.verifyPaymentWebhook(webhook), { verified: true, eventId: webhook.body.id, status: "approved", reference: checkout.reference });
  assert.equal(mock.verifyPaymentWebhook(webhook).status, "approved");
  await assert.rejects(mock.createCheckout({ idempotencyKey: "synthetic-order-1", amount: 1790, currency: "BRL", externalReference: "synthetic-intent-1" }), /different checkout terms/);
  await assert.rejects(mock.createCheckout({ idempotencyKey: "bad", amount: 0, currency: "BRL", externalReference: "synthetic" }), /Invalid mock checkout/);
  const tampered = { ...webhook, signature: "0".repeat(64) };
  assert.deepEqual(mock.verifyPaymentWebhook(tampered), { verified: false });
  assert.equal(webhook.resource.external_reference, "synthetic-intent-1");
  assert.deepEqual(mock.verifyPaymentWebhook({ ...webhook, resource: { ...webhook.resource, status: "rejected" } }), { verified: false });
  assert.deepEqual(mock.verifyPaymentWebhook({ ...webhook, resource: { ...webhook.resource, external_reference: "other" } }), { verified: false });
  await assert.rejects(mock.createCheckout({ idempotencyKey: "synthetic-order-1", amount: 990, currency: "BRL", externalReference: "other" }), /different checkout terms/);
  await mock.createCheckout({ idempotencyKey: "synthetic-order-1", amount: 990, currency: "BRL", externalReference: "synthetic-intent-1" });
  assert.equal(mock.verifyPaymentWebhook(webhook).status, "approved", "checkout retry preserves provider facts");
});

test("Bunny media mock emits actual Stream webhook fields and TUS upload headers", async () => {
  const mock = new MediaMock();
  const asset = await mock.createAsset("synthetic-episode");
  const upload = mock.uploadDescriptor(asset.assetId, 3600);
  assert.equal(upload.endpoint, "https://video.bunnycdn.com/tusupload");
  assert.equal(upload.headers.VideoId, asset.assetId);
  assert.equal(upload.headers.AuthorizationExpire, "3600");
  assert.equal(upload.metadata.filetype, "video/mp4");
  const ready = mock.emitWebhook(asset.assetId, 3);
  assert.deepEqual(Object.keys(ready), ["VideoLibraryId", "VideoGuid", "Status", "EventId", "Timestamp", "IsLiveStreamWebhook"]);
  assert.equal(ready.Status, 3);
  assert.equal(ready.IsLiveStreamWebhook, false);
  assert.throws(() => mock.emitWebhook(asset.assetId, 2), /cannot return/);
  assert.throws(() => mock.uploadDescriptor("unknown", 0), /invalid upload expiry/);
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
