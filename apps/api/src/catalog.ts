import { details } from "./editorial-details";
import { BadRequestException, Controller, Get, Injectable, NotFoundException, OnModuleDestroy, Param, Query, ServiceUnavailableException } from "@nestjs/common";
import { isHanaId, parseHanaId } from "@hana/contracts";
import neo4j, { type Driver } from "neo4j-driver";
import { Pool } from "pg";
import { readVisibleCatalogWorksByIds, readEditorialCuration, searchVisibleCatalogWorks, visibleCatalogEpisodeIds, type CatalogReadContext } from "@hana/database";

@Injectable()
export class CatalogReadService implements OnModuleDestroy {
  private readonly pool?: Pool;
  private readonly graph?: Driver;

  constructor() {
    const env = process.env;
    if (env.DATABASE_URL) this.pool = new Pool({ connectionString: env.DATABASE_URL, max: 10, connectionTimeoutMillis: 3_000, statement_timeout: 5_000 });
    if (env.GRAPH_URI && env.GRAPH_USER && env.GRAPH_PASSWORD) this.graph = neo4j.driver(env.GRAPH_URI, neo4j.auth.basic(env.GRAPH_USER, env.GRAPH_PASSWORD), { connectionAcquisitionTimeout: 3_000, maxConnectionPoolSize: 20 });
  }

  private stores(): { pool: Pool; graph: Driver } {
    if (!this.pool || !this.graph) throw new ServiceUnavailableException("Catalog stores are unavailable");
    return { pool: this.pool, graph: this.graph };
  }

  async search(input: CatalogReadContext & { query: string; limit?: number; cursor?: string }) {
    const { pool, graph } = this.stores();
    return searchVisibleCatalogWorks(pool, graph, input);
  }

  async curation(universeId: string, context: CatalogReadContext) {
    const { pool, graph } = this.stores();
    return readEditorialCuration(pool, graph, universeId, context);
  }

  async home(context:CatalogReadContext){
    const {pool}=this.stores();
    const r=await pool.query("SELECT id FROM catalog_universe WHERE code='doramas' AND status='active' AND visibility='public'");
    return r.rows[0]?this.curation(r.rows[0].id,context):{stage:[],shelves:[]};
  }

  async bySlug(slug:string,context:CatalogReadContext){
    const session=this.stores().graph.session();
    try{
      const result=await session.run("MATCH (w:Work {slug:$slug}) WHERE w.tombstonedAt IS NULL RETURN w.id AS id LIMIT 2",{slug});
      if(result.records.length!==1)return null;
      return this.work(result.records[0].get("id") as string,context);
    }finally{await session.close();}
  }

  async cards(ids:string[],episodes:string[],context:CatalogReadContext){
    const {pool,graph}=this.stores();
    const works=await readVisibleCatalogWorksByIds(pool,graph,ids,context);
    const allowed=await visibleCatalogEpisodeIds(pool,episodes,context);
    const labels=new Map<string,{episodeId:string;episodeLabel:string}>();
    if(allowed.size){
      const session=graph.session();
      try{
        const r=await session.run(`MATCH (w:Work)-[:HAS_SEASON]->(s:Season)-[:HAS_EPISODE]->(e:Episode)
          WHERE w.id IN $ids AND e.id IN $episodes AND w.tombstonedAt IS NULL
          AND s.tombstonedAt IS NULL AND e.tombstonedAt IS NULL
          RETURN w.id AS work,e.id AS id,s.number AS season,e.number AS number,e.title AS title`,
          {ids:[...works.keys()],episodes:[...allowed]});
        for(const row of r.records)labels.set(row.get("work"),{episodeId:row.get("id"),
          episodeLabel:"T"+row.get("season")+" · E"+row.get("number")+(row.get("title")?" · "+row.get("title"):"")});
      }finally{await session.close();}
    }
    return {items:[...works.values()].map(w=>({...w,...labels.get(w.id)}))};
  }

  async work(id: string, context: CatalogReadContext) {
    parseHanaId(id);
    const { pool, graph } = this.stores();
    const session = graph.session();
    try {
      const result = await session.run(`MATCH (w:Work {id: $id}) WHERE w.tombstonedAt IS NULL
        OPTIONAL MATCH (w)-[:HAS_SEASON]->(s:Season)
        OPTIONAL MATCH (s)-[:HAS_EPISODE]->(e:Episode)
        RETURN w.id AS id, w.slug AS slug, w.canonicalTitle AS title,w.details AS details,w.summary AS summary,w.country AS country,w.workType AS workType,w.genres AS genres,
          s.id AS seasonId, s.number AS seasonNumber, s.title AS seasonTitle,
          e.id AS episodeId, e.number AS episodeNumber, e.title AS episodeTitle, e.durationMs AS durationMs
        ORDER BY toInteger(s.number),toInteger(e.number),seasonNumber,episodeNumber,episodeId`, { id });
      if (result.records.length === 0) return null;
      const rows = result.records.map((record) => ({
        id: record.get("id") as string, slug: record.get("slug") as string, title: record.get("title") as string,
        seasonId: record.get("seasonId") as string | null, seasonNumber: record.get("seasonNumber") as string | null,
        seasonTitle: record.get("seasonTitle") as string | null, episodeId: record.get("episodeId") as string | null,
        episodeNumber: record.get("episodeNumber") as string | null, episodeTitle: record.get("episodeTitle") as string | null,
        durationMs: record.get("durationMs") === null ? null : (record.get("durationMs")?.toNumber?.() ?? record.get("durationMs")) as number,
      }));
      const episodeIds = rows.flatMap((row) => row.episodeId ? [row.episodeId] : []);
      const visibleEpisodes = await visibleCatalogEpisodeIds(pool, episodeIds, context);
      const seasons = new Map<string, { id: string; number: string; title: string | null; episodes: { id: string; number: string; title: string | null; durationMs: number | null }[] }>();
      for (const row of rows) {
        if (!row.seasonId || !row.seasonNumber || !row.episodeId || !visibleEpisodes.has(row.episodeId)) continue;
        let season = seasons.get(row.seasonId);
        if (!season) { season = { id: row.seasonId, number: row.seasonNumber, title: row.seasonTitle, episodes: [] }; seasons.set(row.seasonId, season); }
        season.episodes.push({ id: row.episodeId, number: row.episodeNumber ?? "", title: row.episodeTitle, durationMs: row.durationMs });
      }
      if (seasons.size === 0) return null;
      const record=result.records[0];
      const editorial=details(record.get("details"));
      for(const [key,field] of [["summary","summary"],["country","country"],["format","workType"]]){const value=record.get(field);if(typeof value==="string")editorial[key]=value;}
      const genres=record.get("genres");if(Array.isArray(genres))editorial.genre=genres.join(", ");
      return { ...editorial,id: rows[0]!.id, slug: rows[0]!.slug, title: rows[0]!.title, seasons: [...seasons.values()] };
    } finally { await session.close(); }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([this.pool?.end(), this.graph?.close()]);
  }
}

function required(query: Record<string, unknown>, key: string): string {
  const value = query[key];
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 120) throw new BadRequestException(`Invalid ${key}`);
  return value.trim();
}

function context(query: Record<string, unknown>): CatalogReadContext {
  return { scope: required(query, "scope"), territory: required(query, "territory"), channel: required(query, "channel") };
}

@Controller("api/v1")
export class CatalogController {
  constructor(private readonly catalog: CatalogReadService) {}

  @Get("search")
  search(@Query() query: Record<string, unknown>) {
    const q = required(query, "q");
    const limitValue = query.limit;
    const limit = limitValue === undefined ? undefined : typeof limitValue === "string" && /^\d+$/.test(limitValue) ? Number(limitValue) : NaN;
    if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1 || limit > 50)) throw new BadRequestException("Invalid limit");
    const cursor = query.cursor;
    if (cursor !== undefined && typeof cursor !== "string") throw new BadRequestException("Invalid cursor");
    return this.catalog.search({ ...context(query), query: q, limit, cursor });
  }

  @Get("catalog/home")
  home(@Query() query:Record<string,unknown>){return this.catalog.home(context(query));}

  @Get("catalog/by-slug/:slug")
  async bySlug(@Param("slug") slug:string,@Query() query:Record<string,unknown>){
    if(!/^[\p{L}\p{N}_.-]{1,180}$/u.test(slug) || [".",".."].includes(slug))throw new BadRequestException();
    const result=await this.catalog.bySlug(slug,context(query));
    if(!result)throw new NotFoundException();
    return result;
  }

  @Get("catalog/cards")
  cards(@Query() query:Record<string,unknown>){
    function ids(raw:unknown){
      if(typeof raw!=="string" || raw.length>444)throw new BadRequestException();
      const list=raw.split(",");
      if(list.length>12 || !list.every(id=>isHanaId(id)))throw new BadRequestException();
      return list;
    }
    return this.catalog.cards(ids(query.ids),query.episodes===undefined?[]:ids(query.episodes),context(query));
  }

  @Get("catalog/works/:id")
  async work(@Param("id") id: string, @Query() query: Record<string, unknown>) {
    if (!isHanaId(id)) throw new BadRequestException("Invalid work ID");
    const result = await this.catalog.work(id, context(query));
    if (!result) throw new NotFoundException();
    return result;
  }

  @Get("catalog/universes/:id/curation")
  async curation(@Param("id") id: string, @Query() query: Record<string, unknown>) {
    if (!isHanaId(id)) throw new BadRequestException("Invalid universe ID");
    return this.catalog.curation(id, context(query));
  }
}
