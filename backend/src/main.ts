import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger, ValidationPipe } from '@nestjs/common';
import { assertEncryptionKeyConfigured } from './common/security/crypto.util';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  // Fail fast in production if encryption key is weak or missing
  assertEncryptionKeyConfigured();

  const app = await NestFactory.create(AppModule, {
    rawBody: true, // Crucial for HMAC SHA256 Webhook verification
  });

  // Strict CORS configuration (never combine origin: '*' with credentials: true)
  const configuredOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const defaultDevOrigins = ['http://localhost:5173', 'http://localhost:4200', 'http://localhost:3000'];
  const allowedOrigins = configuredOrigins.length > 0 ? configuredOrigins : defaultDevOrigins;

  app.enableCors({
    origin: (origin, callback) => {
      // Allow same-origin / server-to-server requests (e.g. GitHub webhooks, Vercel rewrites, curl)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`), false);
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Global DTO validation and mass-assignment protection
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Global prefix
  app.setGlobalPrefix('api');

  // Swagger OpenAPI Docs
  const config = new DocumentBuilder()
    .setTitle('Git-ClickUp Bridge (GCB) API')
    .setDescription('Automated, AI-Powered Git Commit to ClickUp Task Orchestration Engine')
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('Health')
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
