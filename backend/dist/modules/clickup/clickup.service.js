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
var ClickUpService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClickUpService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../database/prisma.service");
const crypto_util_1 = require("../../common/security/crypto.util");
let ClickUpService = ClickUpService_1 = class ClickUpService {
    prisma;
    logger = new common_1.Logger(ClickUpService_1.name);
    baseUrl = 'https://api.clickup.com/api/v2';
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getApiToken() {
        if (process.env.CLICKUP_API_TOKEN || process.env.clickup_api_token) {
            return (process.env.CLICKUP_API_TOKEN || process.env.clickup_api_token);
        }
        const integration = await this.prisma.integration.findUnique({
            where: { provider: 'clickup' },
        });
        if (integration && integration.isActive) {
            return (0, crypto_util_1.decryptSecret)(integration.encryptedKey);
        }
        throw new Error('ClickUp API token is not configured. Please set CLICKUP_API_TOKEN in .env or configure in UI.');
    }
    async request(endpoint, options = {}) {
        const token = await this.getApiToken();
        const headers = {
            'Authorization': token,
            'Content-Type': 'application/json',
            ...(options.headers || {}),
        };
        const res = await fetch(`${this.baseUrl}${endpoint}`, {
            ...options,
            headers,
        });
        if (!res.ok) {
            const errText = await res.text();
            this.logger.error(`ClickUp API error [${res.status}] ${endpoint}: ${errText}`);
            throw new Error(`ClickUp API Error ${res.status}: ${errText}`);
        }
        return res.json();
    }
    async verifyAuth() {
        try {
            const data = await this.request('/user');
            return { authenticated: true, user: data.user };
        }
        catch (err) {
            return { authenticated: false };
        }
    }
    async getWorkspaces() {
        const data = await this.request('/team');
        return data.teams || [];
    }
    async getSpaces(teamId) {
        const data = await this.request(`/team/${teamId}/space`);
        return data.spaces || [];
    }
    async getFolders(spaceId) {
        const data = await this.request(`/space/${spaceId}/folder`);
        return data.folders || [];
    }
    async getFolderlessLists(spaceId) {
        const data = await this.request(`/space/${spaceId}/list`);
        return data.lists || [];
    }
    async getListsInFolder(folderId) {
        const data = await this.request(`/folder/${folderId}/list`);
        return data.lists || [];
    }
    async createTask(listId, payload) {
        this.logger.log(`Creating ClickUp task in list ${listId}: "${payload.name}"`);
        return this.request(`/list/${listId}/task`, {
            method: 'POST',
            body: JSON.stringify(payload),
        });
    }
    async updateTask(taskId, payload) {
        this.logger.log(`Updating ClickUp task ${taskId}`);
        return this.request(`/task/${taskId}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
        });
    }
    async addComment(taskId, commentText) {
        this.logger.log(`Adding comment to ClickUp task ${taskId}`);
        return this.request(`/task/${taskId}/comment`, {
            method: 'POST',
            body: JSON.stringify({ comment_text: commentText, notify_all: false }),
        });
    }
    async getTasksInList(listId) {
        const data = await this.request(`/list/${listId}/task?archived=false`);
        return (data.tasks || []).map(t => ({
            id: t.id,
            title: t.name,
            status: t.status?.status,
            url: t.url,
        }));
    }
};
exports.ClickUpService = ClickUpService;
exports.ClickUpService = ClickUpService = ClickUpService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ClickUpService);
//# sourceMappingURL=clickup.service.js.map