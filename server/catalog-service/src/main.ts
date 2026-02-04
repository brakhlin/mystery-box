/**
 * This is not a production server yet!
 * This is only a minimal backend to get started.
 */

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app/app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableCors();
  app.useStaticAssets(join(__dirname, 'assets'), { prefix: '/assets' });
  const port = Number(process.env.PORT ?? 3002);
  await app.listen(port);
  Logger.log(`🚀 Catalog service running on: http://localhost:${port}`);
}

bootstrap();
