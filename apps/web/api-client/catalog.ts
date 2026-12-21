export type CatalogReadContext = Readonly<{
  scope: string;
  territory: string;
  channel: string;
}>;

export type CatalogWorkSummary = Readonly<{
  id: string;
  slug: string;
  title: string;
}>;

export type CatalogSearchResult = Readonly<{
  items: readonly CatalogWorkSummary[];
  nextCursor: string | null;
}>;

export type CatalogEpisode = Readonly<{
  id: string;
  number: string;
  title: string | null;
  durationMs: number | null;
}>;

export type CatalogSeason = Readonly<{
  id: string;
  number: string;
  title: string | null;
  episodes: readonly CatalogEpisode[];
}>;

export type CatalogWorkDetail = CatalogWorkSummary & Readonly<{
  summary?:string;country?:string;genre?:string;language?:string;cast?:string[];credits?:string;
  year?:number;rating?:string;format?:string;attribution?:string;
  seasons: readonly CatalogSeason[];
}>;

export type CatalogApiFieldErrors = Readonly<Record<string, readonly string[]>>;

export class CatalogApiError extends Error {
  readonly status: number | undefined;
  readonly kind: "http" | "network" | "malformed-response";
  readonly code: string | undefined;
  readonly correlationId: string | undefined;
  readonly fieldErrors: CatalogApiFieldErrors | undefined;

  constructor(
    kind: "http" | "network" | "malformed-response",
    status?: number,
    envelope?: CatalogApiErrorEnvelope
  ) {
    super(envelope?.message ?? (kind === "http" || kind === "network" ? "Catalog request failed" : "Catalog response was invalid"));
    this.name = "CatalogApiError";
    this.kind = kind;
    this.status = status;
    this.code = envelope?.code;
    this.correlationId = envelope?.correlationId;
    this.fieldErrors = envelope?.fieldErrors;
  }
}

type CatalogApiErrorEnvelope = Readonly<{
  code: string;
  message: string;
  correlationId: string;
  fieldErrors?: CatalogApiFieldErrors;
}>;

type RequestOptions = Readonly<{
  baseUrl: string;
  context: CatalogReadContext;
  signal?: AbortSignal;
  fetcher?: typeof fetch;
}>;

export type SearchCatalogOptions = RequestOptions & Readonly<{
  q: string;
  limit?: number;
  cursor?: string;
}>;

export type GetCatalogWorkOptions = RequestOptions & Readonly<{
  id: string;
}>;

export async function searchCatalog(options: SearchCatalogOptions): Promise<CatalogSearchResult> {
  validateBaseUrl(options.baseUrl);
  validateContext(options.context);
  if (typeof options.q !== "string" || options.q.trim().length === 0 || options.q.length > 120) {
    throw new TypeError("Catalog search query must contain 1 to 120 characters");
  }
  if (options.limit !== undefined && (!Number.isSafeInteger(options.limit) || options.limit < 1 || options.limit > 50)) {
    throw new TypeError("Catalog search limit must be between 1 and 50");
  }
  if (options.cursor !== undefined && typeof options.cursor !== "string") {
    throw new TypeError("Catalog cursor must be a string");
  }

  const url = endpoint(options.baseUrl, "/api/v1/search");
  url.searchParams.set("q", options.q);
  addContext(url, options.context);
  if (options.limit !== undefined) url.searchParams.set("limit", String(options.limit));
  if (options.cursor !== undefined) url.searchParams.set("cursor", options.cursor);

  const payload: unknown = await requestJson(url, options);
  return parseSearchResult(payload);
}

export async function getCatalogWork(options: GetCatalogWorkOptions): Promise<CatalogWorkDetail> {
  validateBaseUrl(options.baseUrl);
  validateContext(options.context);
  if (!isHanaId(options.id)) throw new TypeError("Catalog work ID must be a canonical UUID string");

  const url = endpoint(options.baseUrl, `/api/v1/catalog/works/${encodeURIComponent(options.id)}`);
  addContext(url, options.context);
  const payload: unknown = await requestJson(url, options);
  return parseWorkDetail(payload);
}

function validateBaseUrl(baseUrl: string): void {
  try {
    const url = new URL(baseUrl);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) throw new Error();
  } catch {
    throw new TypeError("A valid catalog API base URL is required");
  }
}

function validateContext(context: CatalogReadContext): void {
  if (!context || ![context.scope, context.territory, context.channel].every(
    value => typeof value === "string" && value.trim().length > 0 && value.length <= 120
  )) throw new TypeError("Catalog scope, territory, and channel are required");
}

function endpoint(baseUrl: string, path: string): URL {
  return new URL(path, baseUrl);
}

function addContext(url: URL, context: CatalogReadContext): void {
  url.searchParams.set("scope", context.scope);
  url.searchParams.set("territory", context.territory);
  url.searchParams.set("channel", context.channel);
}

async function requestJson(url: URL, options: RequestOptions): Promise<unknown> {
  const fetcher = options.fetcher ?? fetch;
  let response: Response;
  try {
    response = await fetcher(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: options.signal
    });
  } catch (error) {
    if (options.signal?.aborted || (error instanceof Error && error.name === "AbortError")) {
      throw catalogAbortError();
    }
    throw new CatalogApiError("network");
  }
  if (!response.ok) {
    let errorPayload: unknown;
    try {
      errorPayload = await response.json() as unknown;
    } catch (error) {
      if (isAbortError(error)) throw catalogAbortError();
    }
    const envelope = parseApiErrorEnvelope(errorPayload);
    throw new CatalogApiError("http", response.status, envelope);
  }
  try {
    return await response.json() as unknown;
  } catch (error) {
    if (isAbortError(error)) throw catalogAbortError();
    throw new CatalogApiError("malformed-response", response.status);
  }
}

function catalogAbortError(): DOMException {
  return new DOMException("Catalog request was cancelled", "AbortError");
}

function isAbortError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && error.name === "AbortError";
}

function parseApiErrorEnvelope(value: unknown): CatalogApiErrorEnvelope | undefined {
  if (!isRecord(value) || !isNonEmptyString(value.code) || !isNonEmptyString(value.message) || !isNonEmptyString(value.correlationId)) {
    return undefined;
  }
  let fieldErrors: CatalogApiFieldErrors | undefined;
  if (value.fieldErrors !== undefined) {
    if (!isRecord(value.fieldErrors)) return undefined;
    const entries = Object.entries(value.fieldErrors);
    if (!entries.every(([, messages]) => Array.isArray(messages) && messages.every(isString))) return undefined;
    fieldErrors = Object.fromEntries(entries.map(([field, messages]) => [field, [...messages as string[]]]));
  }
  return {
    code: value.code,
    message: value.message,
    correlationId: value.correlationId,
    ...(fieldErrors === undefined ? {} : { fieldErrors })
  };
}

function parseSearchResult(value: unknown): CatalogSearchResult {
  if (!isRecord(value) || !Array.isArray(value.items) || !(value.nextCursor === null || typeof value.nextCursor === "string")) {
    throw new CatalogApiError("malformed-response");
  }
  const items = value.items.map(item => {
    if (!isRecord(item) || !isHanaId(item.id) || !isString(item.slug) || !isString(item.title)) {
      throw new CatalogApiError("malformed-response");
    }
    return { id: item.id, slug: item.slug, title: item.title };
  });
  return { items, nextCursor: value.nextCursor };
}

function parseWorkDetail(value: unknown): CatalogWorkDetail {
  if (!isRecord(value) || !isHanaId(value.id) || !isString(value.slug) || !isString(value.title) || !Array.isArray(value.seasons)) {
    throw new CatalogApiError("malformed-response");
  }
  const seasons = value.seasons.map(season => {
    if (!isRecord(season) || !isHanaId(season.id) || !isString(season.number) || !isNullableString(season.title) || !Array.isArray(season.episodes)) {
      throw new CatalogApiError("malformed-response");
    }
    const episodes = season.episodes.map(episode => {
      if (!isRecord(episode) || !isHanaId(episode.id) || !isString(episode.number) || !isNullableString(episode.title) || !isNullableDuration(episode.durationMs)) {
        throw new CatalogApiError("malformed-response");
      }
      return { id: episode.id, number: episode.number, title: episode.title, durationMs: episode.durationMs };
    });
    return { id: season.id, number: season.number, title: season.title, episodes };
  });
  const metadata:Record<string,string>={};
  for(const key of ["summary","country","genre","language","rating","credits","format","attribution"]){
    if(typeof value[key]==="string"&&value[key])metadata[key]=value[key] as string;
  }
  return { id: value.id, slug: value.slug, title: value.title, seasons,...metadata,
    ...(typeof value.cast==="string"&&value.cast?{cast:value.cast.split(",").map(name=>name.trim()).filter(Boolean)}:{}),
    ...(typeof value.year==="string"&&/^\d{4}$/.test(value.year)?{year:Number(value.year)}:{}) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isHanaId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function isNonEmptyString(value: unknown): value is string {
  return isString(value) && value.trim().length > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || isString(value);
}

function isNullableDuration(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isSafeInteger(value) && value >= 0);
}

async function readCatalog(options:RequestOptions,path:string,params:Record<string,string>={}){
  validateBaseUrl(options.baseUrl);
  validateContext(options.context);
  const url=endpoint(options.baseUrl,"/api/v1/catalog/"+path);
  addContext(url,options.context);
  for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
  return requestJson(url,options);
}
export async function workBySlug(options:RequestOptions,slug:string){
  if(!/^[\p{L}\p{N}_.-]{1,180}$/u.test(slug) || [".",".."].includes(slug))throw new TypeError("Invalid slug");
  return parseWorkDetail(await readCatalog(options,"by-slug/"+encodeURIComponent(slug)));
}
export async function catalogHome(options:RequestOptions){
  const data=await readCatalog(options,"home");
  if(!isRecord(data)||!Array.isArray(data.shelves)||!Array.isArray(data.stage))throw new CatalogApiError("malformed-response");
  const works=new Map<string,CatalogWorkSummary>();
  function add(list:unknown){
    const {items}=parseSearchResult({items:list,nextCursor:null});
    for(const w of items){
      if(!/^[\p{L}\p{N}_.-]+$/u.test(w.slug)||[".",".."].includes(w.slug))throw new CatalogApiError("malformed-response");
      works.set(w.id,w);
    }
    return [...new Set(items.map(w=>w.id))];
  }
  const stage=add(data.stage);
  const shelves=data.shelves.map(row=>{
    if(!isRecord(row)||!isNonEmptyString(row.title))throw new CatalogApiError("malformed-response");
    return {title:row.title,ids:add(row.items)};
  });
  return {works:[...works.values()].map(w=>({...w,seasons:[]})),curation:{stage,shelves}};
}
export async function catalogCards(options:RequestOptions,ids:string[],episodes:string[]){
  const data=await readCatalog(options,"cards",{ids:ids.join(","),...(episodes.length?{episodes:episodes.join(",")}:{})});
  if(!isRecord(data)||!Array.isArray(data.items)||data.items.length>12)throw new CatalogApiError("malformed-response");
  const result=new Map<string,{title:string;slug:string;episodeId?:string;episodeLabel?:string}>();
  for(const row of data.items){
    if(!isRecord(row)||!isHanaId(row.id)||!ids.includes(row.id)||!isNonEmptyString(row.title)||
      !isString(row.slug)||!/^[\p{L}\p{N}_.-]+$/u.test(row.slug)||[".",".."].includes(row.slug))continue;
    result.set(row.id,{title:row.title,slug:row.slug,
      ...(isHanaId(row.episodeId)&&isString(row.episodeLabel)?{episodeId:row.episodeId,episodeLabel:row.episodeLabel}:{})});
  }
  return result;
}
