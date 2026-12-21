import {headers} from "next/headers";
import { notFound } from "next/navigation";
import { catalogHome, workBySlug, getCatalogWork, searchCatalog } from "../../api-client/catalog";
import { resolve, safeDestination, type Screen } from "./model";
import { Cinema } from "./shell";

export type Query = Record<string, string | string[] | undefined>;
function one(value: Query[string]) { return typeof value === "string" ? value : undefined; }

async function catalog(screen: Screen, query: Query) {
  const { HANA_CATALOG_URL: baseUrl, HANA_CATALOG_SCOPE: scope, HANA_CATALOG_TERRITORY: territory, HANA_CATALOG_CHANNEL: channel } = process.env;
  if (!baseUrl || !scope || !territory || !channel) {
    screen.error = "Catálogo indisponível no momento.";
    return;
  }
  const options = { baseUrl, context: {scope,territory,channel}, signal: AbortSignal.timeout(5000) };
  try {
    if (screen.slug) {
      const id=one(query.id);
      const uuid=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
      const lookup=id??(uuid.test(screen.slug)?screen.slug:undefined);
      const w=lookup?await getCatalogWork({...options,id:lookup}):await workBySlug(options,screen.slug);
      if((!lookup||lookup===w.id)&&(w.slug===screen.slug||w.id===screen.slug)){
        screen.works=[w];screen.slug=w.slug;
      }else screen.error="Obra não encontrada.";
    } else if (screen.query) {
      const result = await searchCatalog({...options,q:screen.query,cursor:one(query.cursor)});
      screen.works = result.items.map(w=>({...w,seasons:[]}));
      screen.cursor = result.nextCursor;
    } else if(screen.id!==5)Object.assign(screen,await catalogHome(options));
  } catch { screen.error = "Não foi possível consultar o catálogo. Tente novamente."; }
}
export async function CinemaRoute({parts,query}: {parts:string[];query:Query}) {
  if(process.env.HANA_WEB_ORIGIN&&(await headers()).get("host")!==new URL(process.env.HANA_WEB_ORIGIN).host)notFound();
  const id = resolve(parts);
  if (!id || id === 33) notFound();
  const demo = process.env.NODE_ENV === "development" && process.env.HANA_LIVE_CATALOG !== "1" && !process.env.HANA_IDENTITY_API_URL;
  const screen: Screen = {id, demo, auto:one(query.auto)==="1", works:[], slug: id===3 || id===4 ? parts[1] : undefined,
    episode:parts[2], query:one(query.q)?.trim().slice(0,120), destination:safeDestination(one(query.voltar))};
  if (demo) screen.works = (await import("./demo")).demoWorks();
  else if ([1,2,3,4,5].includes(id)) await catalog(screen,query);
  return <Cinema key={parts.join("/") + ":" + screen.query} screen={screen} />;
}
