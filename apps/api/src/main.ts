import "reflect-metadata";
import { AdminCatalogController, AdminCatalogService } from "./admin-catalog";
import { Controller, DynamicModule, Get, Module, Res } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { healthStatus, readinessStatus } from "./health";
import { ApiErrorFilter } from "./api-error.filter";
import { loadRuntimeConfig } from "@hana/config";
import { CatalogController, CatalogReadService } from "./catalog";
import { MyPassController, MyPassService } from "./http/my-pass";
import { PlaybackModule, type SyntheticPlaybackRouteConfig } from "./http/playback";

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

@Module({ controllers: [AdminCatalogController, HealthController, CatalogController, MyPassController], providers: [AdminCatalogService, CatalogReadService, MyPassService] })
export class AppModule {
  static register(playbackConfig?: SyntheticPlaybackRouteConfig): DynamicModule {
    return { module: AppModule, imports: [PlaybackModule.register(playbackConfig)] };
  }
}

export async function createApi(options: { readonly syntheticPlayback?: SyntheticPlaybackRouteConfig } = {}) {
  // Current API routes are reads; keep GET bodies available for explicit rejection at the route boundary.
  const app = await NestFactory.create(AppModule.register(options.syntheticPlayback), { logger: false, bodyParser: false });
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
