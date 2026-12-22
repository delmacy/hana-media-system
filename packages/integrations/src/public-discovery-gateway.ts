import type { ProviderEnvironment } from "./contracts.js";

export type DiscoveryRights = "public-domain" | "creative-commons" | "unknown";
export type DiscoveryCandidate = {
  readonly source: "public-web" | "telegram" | "whatsapp";
  readonly externalId: string;
  readonly title: string;
  readonly description: string | null;
  readonly landingUrl: string;
  readonly rights: DiscoveryRights;
  readonly importable: boolean;
  readonly mediaUrls: readonly string[];
};

type Fetcher = typeof fetch;
type WebGatewayOptions = {
  readonly environment: ProviderEnvironment;
  readonly allowedHosts: readonly string[];
  readonly fetch?: Fetcher;
  readonly timeoutMs?: number;
};

const meta = (html: string, property: string): string | null => {
  const pattern = new RegExp(`<meta\\s+(?:[^>]*?\\s)?(?:property|name)=["']${property}["'][^>]*?content=["']([^"']*)["'][^>]*>`, "i");
  const reverse = new RegExp(`<meta\\s+(?:[^>]*?\\s)?content=["']([^"']*)["'][^>]*?(?:property|name)=["']${property}["'][^>]*>`, "i");
  return (pattern.exec(html)?.[1] ?? reverse.exec(html)?.[1] ?? null)?.trim() || null;
};

function rights(value: string | null): DiscoveryRights {
  const normalized = value?.toLowerCase() ?? "";
  if (normalized.includes("public domain") || normalized.includes("public-domain")) return "public-domain";
  if (normalized.includes("creative commons") || /\\bcc[- ]?(by|0|nc|nd|sa)?\\b/.test(normalized)) return "creative-commons";
  return "unknown";
}

function ensureHost(url: URL, allowedHosts: readonly string[], environment: ProviderEnvironment): void {
  if (url.protocol !== "https:" && environment === "production") throw new Error("Public discovery requires HTTPS in production");
  if (!allowedHosts.some(host => host.toLowerCase() === url.hostname.toLowerCase())) throw new Error("Discovery host is not allowlisted");
}

export class PublicWebDiscoveryGateway {
  private readonly fetcher: Fetcher;
  private readonly timeoutMs: number;
  constructor(private readonly options: WebGatewayOptions) {
    this.fetcher = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 10_000;
    if (!options.allowedHosts.length) throw new Error("At least one discovery host must be allowlisted");
    if (!Number.isSafeInteger(this.timeoutMs) || this.timeoutMs < 1000 || this.timeoutMs > 30_000) throw new RangeError("Discovery timeout is invalid");
  }

  async inspect(input: string): Promise<DiscoveryCandidate> {
    let url: URL;
    try { url = new URL(input); } catch { throw new TypeError("Discovery URL is invalid"); }
    ensureHost(url, this.options.allowedHosts, this.options.environment);
    const robotsUrl = new URL("/robots.txt", url.origin);
    const robots = await this.request(robotsUrl);
    if (!robots.ok) throw new Error("robots.txt could not be verified");
    if (robots.text.split(/\r?\n/).some(line => /^disallow:\s*\/$/i.test(line.trim()))) throw new Error("Site disallows discovery");
    const response = await this.request(url);
    if (!response.ok) throw new Error(`Discovery page returned HTTP ${response.status}`);
    const html = response.text;
    const title = meta(html, "og:title") ?? /<title[^>]*>([^<]+)<\/title>/i.exec(html)?.[1]?.trim();
    if (!title) throw new Error("Discovery page has no title");
    const description = meta(html, "description") ?? meta(html, "og:description");
    const license = meta(html, "license") ?? meta(html, "dcterms.rights");
    const mediaUrls = [...html.matchAll(/<video[^>]+src=["']([^"']+)["']/gi)].map(match => new URL(match[1]!, url).toString()).filter(media => new URL(media).protocol === "https:");
    const itemRights = rights(license);
    return { source: "public-web", externalId: url.toString(), title, description, landingUrl: url.toString(), rights: itemRights, importable: itemRights !== "unknown", mediaUrls };
  }

  private async request(url: URL): Promise<{ ok: boolean; status: number; text: string }> {
    try {
      const response = await this.fetcher(url, { headers: { Accept: "text/html,text/plain;q=0.8" }, signal: AbortSignal.timeout(this.timeoutMs) });
      return { ok: response.ok, status: response.status, text: await response.text() };
    } catch { throw new Error("Discovery source is unavailable"); }
  }
}

export type TelegramChannelPost = { readonly chat: { readonly id: number; readonly type: string; readonly title?: string }; readonly message_id: number; readonly date: number; readonly text?: string; readonly caption?: string; readonly video?: { readonly file_id: string; readonly file_name?: string; readonly duration?: number } };
export type TelegramUpdate = { readonly channel_post?: TelegramChannelPost };
export type TelegramGatewayOptions = { readonly allowedChatIds: ReadonlySet<number> };

/** Consumes official Bot API channel_post updates; it does not scrape private chats or backfill history. */
export class TelegramBotDiscoveryGateway {
  constructor(private readonly options: TelegramGatewayOptions) {
    if (!options.allowedChatIds.size) throw new Error("At least one Telegram channel must be allowlisted");
  }
  ingest(update: unknown): DiscoveryCandidate | null {
    if (!update || typeof update !== "object") return null;
    const post = (update as TelegramUpdate).channel_post;
    if (!post || post.chat.type !== "channel" || !this.options.allowedChatIds.has(post.chat.id)) return null;
    const title = post.text?.trim() || post.caption?.trim() || post.video?.file_name?.trim();
    if (!title) return null;
    const externalId = `telegram:${post.chat.id}:${post.message_id}`;
    return { source: "telegram", externalId, title, description: post.caption?.trim() || null, landingUrl: `https://t.me/c/${String(Math.abs(post.chat.id)).replace(/^100/, "")}/${post.message_id}`, rights: "unknown", importable: false, mediaUrls: [] };
  }
}

export type WhatsAppMessage = {
  readonly id: string;
  readonly from: string;
  readonly timestamp?: string;
  readonly type: string;
  readonly text?: { readonly body?: string };
  readonly image?: { readonly caption?: string };
  readonly video?: { readonly caption?: string; readonly id?: string };
  readonly document?: { readonly caption?: string; readonly filename?: string; readonly id?: string };
};
export type WhatsAppWebhook = { readonly entry?: readonly { readonly changes?: readonly { readonly value?: { readonly messages?: readonly WhatsAppMessage[] } }[] }[] };
export type WhatsAppGatewayOptions = { readonly allowedSenderIds: ReadonlySet<string> };

/** Consumes authorized WhatsApp Cloud webhook messages as discovery metadata only. */
export class WhatsAppDiscoveryGateway {
  constructor(private readonly options: WhatsAppGatewayOptions) {
    if (!options.allowedSenderIds.size) throw new Error("At least one WhatsApp sender must be allowlisted");
  }
  ingest(update: unknown): DiscoveryCandidate | null {
    if (!update || typeof update !== "object") return null;
    const entries = (update as WhatsAppWebhook).entry ?? [];
    const message = entries.flatMap(entry => entry.changes ?? []).flatMap(change => change.value?.messages ?? [])
      .find(item => this.options.allowedSenderIds.has(item.from));
    if (!message || !message.id) return null;
    const title = message.text?.body?.trim() || message.image?.caption?.trim() || message.video?.caption?.trim() || message.document?.caption?.trim() || message.document?.filename?.trim();
    if (!title) return null;
    return { source: "whatsapp", externalId: `whatsapp:${message.from}:${message.id}`, title, description: null, landingUrl: `https://wa.me/${message.from}`, rights: "unknown", importable: false, mediaUrls: [] };
  }
}
