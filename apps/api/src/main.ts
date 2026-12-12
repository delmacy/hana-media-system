import "reflect-metadata";
import { Controller, Get, Module, Res } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { healthStatus, readinessStatus } from "./health";
import { ApiErrorFilter } from "./api-error.filter";
import { loadRuntimeConfig } from "@hana/config";
import { CatalogController, CatalogReadService } from "./catalog";

type StatusResponse = { status(code: number): StatusResponse };

@Controller("health")
class HealthController {
  @Get()
  status() { return healthStatus(); }

  @Get("live")
  live() { return healthStatus(); }

  @Get("ready")
  async ready(@Res({ passthrough: true }) response: StatusResponse) {
    const result = await readinessStatus();
    if (result.status !== "ok") response.status(503);
    return result;
  }
}

@Module({ controllers: [HealthController, CatalogController], providers: [CatalogReadService] })
export class AppModule {}

export async function createApi() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalFilters(new ApiErrorFilter());
  return app;
}

export async function bootstrap() {
  loadRuntimeConfig(process.env);
  const app = await createApi();
  await app.listen(Number(process.env.PORT ?? 3001), "0.0.0.0");
  return app;
}

if (require.main === module) void bootstrap();
