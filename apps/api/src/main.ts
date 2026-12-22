import "reflect-metadata";
import { AdminCatalogController, AdminCatalogService } from "./admin-catalog";
import {WhatsAppReceipts} from "./http/whatsapp-receipts";
import type { HostedCheckout } from "./service-account";
import type { Delivery } from "./http/library";
import { WebIdentityModule, type WebLogin } from "./http/web-identity";
import { Controller, DynamicModule, Get, Module, Res } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { healthStatus, readinessStatus } from "./health";
import { ApiErrorFilter } from "./api-error.filter";
import { loadRuntimeConfig } from "@hana/config";
import { CatalogController, CatalogReadService } from "./catalog";
import { MyPassController, MyPassService } from "./http/my-pass";
import { MercadoPagoWebhookController } from "./http/mercado-pago-webhook";
import { configuredMercadoPagoCheckout } from "./mercado-pago-checkout";
import type { SyntheticPlaybackRouteConfig } from "./http/playback";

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

@Module({ controllers: [AdminCatalogController, HealthController, CatalogController, MyPassController, WhatsAppReceipts, MercadoPagoWebhookController], providers: [AdminCatalogService, CatalogReadService, MyPassService] })
export class AppModule {
  static register(playbackConfig?: SyntheticPlaybackRouteConfig, login?: WebLogin, delivery?: Delivery, checkout?: HostedCheckout): DynamicModule {
    return { module: AppModule, imports: [WebIdentityModule.register(login,delivery,playbackConfig,checkout)] };
  }
}

export async function createApi(options: { readonly checkout?: HostedCheckout; readonly webLogin?: WebLogin; readonly delivery?: Delivery; readonly syntheticPlayback?: SyntheticPlaybackRouteConfig } = {}) {
  // Keep raw reads intact. Identity accepts only a bounded JSON envelope at its own boundary.
  const app = await NestFactory.create(AppModule.register(options.syntheticPlayback,options.webLogin,options.delivery,options.checkout), { logger: false, bodyParser: false });
  app.useGlobalFilters(new ApiErrorFilter());
  return app;
}

export async function bootstrap() {
  loadRuntimeConfig(process.env);
  const app = await createApi({ checkout: configuredMercadoPagoCheckout() ?? undefined });
  await app.listen(Number(process.env.PORT ?? 3001), "0.0.0.0");
  return app;
}

if (require.main === module) void bootstrap();
