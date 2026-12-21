import type { ProviderEnvironment } from "./contracts.js";

export type FreeMediaSource = "internet-archive";
export type FreeMediaRights = "public-domain" | "creative-commons" | "unknown";
export type FreeMediaSearchQuery = {
  readonly text: string;
  readonly page?: number;
  readonly rows?: number;
};
export type FreeMediaCandidate = {
  readonly source: FreeMediaSource;
  readonly externalId: string;
  readonly title: string;
  readonly description: string | null;
  readonly rights: FreeMediaRights;
  readonly importable: boolean;
  readonly landingUrl: string;
  readonly year: number | null;
  readonly durationSeconds: number | null;
};
export type FreeMediaSearchResult = {
  readonly source: FreeMediaSource;
  readonly page: number;
  readonly rows: number;
  readonly total: number;
  readonly results: readonly FreeMediaCandidate[];
};

export type FreeMediaGatewayOptions = {
  readonly environment: ProviderEnvironment;
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
};

const INTERNET_ARCHIVE_ORIGIN = "https://archive.org";
const DEFAULT_TIMEOUT_MS = 10_000;

function positiveInteger(value: unknown, fallback: number, maximum: number): number {
  if (value === undefined) return fallback;
  if (!Number.isSafeInteger(value) || (value as number) < 1 || (value as number) > maximum) throw new TypeError("Pagination value is invalid");
  return value as number;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function number(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim())) return Number(value);
  return null;
}

function rights(value: unknown): FreeMediaRights {
  const normalized = text(value)?.toLowerCase() ?? "";
  if (normalized.includes("public domain") || normalized.includes("public-domain")) return "public-domain";
  if (normalized.includes("creative commons") || /\bcc[- ]?(by|0|nc|nd|sa)?\b/.test(normalized)) return "creative-commons";
  return "unknown";
}

function candidate(value: unknown): FreeMediaCandidate | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  const externalId = text(item.identifier);
  const title = text(item.title);
  if (!externalId || !title) return null;
  const itemRights = rights(item.rights ?? item.licenseurl ?? item.license);
  return {
    source: "internet-archive",
    externalId,
    title,
    description: text(item.description),
    rights: itemRights,
    importable: itemRights !== "unknown",
    landingUrl: `${INTERNET_ARCHIVE_ORIGIN}/details/${encodeURIComponent(externalId)}`,
    year: number(item.year),
    durationSeconds: number(item.length),
  };
}

export class FreeMediaGateway {
  private readonly fetcher: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly options: FreeMediaGatewayOptions) {
    if (options.environment === "production" && process.env.HANA_FREE_MEDIA_GATEWAY_ENABLED !== "1") throw new Error("Free media gateway is disabled in production");
    this.fetcher = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    if (!Number.isSafeInteger(this.timeoutMs) || this.timeoutMs < 1000 || this.timeoutMs > 30_000) throw new RangeError("Gateway timeout is invalid");
  }

  async search(query: FreeMediaSearchQuery): Promise<FreeMediaSearchResult> {
    const searchText = text(query.text);
    if (!searchText || searchText.length > 200) throw new TypeError("Search text is required and must be at most 200 characters");
    const page = positiveInteger(query.page, 1, 10_000);
    const rows = positiveInteger(query.rows, 20, 50);
    const url = new URL("/advancedsearch.php", INTERNET_ARCHIVE_ORIGIN);
    url.searchParams.set("q", `mediatype:(movies OR video) AND title:(${searchText})`);
    url.searchParams.set("fl[]", "identifier");
    url.searchParams.append("fl[]", "title");
    url.searchParams.append("fl[]", "description");
    url.searchParams.append("fl[]", "rights");
    url.searchParams.append("fl[]", "licenseurl");
    url.searchParams.append("fl[]", "year");
    url.searchParams.append("fl[]", "length");
    url.searchParams.set("rows", String(rows));
    url.searchParams.set("page", String(page));
    url.searchParams.set("output", "json");
    let response: Response;
    try {
      response = await this.fetcher(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(this.timeoutMs) });
    } catch {
      throw new Error("Free media source is unavailable");
    }
    if (!response.ok) throw new Error(`Free media source returned HTTP ${response.status}`);
    let payload: unknown;
    try { payload = await response.json(); } catch { throw new Error("Free media source returned invalid JSON"); }
    const value = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
    const responseData = value.response && typeof value.response === "object" ? value.response as Record<string, unknown> : {};
    const docs = Array.isArray(responseData.docs) ? responseData.docs.map(candidate).filter((item): item is FreeMediaCandidate => item !== null) : [];
    return { source: "internet-archive", page, rows, total: number(responseData.numFound) ?? docs.length, results: docs };
  }
}
