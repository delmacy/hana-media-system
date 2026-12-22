import test from "node:test";
import assert from "node:assert/strict";
import { PublicWebDiscoveryGateway, TelegramBotDiscoveryGateway, WhatsAppDiscoveryGateway } from "./public-discovery-gateway.js";

test("public web discovery verifies robots and extracts only metadata", async () => {
  const calls: string[] = [];
  const gateway = new PublicWebDiscoveryGateway({ environment: "test", allowedHosts: ["catalog.example"], fetch: async input => {
    const url = String(input); calls.push(url);
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /", { status: 200 });
    return new Response('<html><head><title>Obra livre</title><meta property="og:description" content="Descrição"><meta name="license" content="Creative Commons"></head><body><video src="https://catalog.example/video.mp4"></video></body></html>', { status: 200 });
  } });
  const item = await gateway.inspect("https://catalog.example/obra");
  assert.deepEqual(calls, ["https://catalog.example/robots.txt", "https://catalog.example/obra"]);
  assert.equal(item.title, "Obra livre"); assert.equal(item.rights, "creative-commons"); assert.equal(item.importable, true); assert.deepEqual(item.mediaUrls, ["https://catalog.example/video.mp4"]);
});

test("telegram discovery accepts only allowlisted channel posts", () => {
  const gateway = new TelegramBotDiscoveryGateway({ allowedChatIds: new Set([-100123]) });
  const candidate = gateway.ingest({ channel_post: { chat: { id: -100123, type: "channel" }, message_id: 9, date: 1, caption: "Post público" } });
  assert.equal(candidate?.source, "telegram"); assert.equal(candidate?.importable, false); assert.equal(candidate?.externalId, "telegram:-100123:9");
  assert.equal(gateway.ingest({ channel_post: { chat: { id: -100999, type: "channel" }, message_id: 1, text: "Não permitido" } }), null);
  assert.equal(gateway.ingest({ message: { chat: { id: -100123, type: "group" } } }), null);
});

test("whatsapp discovery accepts only allowlisted webhook senders", () => {
  const gateway = new WhatsAppDiscoveryGateway({ allowedSenderIds: new Set(["5511999999999"]) });
  const candidate = gateway.ingest({ entry: [{ changes: [{ value: { messages: [{ id: "wamid.1", from: "5511999999999", type: "text", text: { body: "Fonte autorizada" } }] } }] }] });
  assert.equal(candidate?.source, "whatsapp");
  assert.equal(candidate?.importable, false);
  assert.equal(gateway.ingest({ entry: [{ changes: [{ value: { messages: [{ id: "wamid.2", from: "5511888888888", type: "text", text: { body: "Não permitido" } }] } }] }] }), null);
});

test("web discovery rejects non-allowlisted hosts and robots denial", async () => {
  const gateway = new PublicWebDiscoveryGateway({ environment: "production", allowedHosts: ["catalog.example"], fetch: async input => {
    if (String(input).endsWith("/robots.txt")) return new Response("User-agent: *\nDisallow: /", { status: 200 });
    return new Response("<title>blocked</title>", { status: 200 });
  } });
  await assert.rejects(gateway.inspect("https://attacker.example/item"), /not allowlisted/);
  await assert.rejects(gateway.inspect("https://catalog.example/item"), /disallows discovery/);
});
