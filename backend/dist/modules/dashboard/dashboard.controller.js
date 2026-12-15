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
exports.DashboardController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const prisma_service_1 = require("../../database/prisma.service");
let DashboardController = class DashboardController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getStats() {
        const [totalRepositories, totalCommits, totalTasksCreated, totalTasksUpdated, pendingReview, failedSyncs,] = await Promise.all([
            this.prisma.repository.count({ where: { isActive: true } }),
            this.prisma.commit.count(),
            this.prisma.taskSuggestion.count({ where: { status: 'SYNCED', action: 'CREATE_TASK' } }),
            this.prisma.taskSuggestion.count({ where: { status: 'SYNCED', action: 'UPDATE_TASK' } }),
            this.prisma.taskSuggestion.count({ where: { status: 'PENDING_REVIEW' } }),
            this.prisma.syncLog.count({ where: { status: 'FAILED' } }),
        ]);
        const recentActivities = await this.prisma.commit.findMany({
            take: 6,
            orderBy: { createdAt: 'desc' },
            include: {
                repository: true,
                suggestions: true,
            },
        });
        const recentTasks = await this.prisma.clickUpTask.findMany({
            take: 6,
            orderBy: { createdAt: 'desc' },
            include: { repository: true },
        });
        return {
            overview: {
                totalRepositories,
                totalCommits,
                totalTasksCreated,
                totalTasksUpdated,
                pendingReview,
                failedSyncs,
            },
            recentActivities,
            recentTasks,
        };
    }
    async getCharts() {
        const days = [];
        const now = new Date();
        for (let i = 6; i >= 0; i--) {
            const d = new Date(now);
            d.setDate(d.getDate() - i);
            const dayStr = d.toISOString().split('T')[0];
            const start = new Date(`${dayStr}T00:00:00.000Z`);
            const end = new Date(`${dayStr}T23:59:59.999Z`);
            const [commits, tasks] = await Promise.all([
                this.prisma.commit.count({
                    where: { createdAt: { gte: start, lte: end } },
                }),
                this.prisma.taskSuggestion.count({
                    where: { status: 'SYNCED', createdAt: { gte: start, lte: end } },
                }),
            ]);
            days.push({
                date: dayStr,
                commits,
                tasks,
            });
        }
        return days;
    }
};
exports.DashboardController = DashboardController;
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Get aggregated dashboard metrics and summary' }),
    (0, common_1.Get)('stats'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], DashboardController.prototype, "getStats", null);
__decorate([
    (0, swagger_1.ApiOperation)({ summary: 'Get activity charts data' }),
    (0, common_1.Get)('charts'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], DashboardController.prototype, "getCharts", null);
exports.DashboardController = DashboardController = __decorate([
    (0, swagger_1.ApiTags)('Dashboard'),
    (0, common_1.Controller)('dashboard'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], DashboardController);
//# sourceMappingURL=dashboard.controller.js.map