import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";

@Module({})
class WorkerModule {}

export async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  return app;
}

if (require.main === module) void bootstrap();
