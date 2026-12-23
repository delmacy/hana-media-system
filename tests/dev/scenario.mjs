import { createHmac } from "node:crypto";
import { ChannelMock, MediaMock, MetadataMock, PaymentMock } from "@hana/integrations";

function id(n) {
  return "10000000-0000-4000-8000-" + String(n).padStart(12, "0");
}

export function scenario() {
  if (process.env.NODE_ENV !== "test" || process.env.APP_ENV === "production") throw new Error("DEV only");
  let instant = Date.parse("2028-01-31T15:00:00.000Z");
  const now = () => new Date(instant);
  const work = {
    id: id(10), title: "Jardim de teste", universe: "doramas", type: "series", genres: ["drama"],
    origin: "synthetic", collectionId: id(11), seasonId: id(12),
    episodes: [1, 2, 3].map(number => ({
      id: id(20 + number), number, mediaId: id(30 + number),
      license: { id: id(40 + number), territory: "ZZ", until: "2028-04-01T00:00:00.000Z" },
    })),
    attachments: [
      { id: id(51), category: "trailer", target: id(10), until: "2027-01-01T00:00:00.000Z" },
      { id: id(52), category: "thumbnail", target: id(10) },
      { id: id(53), category: "subtitles", target: id(21) },
      { id: id(54), category: "behind-the-scenes", target: null },
    ],
  };
  const order = {
    id: id(61), accountId: id(62), offerVersionId: id(63), orderKey: "dev-order",
    amountMinor: "990", currency: "BRL", provider: "mock", providerContext: "dev",
    providerIntentRef: null, status: "pending",
  };
  return {
    now, work, order, channel: new ChannelMock(), media: new MediaMock(),
    metadata: new MetadataMock({ [work.id]: work.title }),
    payments: new PaymentMock(undefined, undefined, now),
    advance(ms) {
      if (!Number.isSafeInteger(ms) || ms < 0 || !Number.isFinite(new Date(instant + ms).getTime())) {
        throw new RangeError("Invalid clock increment");
      }
      instant += ms;
    },
    launchTelegram(token) {
      const data = new URLSearchParams({
        auth_date: String(Math.floor(instant / 1000)), query_id: id(71), user: JSON.stringify({ id: 9001 }),
      });
      const key = createHmac("sha256", "WebAppData").update(token).digest();
      const payload = Array.from(data, ([k, v]) => k + "=" + v).join("\n");
      data.set("hash", createHmac("sha256", key).update(payload).digest("hex"));
      return data.toString();
    },
  };
}
