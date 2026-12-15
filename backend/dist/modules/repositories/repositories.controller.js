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
exports.RepositoriesController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const prisma_service_1 = require("../../database/prisma.service");
const crypto_util_1 = require("../../common/security/crypto.util");
let RepositoriesController = class RepositoriesController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async findAll() {
        return this.prisma.repository.findMany({
            include: {
                config: true,
                _count: {
                    select: {
                        commits: true,
                        taskSuggestions: true,
                        clickupTasks: true,
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
        });
    }
    async findOne(id) {
        const repo = await this.prisma.repository.findUnique({
            where: { id },
            include: {
                config: true,
                commits: { take: 10, orderBy: { createdAt: 'desc' } },
                taskSuggestions: { take: 10, orderBy: { createdAt: 'desc' } },
                clickupTasks: { take: 10, orderBy: { createdAt: 'desc' } },
                syncLogs: { take: 10, orderBy: { createdAt: 'desc' } },
            },
        });
        if (!repo)
            throw new common_1.NotFoundException(`Repository ${id} not found`);
        return repo;
    }
    async create(body) {
        const parts = body.fullName.split('/');
        const owner = parts[0] || 'unknown';
        const name = parts[1] || body.fullName;
        const encryptedSecret = body.webhookSecret ? (0, crypto_util_1.encryptSecret)(body.webhookSecret) : null;
        const repo = await this.prisma.repository.create({
            data: {
                fullName: body.fullName,
                owner,
                name,
                webhookSecret: encryptedSecret,
                config: {
                    create: {
                        targetListId: body.targetListId || null,
                        operatingMode: 'AUTOMATIC',
                        autoApproveMinScore: 0.8,
                        branchFilters: ['main', 'master', 'develop'],
                    },
                },
            },
            include: { config: true },
        });
        return repo;
    }
    async updateConfig(id, body) {
        return this.prisma.repositoryConfig.upsert({
            where: { repositoryId: id },
            update: body,
            create: {
                repositoryId: id,
                ...body,
            },
        });
    }
    async toggleActive(id) {
        const repo = await this.prisma.repository.findUnique({ where: { id } });
        if (!repo)
            throw new common_1.NotFoundException('Repository not found');
        return this.prisma.repository.update({
            where: { id },
            data: { isActive: !repo.isActive },
        });
    }
    async remove(id) {
        return this.prisma.repository.delete({ where: { id } });
    }
};
exports.RepositoriesController = RepositoriesController;
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'List all registered repositories' }),
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], RepositoriesController.prototype, "findAll", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Get repository details by ID' }),
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], RepositoriesController.prototype, "findOne", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Register a new GitHub repository' }),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], RepositoriesController.prototype, "create", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Update repository integration config' }),
    (0, common_1.Patch)(':id/config'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], RepositoriesController.prototype, "updateConfig", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Toggle repository active state' }),
    (0, common_1.Patch)(':id/toggle'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], RepositoriesController.prototype, "toggleActive", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Delete a registered repository' }),
    (0, common_1.Delete)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], RepositoriesController.prototype, "remove", null);
exports.RepositoriesController = RepositoriesController = __decorate([
    (0, swagger_1.ApiTags)('Repositories'),
    (0, common_1.Controller)('repositories'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], RepositoriesController);
//# sourceMappingURL=repositories.controller.js.map