import "reflect-metadata";
import { Controller, Get, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { healthStatus } from "./health";

@Controller("health")
class HealthController {
  @Get()
  status() { return healthStatus(); }
}

@Module({ controllers: [HealthController] })
class AppModule {}

export async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(Number(process.env.PORT ?? 3001), "0.0.0.0");
  return app;
}

if (require.main === module) void bootstrap();
