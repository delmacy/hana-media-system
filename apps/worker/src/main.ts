import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { loadRuntimeConfig } from "@hana/config";

@Module({})
class WorkerModule {}

export async function bootstrap() {
  loadRuntimeConfig(process.env);
  const app = await NestFactory.createApplicationContext(WorkerModule);
  return app;
}

if (require.main === module) void bootstrap();
