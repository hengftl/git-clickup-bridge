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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LogsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const prisma_service_1 = require("../../database/prisma.service");
let LogsController = class LogsController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getSyncLogs(limit = 50) {
        return this.prisma.syncLog.findMany({
            take: Number(limit),
            orderBy: { createdAt: 'desc' },
            include: {
                repository: true,
                suggestion: true,
            },
        });
    }
    async getWebhookLogs(limit = 50) {
        return this.prisma.webhookEvent.findMany({
            take: Number(limit),
            orderBy: { createdAt: 'desc' },
            include: {
                repository: true,
            },
        });
    }
    async getAuditLogs(limit = 50) {
        return this.prisma.auditLog.findMany({
            take: Number(limit),
            orderBy: { createdAt: 'desc' },
            include: {
                user: true,
            },
        });
    }
};
exports.LogsController = LogsController;
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Get synchronization logs' }),
    (0, common_1.Get)('sync'),
    __param(0, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], LogsController.prototype, "getSyncLogs", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Get webhook ingestion event logs' }),
    (0, common_1.Get)('webhooks'),
    __param(0, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], LogsController.prototype, "getWebhookLogs", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Get audit logs' }),
    (0, common_1.Get)('audit'),
    __param(0, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], LogsController.prototype, "getAuditLogs", null);
exports.LogsController = LogsController = __decorate([
    (0, swagger_1.ApiTags)('Logs'),
    (0, common_1.Controller)('logs'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], LogsController);
//# sourceMappingURL=logs.controller.js.map