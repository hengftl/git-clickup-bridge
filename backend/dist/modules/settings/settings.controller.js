"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SettingsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const prisma_service_1 = require("../../database/prisma.service");
let SettingsController = class SettingsController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getSettings() {
        const hasClickUpEnv = Boolean(process.env.CLICKUP_API_TOKEN || process.env.clickup_api_token);
        const clickupIntegration = await this.prisma.integration.findUnique({
            where: { provider: 'clickup' },
        });
        const hasOpenAIKey = Boolean(process.env.OPENAI_API_KEY);
        return {
            ai: {
                provider: 'openai-compatible',
                model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
                hasApiKey: hasOpenAIKey,
                baseURL: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
            },
            clickup: {
                isConfigured: hasClickUpEnv || Boolean(clickupIntegration?.isActive),
                source: hasClickUpEnv ? 'environment_variable' : clickupIntegration ? 'database' : 'not_configured',
            },
            system: {
                appVersion: '1.0.0',
                environment: process.env.NODE_ENV || 'development',
            },
        };
    }
};
exports.SettingsController = SettingsController;
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Get current system configuration settings' }),
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], SettingsController.prototype, "getSettings", null);
exports.SettingsController = SettingsController = __decorate([
    (0, swagger_1.ApiTags)('Settings'),
    (0, common_1.Controller)('settings'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], SettingsController);
//# sourceMappingURL=settings.controller.js.map