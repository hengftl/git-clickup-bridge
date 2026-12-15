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
exports.ReviewController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const prisma_service_1 = require("../../database/prisma.service");
const sync_dispatcher_service_1 = require("../sync/sync-dispatcher.service");
const client_1 = require("@prisma/client");
let ReviewController = class ReviewController {
    prisma;
    syncDispatcher;
    constructor(prisma, syncDispatcher) {
        this.prisma = prisma;
        this.syncDispatcher = syncDispatcher;
    }
    async getSuggestions(status, repoId) {
        const where = {};
        if (status)
            where.status = status;
        if (repoId)
            where.repositoryId = repoId;
        return this.prisma.taskSuggestion.findMany({
            where,
            include: {
                repository: true,
                commit: true,
                analysis: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
    }
    async getSuggestion(id) {
        const s = await this.prisma.taskSuggestion.findUnique({
            where: { id },
            include: {
                repository: { include: { config: true } },
                commit: true,
                analysis: true,
                syncLogs: true,
            },
        });
        if (!s)
            throw new common_1.NotFoundException('Suggestion not found');
        return s;
    }
    async updateSuggestion(id, body) {
        return this.prisma.taskSuggestion.update({
            where: { id },
            data: body,
        });
    }
    async approveSuggestion(id, listId) {
        const suggestion = await this.prisma.taskSuggestion.findUnique({
            where: { id },
            include: { repository: { include: { config: true } } },
        });
        if (!suggestion)
            throw new common_1.NotFoundException('Suggestion not found');
        const targetListId = listId || suggestion.repository.config?.targetListId;
        if (!targetListId) {
            throw new Error('Target ClickUp List ID is required for synchronization.');
        }
        await this.prisma.taskSuggestion.update({
            where: { id },
            data: { status: client_1.SuggestionStatus.APPROVED },
        });
        await this.syncDispatcher.executeClickUpSync(suggestion.id, targetListId);
        return this.prisma.taskSuggestion.findUnique({
            where: { id },
            include: { syncLogs: true },
        });
    }
    async rejectSuggestion(id, reason) {
        return this.prisma.taskSuggestion.update({
            where: { id },
            data: {
                status: client_1.SuggestionStatus.REJECTED,
                reviewNotes: reason || 'Rejected by user',
            },
        });
    }
};
exports.ReviewController = ReviewController;
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'List task suggestions pending review or all' }),
    (0, common_1.Get)('suggestions'),
    __param(0, (0, common_1.Query)('status')),
    __param(1, (0, common_1.Query)('repoId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], ReviewController.prototype, "getSuggestions", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Get suggestion details' }),
    (0, common_1.Get)('suggestions/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ReviewController.prototype, "getSuggestion", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Edit proposed title or description before approval' }),
    (0, common_1.Patch)('suggestions/:id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], ReviewController.prototype, "updateSuggestion", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Approve suggestion and trigger ClickUp sync' }),
    (0, common_1.Post)('suggestions/:id/approve'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('listId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], ReviewController.prototype, "approveSuggestion", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Reject suggestion' }),
    (0, common_1.Post)('suggestions/:id/reject'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)('reason')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], ReviewController.prototype, "rejectSuggestion", null);
exports.ReviewController = ReviewController = __decorate([
    (0, swagger_1.ApiTags)('Task Review'),
    (0, common_1.Controller)('review'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        sync_dispatcher_service_1.SyncDispatcherService])
], ReviewController);
//# sourceMappingURL=review.controller.js.map