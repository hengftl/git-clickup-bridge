"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const core_1 = require("@nestjs/core");
const app_module_1 = require("./app.module");
const swagger_1 = require("@nestjs/swagger");
const common_1 = require("@nestjs/common");
async function bootstrap() {
    const logger = new common_1.Logger('Bootstrap');
    const app = await core_1.NestFactory.create(app_module_1.AppModule, {
        rawBody: true,
    });
    app.enableCors({
        origin: '*',
        methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
        credentials: true,
    });
    app.setGlobalPrefix('api');
    const config = new swagger_1.DocumentBuilder()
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
    const document = swagger_1.SwaggerModule.createDocument(app, config);
    swagger_1.SwaggerModule.setup('api/docs', app, document);
    const port = process.env.PORT || 3000;
    await app.listen(port);
    logger.log(`🚀 Git-ClickUp Bridge Backend running at: http://localhost:${port}/api`);
    logger.log(`📚 OpenAPI / Swagger documentation at: http://localhost:${port}/api/docs`);
}
bootstrap();
//# sourceMappingURL=main.js.map