import { BadRequestException, Controller, Get, Injectable, NotFoundException, OnModuleDestroy, Param, Query, ServiceUnavailableException } from "@nestjs/common";
import { isHanaId, parseHanaId } from "@hana/contracts";
import neo4j, { type Driver } from "neo4j-driver";
import { Pool } from "pg";
import { readEditorialCuration, searchVisibleCatalogWorks, visibleCatalogEpisodeIds, type CatalogReadContext } from "@hana/database";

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

  async work(id: string, context: CatalogReadContext) {
    parseHanaId(id);
    const { pool, graph } = this.stores();
    const session = graph.session();
    try {
      const result = await session.run(`MATCH (w:Work {id: $id}) WHERE w.tombstonedAt IS NULL
        OPTIONAL MATCH (w)-[:HAS_SEASON]->(s:Season)
        OPTIONAL MATCH (s)-[:HAS_EPISODE]->(e:Episode)
        RETURN w.id AS id, w.slug AS slug, w.canonicalTitle AS title,
          s.id AS seasonId, s.number AS seasonNumber, s.title AS seasonTitle,
          e.id AS episodeId, e.number AS episodeNumber, e.title AS episodeTitle, e.durationMs AS durationMs
        ORDER BY seasonNumber, episodeNumber, episodeId`, { id });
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
      return { id: rows[0]!.id, slug: rows[0]!.slug, title: rows[0]!.title, seasons: [...seasons.values()] };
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
