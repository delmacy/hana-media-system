import test from "node:test";
import assert from "node:assert/strict";
import { assertProviderAllowed } from "./contracts.js";
import { ChannelMock, MediaMock, MetadataMock, MockProviderError, PaymentMock } from "./mock.js";
import { signMockPaymentWebhook, type MockPaymentWebhook, type MockPaymentWebhookBody, type MockPaymentResource } from "./payment-webhook.js";

const intent = (overrides: Partial<Parameters<PaymentMock["createCheckout"]>[0]> = {}) => ({
  id: "00000000-0000-4000-8000-000000000101",
  accountId: "00000000-0000-4000-8000-000000000102",
  offerVersionId: "00000000-0000-4000-8000-000000000103",
  amountMinor: "990",
  currency: "BRL",
  orderKey: "synthetic-order-1",
  provider: "mock",
  providerContext: "test-checkout",
  providerIntentRef: null,
  status: "pending" as const,
  ...overrides,
});

const signFixture = (event: MockPaymentWebhook, body: MockPaymentWebhookBody, resource: MockPaymentResource = event.resource): MockPaymentWebhook => ({
  ...event,
  body,
  resource,
  headers: { "x-signature": `ts=0,v1=${signMockPaymentWebhook(body, "local-only-payment-mock-secret")}` },
});

test("payment mock is deterministic and idempotent by key", async () => {
  const mock = new PaymentMock();
  const first = await mock.createIntent("order-1");
  assert.deepEqual(first, await mock.createIntent("order-1"));
  assert.equal((await mock.createIntent("order-2")).reference === first.reference, false);
  assert.equal(first.status, "pending");
});

test("mock checkout repeats the same trusted intent after simulator restart without creating a second reference", async () => {
  const trustedIntent = intent();
  const first = await new PaymentMock().createCheckout(trustedIntent);
  const restarted = new PaymentMock();
  const retry = await restarted.createCheckout({ ...trustedIntent });
  assert.equal(first.reference, retry.reference);
  assert.equal(first.checkoutUrl, retry.checkoutUrl);
  assert.equal(first.externalReference, trustedIntent.id);
  assert.equal(retry.checkoutIntentId, trustedIntent.id);
  assert.equal(retry.amountMinor, trustedIntent.amountMinor);
  assert.match(retry.checkoutUrl, /^https:\/\/payments\.mock\.local\/checkout\//);
});

test("mock checkout rejects conflicting terms for an existing stable order reference", async () => {
  const mock = new PaymentMock();
  await mock.createCheckout(intent());
  await assert.rejects(mock.createCheckout(intent({ amountMinor: "1790" })), /different checkout terms/);
  await assert.rejects(mock.createCheckout(intent({ currency: "USD" })), /different checkout terms/);
  await assert.rejects(mock.createCheckout(intent({ providerContext: "other-context" })), /different checkout terms/);
  await assert.rejects(mock.createCheckout(intent({ providerIntentRef: "different-ref" })), /different checkout terms/);
  await assert.rejects(mock.createCheckout(intent({ status: "paid" })), /Invalid trusted mock checkout intent/);
  await assert.rejects(mock.createCheckout(intent({ currency: "brl" })), /Invalid trusted mock checkout intent/);
  await assert.rejects(mock.createCheckout({ ...intent(), amountMinor: undefined } as unknown as ReturnType<typeof intent>), /Invalid trusted mock checkout intent/);
});

test("verified mock webhook preserves the durable intent and inbox references", async () => {
  const trustedIntent = intent();
  const original = new PaymentMock();
  const checkout = await original.createCheckout(trustedIntent);
  const webhook = await original.emitPaymentWebhook(checkout.reference);
  assert.match(webhook.headers["x-signature"], /^ts=0,v1=[a-f0-9]{64}$/);
  const verified = new PaymentMock().verifyPaymentWebhook(webhook, trustedIntent);
  assert.deepEqual(verified, {
    verified: true,
    eventKey: webhook.body.eventId,
    providerPaymentRef: checkout.reference,
    checkoutIntentId: trustedIntent.id,
    orderKey: trustedIntent.orderKey,
    provider: trustedIntent.provider,
    providerContext: trustedIntent.providerContext,
    amountMinor: trustedIntent.amountMinor,
    currency: trustedIntent.currency,
    status: "confirmed",
  });
});

test("verified pending and rejected mock outcomes remain distinct from confirmation", async () => {
  const trustedIntent = intent();
  const mock = new PaymentMock();
  const checkout = await mock.createCheckout(trustedIntent);
  const pending = mock.verifyPaymentWebhook(await mock.emitPaymentWebhook(checkout.reference, "pending"), trustedIntent);
  const rejected = mock.verifyPaymentWebhook(await mock.emitPaymentWebhook(checkout.reference, "rejected"), trustedIntent);
  assert.ok(pending.verified);
  assert.equal(pending.status, "pending");
  assert.ok(rejected.verified);
  assert.equal(rejected.status, "failed");
});

test("mock webhook rejects an invalid origin before accepting a valid signature", async () => {
  const trustedIntent = intent();
  const mock = new PaymentMock();
  const checkout = await mock.createCheckout(trustedIntent);
  const webhook = await mock.emitPaymentWebhook(checkout.reference);
  assert.deepEqual(mock.verifyPaymentWebhook({ ...webhook, origin: "https://attacker.invalid" }, trustedIntent), { verified: false });
});

test("mock webhook rejects an altered signature and signed body fields changed after signing", async () => {
  const trustedIntent = intent();
  const mock = new PaymentMock();
  const checkout = await mock.createCheckout(trustedIntent);
  const webhook = await mock.emitPaymentWebhook(checkout.reference);
  const badSignature = { ...webhook, headers: { "x-signature": `ts=0,v1=${"0".repeat(64)}` } };
  assert.deepEqual(mock.verifyPaymentWebhook(badSignature, trustedIntent), { verified: false });
  const tamperedBody = { ...webhook, body: { ...webhook.body, amountMinor: "1" } };
  assert.deepEqual(mock.verifyPaymentWebhook(tamperedBody, trustedIntent), { verified: false });
  const tamperedStatus = { ...webhook, body: { ...webhook.body, status: "rejected" as const } };
  assert.deepEqual(mock.verifyPaymentWebhook(tamperedStatus, trustedIntent), { verified: false });
});

test("mock webhook rejects a swapped or modified queried resource", async () => {
  const trustedIntent = intent();
  const mock = new PaymentMock();
  const checkout = await mock.createCheckout(trustedIntent);
  const webhook = await mock.emitPaymentWebhook(checkout.reference);
  assert.deepEqual(mock.verifyPaymentWebhook({ ...webhook, resource: { ...webhook.resource, amountMinor: "1" } }, trustedIntent), { verified: false });
  assert.deepEqual(mock.verifyPaymentWebhook({ ...webhook, resource: { ...webhook.resource, id: "other-resource" } }, trustedIntent), { verified: false });
});

test("mock webhook rejects a legitimately signed resource and event from another equal-value order", async () => {
  const firstIntent = intent();
  const secondIntent = intent({ id: "00000000-0000-4000-8000-000000000201", orderKey: "synthetic-order-2" });
  const firstMock = new PaymentMock();
  const secondMock = new PaymentMock();
  const firstCheckout = await firstMock.createCheckout(firstIntent);
  const secondCheckout = await secondMock.createCheckout(secondIntent);
  assert.notEqual(firstCheckout.reference, secondCheckout.reference);
  const firstWebhook = await firstMock.emitPaymentWebhook(firstCheckout.reference);
  const secondWebhook = await secondMock.emitPaymentWebhook(secondCheckout.reference);
  assert.deepEqual(firstMock.verifyPaymentWebhook({ ...firstWebhook, resource: secondWebhook.resource }, firstIntent), { verified: false });
  assert.deepEqual(firstMock.verifyPaymentWebhook(secondWebhook, firstIntent), { verified: false });
});

test("mock webhook rejects signed conflicts in order, identifier, provider context, amount, currency and status", async () => {
  const trustedIntent = intent();
  const mock = new PaymentMock();
  const checkout = await mock.createCheckout(trustedIntent);
  const webhook = await mock.emitPaymentWebhook(checkout.reference);
  const conflicts: Array<[string, Partial<MockPaymentWebhookBody>]> = [
    ["order key", { orderKey: "other-order" }],
    ["checkout identifier", { id: "other-reference", checkoutReference: "other-reference" }],
    ["account identifier", { accountId: "00000000-0000-4000-8000-000000000999" }],
    ["offer identifier", { offerVersionId: "00000000-0000-4000-8000-000000000999" }],
    ["provider context", { providerContext: "other-context" }],
    ["amount", { amountMinor: "1" }],
    ["currency", { currency: "USD" }],
    ["unrecognized status", { status: "refunded" as MockPaymentWebhookBody["status"] }],
  ];
  for (const [name, changes] of conflicts) {
    const body = { ...webhook.body, ...changes };
    const resource = { ...webhook.resource, ...changes };
    assert.deepEqual(mock.verifyPaymentWebhook(signFixture(webhook, body, resource), trustedIntent), { verified: false }, name);
  }
  assert.deepEqual(mock.verifyPaymentWebhook(webhook, intent({ amountMinor: "1" })), { verified: false }, "trusted amount conflict");
  assert.deepEqual(mock.verifyPaymentWebhook(webhook, intent({ currency: "USD" })), { verified: false }, "trusted currency conflict");
  assert.deepEqual(mock.verifyPaymentWebhook(webhook, intent({ providerContext: "other-context" })), { verified: false }, "trusted provider context conflict");
});

test("mock webhook resource comparison accepts reordered property keys", async () => {
  const trustedIntent = intent();
  const mock = new PaymentMock();
  const checkout = await mock.createCheckout(trustedIntent);
  const webhook = await mock.emitPaymentWebhook(checkout.reference);
  const resource = Object.fromEntries(Object.entries(webhook.resource).reverse()) as MockPaymentResource;
  assert.equal(mock.verifyPaymentWebhook({ ...webhook, resource }, trustedIntent).verified, true);
});

test("mock webhook rejects malformed structures without incidental exceptions", async () => {
  const trustedIntent = intent();
  const mock = new PaymentMock();
  const checkout = await mock.createCheckout(trustedIntent);
  const webhook = await mock.emitPaymentWebhook(checkout.reference);
  const verify = mock.verifyPaymentWebhook.bind(mock);
  for (const malformed of [null, {}, { ...webhook, origin: undefined }, { ...webhook, body: null }, { ...webhook, resource: null }, { ...webhook, headers: null }]) {
    assert.doesNotThrow(() => verify(malformed as MockPaymentWebhook, trustedIntent));
    assert.deepEqual(verify(malformed as MockPaymentWebhook, trustedIntent), { verified: false });
  }
  assert.deepEqual(verify(webhook, { ...trustedIntent, id: undefined } as unknown as typeof trustedIntent), { verified: false });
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
