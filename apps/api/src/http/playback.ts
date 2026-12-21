import {
  BadRequestException,
  Controller,
  DynamicModule,
  Inject,
  Injectable,
  Module,
  NotFoundException,
  OnModuleDestroy,
  Optional,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import type { IncomingMessage } from "node:http";
import { randomUUID } from "node:crypto";
import { isHanaId, parsePlaybackAuthorizationRequest } from "@hana/contracts";
import { reservePlaybackSession } from "@hana/database";
import type { Pool } from "pg";
import { Pool as PgPool } from "pg";
import { authorizeSyntheticEpisodePlayback, type SyntheticPlaybackDecisionConfig } from "../entitlements/playback-access.js";
import { resolveConsumerSession } from "../session-consumer.js";

export type SyntheticPlaybackRouteConfig = SyntheticPlaybackDecisionConfig & {
  /** Explicit fixture-only limit; never configured by the production bootstrap. */
  readonly slotLimit: number;
  /** Optional deterministic clock for synthetic acceptance fixtures; production uses the system clock. */
  readonly now?: () => Date;
};

export const SYNTHETIC_PLAYBACK_CONFIG = Symbol("SYNTHETIC_PLAYBACK_CONFIG");
const MAX_BODY_BYTES = 8_192;

type PlaybackRequest = IncomingMessage & {
  readonly rawHeaders: string[];
  readonly originalUrl: string;
};
type PlaybackResponse = {
  setHeader(name: string, value: string): void;
  status(code: number): PlaybackResponse;
  json(body: unknown): void;
};

class PlaybackHttpError extends Error {
  constructor(readonly status: number) { super("Playback request failed"); }
}

function safeCorrelationId(request: PlaybackRequest): string {
  const value = request.headers["x-correlation-id"];
  return typeof value === "string" && isHanaId(value) ? value : randomUUID();
}

async function readStrictBody(request: PlaybackRequest): Promise<unknown> {
  if (request.originalUrl.includes("?") || request.headers["transfer-encoding"] !== undefined ||
      request.headers["content-encoding"] !== undefined ||
      typeof request.headers["content-type"] !== "string" ||
      !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers["content-type"] as string)) {
    throw new BadRequestException();
  }
  const lengthText = request.headers["content-length"];
  if (typeof lengthText !== "string" || !/^\d+$/.test(lengthText)) throw new BadRequestException();
  const expectedLength = Number(lengthText);
  if (!Number.isSafeInteger(expectedLength) || expectedLength < 1 || expectedLength > MAX_BODY_BYTES) throw new BadRequestException();
  let body = "";
  let byteLength = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    byteLength += bytes.byteLength;
    if (byteLength > MAX_BODY_BYTES) throw new BadRequestException();
    body += bytes.toString("utf8");
  }
  if (byteLength !== expectedLength) throw new BadRequestException();
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new BadRequestException();
  }
}

@Injectable()
export class PlaybackAuthorizationService implements OnModuleDestroy {
  private readonly pool?: PgPool;

  constructor(@Optional() @Inject(SYNTHETIC_PLAYBACK_CONFIG) private readonly config?: SyntheticPlaybackRouteConfig) {
    if (process.env.DATABASE_URL) {
      this.pool = new PgPool({ connectionString: process.env.DATABASE_URL, max: 10, connectionTimeoutMillis: 3_000, statement_timeout: 5_000 });
    }
  }

  get configured(){return !!this.config && process.env.NODE_ENV!=="production";}

  async revalidate(token:string,episodeId:string){
    if(!this.configured||!this.config||!this.pool)throw new PlaybackHttpError(503);
    const at=this.config.now?.()??new Date();
    const principal=await resolveConsumerSession(this.pool,token,at);
    if(!principal)throw new UnauthorizedException();
    const result=await authorizeSyntheticEpisodePlayback(this.pool,principal,episodeId,this.config,()=>at);
    if(!result)throw new PlaybackHttpError(403);
    return new Date(result.expiresAt);
  }

  async authorize(token: string, episodeId: string) {
    if (process.env.NODE_ENV === "production") throw new NotFoundException();
    if (!this.config || !Number.isSafeInteger(this.config.slotLimit) || this.config.slotLimit < 1 || !this.pool) {
      throw new PlaybackHttpError(503);
    }
    const at = this.config.now?.() ?? new Date();
    if (!(at instanceof Date) || !Number.isFinite(at.getTime())) throw new TypeError("Playback clock must return a valid Date");
    const principal = await resolveConsumerSession(this.pool, token, at);
    if (!principal) throw new UnauthorizedException();
    const decision = await authorizeSyntheticEpisodePlayback(this.pool, principal, episodeId, this.config, () => at);
    if (!decision) throw new PlaybackHttpError(403);
    const reservation = await reservePlaybackSession(this.pool, {
      accountId: principal.accountId,
      consumerSessionId: principal.sessionId,
      episodeId: decision.episodeId,
      slotLimit: this.config.slotLimit,
      now: at,
      expiresAt: new Date(decision.expiresAt),
    });
    if (reservation.status !== "reserved") throw new PlaybackHttpError(403);
    return decision;
  }

  async onModuleDestroy(): Promise<void> { await this.pool?.end(); }
}

@Controller("api/v1/playback")
export class PlaybackAuthorizationController {
  constructor(private readonly playback: PlaybackAuthorizationService) {}

  @Post("authorizations")
  async create(@Req() request: PlaybackRequest, @Res() response: PlaybackResponse): Promise<void> {
    response.setHeader("Cache-Control", "private, no-store");
    const correlationId = safeCorrelationId(request);
    response.setHeader("x-correlation-id", correlationId);
    try {
      if (process.env.NODE_ENV === "production") throw new NotFoundException();
      let authorizationCount = 0;
      const seenHeaders = new Set<string>();
      let duplicateHeader = false;
      for (let index = 0; index < request.rawHeaders.length; index += 2) {
        const name = request.rawHeaders[index]?.toLowerCase();
        if (name === "authorization") authorizationCount += 1;
        if (name && seenHeaders.has(name)) duplicateHeader = true;
        if (name) seenHeaders.add(name);
      }
      if (duplicateHeader || authorizationCount !== 1 || request.headers.cookie !== undefined) throw new UnauthorizedException();
      const match = typeof request.headers.authorization === "string"
        ? /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.authorization)
        : null;
      if (!match) throw new UnauthorizedException();
      let body;
      try {
        body = parsePlaybackAuthorizationRequest(await readStrictBody(request));
      } catch (error) {
        if (error instanceof BadRequestException) throw error;
        throw new BadRequestException();
      }
      const result = await this.playback.authorize(match[1]!, body.episodeId);
      response.status(200).json(result);
    } catch (error) {
      const status = error instanceof BadRequestException ? 400
        : error instanceof UnauthorizedException ? 401
          : error instanceof PlaybackHttpError ? error.status
            : error instanceof NotFoundException ? 404 : 503;
      response.status(status).json({
        code: status >= 500 ? "INTERNAL_ERROR" : status === 404 ? "NOT_FOUND" : "REQUEST_FAILED",
        message: status >= 500 ? "An internal error occurred." : status === 404 ? "The requested resource was not found." : "The request could not be completed.",
        correlationId,
      });
    }
  }
}

@Module({ controllers: [PlaybackAuthorizationController], providers: [PlaybackAuthorizationService], exports: [PlaybackAuthorizationService] })
export class PlaybackModule {
  static register(config?: SyntheticPlaybackRouteConfig): DynamicModule {
    return {
      module: PlaybackModule,
      providers: config ? [{ provide: SYNTHETIC_PLAYBACK_CONFIG, useValue: config }] : [],
    };
  }
}
