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
exports.ClickUpController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const clickup_service_1 = require("./clickup.service");
const prisma_service_1 = require("../../database/prisma.service");
const crypto_util_1 = require("../../common/security/crypto.util");
let ClickUpController = class ClickUpController {
    clickUpService;
    prisma;
    constructor(clickUpService, prisma) {
        this.clickUpService = clickUpService;
        this.prisma = prisma;
    }
    async verify() {
        return this.clickUpService.verifyAuth();
    }
    async saveToken(token) {
        if (!token)
            throw new Error('Token is required');
        const encrypted = (0, crypto_util_1.encryptSecret)(token);
        await this.prisma.integration.upsert({
            where: { provider: 'clickup' },
            create: { provider: 'clickup', encryptedKey: encrypted, isActive: true },
            update: { encryptedKey: encrypted, isActive: true },
        });
        return { success: true, message: 'ClickUp token securely stored.' };
    }
    async getWorkspaces() {
        return this.clickUpService.getWorkspaces();
    }
    async getSpaces(workspaceId) {
        return this.clickUpService.getSpaces(workspaceId);
    }
    async getFolders(spaceId) {
        return this.clickUpService.getFolders(spaceId);
    }
    async getListsInFolder(folderId) {
        return this.clickUpService.getListsInFolder(folderId);
    }
    async getFolderlessLists(spaceId) {
        return this.clickUpService.getFolderlessLists(spaceId);
    }
    async getTasksInList(listId) {
        return this.clickUpService.getTasksInList(listId);
    }
};
exports.ClickUpController = ClickUpController;
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Verify ClickUp authentication status' }),
    (0, common_1.Get)('verify'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ClickUpController.prototype, "verify", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Save ClickUp API Personal Token' }),
    (0, common_1.Post)('token'),
    __param(0, (0, common_1.Body)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ClickUpController.prototype, "saveToken", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'List available Workspaces (Teams)' }),
    (0, common_1.Get)('workspaces'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ClickUpController.prototype, "getWorkspaces", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'List Spaces in Workspace' }),
    (0, common_1.Get)('workspaces/:workspaceId/spaces'),
    __param(0, (0, common_1.Param)('workspaceId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ClickUpController.prototype, "getSpaces", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'List Folders in Space' }),
    (0, common_1.Get)('spaces/:spaceId/folders'),
    __param(0, (0, common_1.Param)('spaceId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ClickUpController.prototype, "getFolders", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'List Lists in Folder' }),
    (0, common_1.Get)('folders/:folderId/lists'),
    __param(0, (0, common_1.Param)('folderId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ClickUpController.prototype, "getListsInFolder", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'List Folderless Lists in Space' }),
    (0, common_1.Get)('spaces/:spaceId/lists'),
    __param(0, (0, common_1.Param)('spaceId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ClickUpController.prototype, "getFolderlessLists", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'List active tasks in list' }),
    (0, common_1.Get)('lists/:listId/tasks'),
    __param(0, (0, common_1.Param)('listId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ClickUpController.prototype, "getTasksInList", null);
exports.ClickUpController = ClickUpController = __decorate([
    (0, swagger_1.ApiTags)('ClickUp'),
    (0, common_1.Controller)('clickup'),
    __metadata("design:paramtypes", [clickup_service_1.ClickUpService,
        prisma_service_1.PrismaService])
], ClickUpController);
//# sourceMappingURL=clickup.controller.js.map