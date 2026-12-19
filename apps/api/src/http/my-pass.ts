import {
  BadRequestException,
  Controller,
  Get,
  Injectable,
  OnModuleDestroy,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { Pool } from "pg";
import { randomUUID } from "node:crypto";
import { isHanaId } from "@hana/contracts";
import { getDoramasEntitlementStatus } from "@hana/database";
import { resolveConsumerSession } from "../session-consumer";
import { evaluateDoramasEntitlementStatus } from "../entitlement-status";

@Injectable()
export class MyPassService implements OnModuleDestroy {
  private readonly pool?: Pool;

  constructor() {
    if (process.env.DATABASE_URL) {
      this.pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10, connectionTimeoutMillis: 3_000, statement_timeout: 5_000 });
    }
  }

  async status(token: string, at: Date) {
    if (!this.pool) throw new ServiceUnavailableException();
    const principal = await resolveConsumerSession(this.pool, token, at);
    if (!principal) throw new UnauthorizedException();
    const evidence = await getDoramasEntitlementStatus(this.pool, principal.accountId, at);
    if (evidence.status === "ambiguous" || evidence.status === "inconsistent") {
      throw new ServiceUnavailableException();
    }
    return evaluateDoramasEntitlementStatus(evidence, at);
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool?.end();
  }
}

type RawRequest = {
  readonly headers: Record<string, string | string[] | undefined>;
  readonly rawHeaders: string[];
  readonly originalUrl: string;
  readonly body?: unknown;
};
type RawResponse = {
  setHeader(name: string, value: string): void;
  status(code: number): RawResponse;
  json(body: unknown): void;
};
@Controller("api/v1/me/passes")
export class MyPassController {
  constructor(private readonly pass: MyPassService) {}

  @Get("doramas")
  async doramas(
    @Req() request: RawRequest,
    @Res() response: RawResponse,
  ): Promise<unknown> {
    response.setHeader("Cache-Control", "private, no-store");
    try {
      return await this.readStatus(request, response);
    } catch (error) {
      const status = error instanceof UnauthorizedException ? 401
        : error instanceof BadRequestException ? 400 : 503;
      const suppliedId = request.headers["x-correlation-id"];
      const correlationId = typeof suppliedId === "string" && isHanaId(suppliedId) ? suppliedId : randomUUID();
      response.setHeader("x-correlation-id", correlationId);
      response.status(status).json({
        code: status === 503 ? "INTERNAL_ERROR" : "REQUEST_FAILED",
        message: status === 503 ? "An internal error occurred." : "The request could not be completed.",
        correlationId,
      });
    }
  }

  private async readStatus(request: RawRequest, response: RawResponse) {
    const rawHeaders = request.rawHeaders;
    let authorizationCount = 0;
    const seenHeaders = new Set<string>();
    let duplicateHeader = false;
    for (let index = 0; index < rawHeaders.length; index += 2) {
      const name = rawHeaders[index]?.toLowerCase();
      if (name === "authorization") authorizationCount += 1;
      if (name && seenHeaders.has(name)) duplicateHeader = true;
      if (name) seenHeaders.add(name);
    }
    if (duplicateHeader || authorizationCount !== 1 || request.headers.cookie !== undefined) throw new UnauthorizedException();

    if (request.originalUrl.includes("?") ||
        request.headers["transfer-encoding"] !== undefined ||
        (request.headers["content-length"] !== undefined && request.headers["content-length"] !== "0") ||
        (request.body !== undefined && request.body !== null &&
          (typeof request.body !== "object" || Object.keys(request.body as object).length > 0))) {
      throw new BadRequestException();
    }

    const header = request.headers.authorization;
    const match = typeof header === "string" ? /^Bearer ([A-Za-z0-9_-]{43})$/.exec(header) : null;
    if (!match) throw new UnauthorizedException();

    // One server-owned UTC instant is shared by session expiry and entitlement evaluation.
    const at = new Date();
    const result = await this.pass.status(match[1]!, at);
    return response.status(200).json(result);
  }
}
