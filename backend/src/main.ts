import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger, ValidationPipe } from '@nestjs/common';
import * as express from 'express';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, {
    rawBody: true, // Crucial for HMAC SHA256 Webhook verification
  });

  // Enable CORS for frontend dashboard
  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Global prefix
  app.setGlobalPrefix('api');

  // Swagger OpenAPI Docs
  const config = new DocumentBuilder()
    .setTitle('Git-ClickUp Bridge (GCB) API')
    .setDescription('Automated, AI-Powered Git Commit to ClickUp Task Orchestration Engine')
    .setVersion('1.0')
    .addTag('Webhooks')
    .addTag('Repositories')
    .addTag('Task Review')
    .addTag('ClickUp')
    .addTag('Dashboard')
    .addTag('Logs')
    .addTag('Settings')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 3000;
  await app.listen(port);
  logger.log(`🚀 Git-ClickUp Bridge Backend running at: http://localhost:${port}/api`);
  logger.log(`📚 OpenAPI / Swagger documentation at: http://localhost:${port}/api/docs`);
}
bootstrap();
