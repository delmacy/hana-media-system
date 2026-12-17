import test from "node:test";
import assert from "node:assert/strict";
import { assertProviderAllowed } from "./contracts.js";
import { ChannelMock, LivePixPaymentMock, MediaMock, MetadataMock, MockProviderError, PaymentMock } from "./mock.js";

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

test("LivePix API v2 payment mock mirrors checkout, inbound webhook and detail response", () => {
  const mock = new LivePixPaymentMock();
  const request = { idempotencyKey: "hana-intent-1", amount: 990, currency: "BRL", redirectUrl: "https://hana.example/checkout/return" };
  const checkout = mock.createPayment(request);
  assert.match(checkout.data.redirectUrl, /^https:\/\/checkout\.livepix\.gg\//);
  assert.deepEqual(mock.createPayment(request), checkout);
  assert.throws(() => mock.createPayment({ ...request, amount: 1790 }), /different LivePix payment terms/);
  const event = mock.emitPaymentWebhook(checkout.data.reference);
  assert.deepEqual(event, { userId: "61021c7bdabe5e001225b65b", clientId: "61021c7bdabe5e001225b65c", event: "new", resource: { id: checkout.data.reference, reference: checkout.data.reference, type: "payment" } });
  const detail = mock.getPayment(event.resource.id).data;
  assert.deepEqual({ amount: detail.amount, currency: detail.currency, reference: detail.reference }, { amount: 990, currency: "BRL", reference: checkout.data.reference });
  const expected = { clientId: event.clientId, userId: event.userId, reference: event.resource.reference, amount: 990, currency: "BRL" };
  assert.equal(mock.processPaymentWebhook(event, expected).accepted, true);
  assert.equal(mock.processPaymentWebhook(event, expected).duplicate, true);
  assert.deepEqual(mock.processPaymentWebhook({ ...event, clientId: "other-client" }, expected), { accepted: false, reason: "webhook_mismatch" });
  assert.deepEqual(mock.processPaymentWebhook(event, { ...expected, amount: 1790 }), { accepted: false, reason: "payment_mismatch" });
  assert.throws(() => mock.createPayment({ ...request, amount: 99 }), /integer cents >= 100/);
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
