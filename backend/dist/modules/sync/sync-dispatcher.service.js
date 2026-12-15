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
var SyncDispatcherService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.SyncDispatcherService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../database/prisma.service");
const clickup_service_1 = require("../clickup/clickup.service");
const ai_service_1 = require("../ai/ai.service");
const decision_engine_service_1 = require("../decision/decision-engine.service");
const client_1 = require("@prisma/client");
let SyncDispatcherService = SyncDispatcherService_1 = class SyncDispatcherService {
    prisma;
    clickUpService;
    aiService;
    decisionEngine;
    logger = new common_1.Logger(SyncDispatcherService_1.name);
    constructor(prisma, clickUpService, aiService, decisionEngine) {
        this.prisma = prisma;
        this.clickUpService = clickUpService;
        this.aiService = aiService;
        this.decisionEngine = decisionEngine;
    }
    async processCommit(commitId) {
        const startTime = Date.now();
        const commit = await this.prisma.commit.findUnique({
            where: { id: commitId },
            include: {
                repository: {
                    include: { config: true },
                },
            },
        });
        if (!commit) {
            throw new Error(`Commit ${commitId} not found`);
        }
        const repo = commit.repository;
        const config = repo.config;
        let existingTasks = [];
        if (config?.targetListId) {
            try {
                existingTasks = await this.clickUpService.getTasksInList(config.targetListId);
            }
            catch (err) {
                this.logger.warn(`Could not fetch existing ClickUp tasks: ${err.message}`);
            }
        }
        const aiOutput = await this.aiService.analyze({
            commitSha: commit.sha,
            commitMessage: commit.message,
            branchName: commit.branch,
            authorName: commit.authorName || undefined,
            changedFiles: commit.changedFiles,
            additions: commit.additions,
            deletions: commit.deletions,
            rawDiff: commit.rawDiff || undefined,
            existingTasks,
            customInstructions: config?.customInstructions || undefined,
        });
        const analysis = await this.prisma.aIAnalysisResult.create({
            data: {
                commitId: commit.id,
                taskTitle: aiOutput.taskTitle,
                taskDescription: aiOutput.taskDescription,
                developmentObjective: aiOutput.developmentObjective,
                implementationSummary: aiOutput.implementationSummary,
                technicalDetails: aiOutput.technicalDetails,
                affectedModules: aiOutput.affectedModules,
                category: aiOutput.category,
                suggestedPriority: aiOutput.suggestedPriority,
                confidenceScore: aiOutput.confidenceScore,
                rawReasoning: aiOutput.reasoning,
            },
        });
        const decision = this.decisionEngine.evaluate(aiOutput, config, commit.branch);
        const suggestion = await this.prisma.taskSuggestion.create({
            data: {
                repositoryId: repo.id,
                commitId: commit.id,
                analysisId: analysis.id,
                action: decision.action,
                status: decision.status,
                proposedTitle: decision.proposedTitle,
                proposedDescription: decision.proposedDescription,
                targetClickUpTaskId: decision.targetClickUpTaskId,
                confidenceScore: decision.confidenceScore,
                decisionReason: decision.decisionReason,
            },
        });
        if (decision.status === client_1.SuggestionStatus.APPROVED && config?.targetListId) {
            await this.executeClickUpSync(suggestion.id, config.targetListId, commit, aiOutput);
        }
        else {
            this.logger.log(`Suggestion ${suggestion.id} kept at status ${decision.status}. Awaiting manual approval or ignored.`);
        }
        return suggestion;
    }
    async executeClickUpSync(suggestionId, listId, commitParam, aiOutputParam) {
        const startTime = Date.now();
        const suggestion = await this.prisma.taskSuggestion.findUnique({
            where: { id: suggestionId },
            include: {
                commit: { include: { repository: true } },
                analysis: true,
            },
        });
        if (!suggestion)
            throw new Error(`Suggestion ${suggestionId} not found`);
        const commit = commitParam || suggestion.commit;
        const repo = commit?.repository;
        try {
            if (suggestion.action === client_1.ActionDecision.CREATE_TASK) {
                const priorityMap = {
                    URGENT: 1,
                    HIGH: 2,
                    NORMAL: 3,
                    LOW: 4,
                };
                const priority = suggestion.analysis ? priorityMap[suggestion.analysis.suggestedPriority] || 3 : 3;
                const taskRes = await this.clickUpService.createTask(listId, {
                    name: suggestion.proposedTitle,
                    description: `${suggestion.proposedDescription}\n\n**Commit Reference:** [${commit.sha.slice(0, 7)}](${commit.url || '#'}) by @${commit.authorName || 'developer'}`,
                    priority,
                    tags: suggestion.analysis?.affectedModules || [],
                });
                const clickupId = taskRes.id;
                const clickupUrl = taskRes.url || `https://app.clickup.com/t/${clickupId}`;
                await this.prisma.clickUpTask.upsert({
                    where: { clickUpId: clickupId },
                    create: {
                        clickUpId: clickupId,
                        url: clickupUrl,
                        title: suggestion.proposedTitle,
                        description: suggestion.proposedDescription,
                        listId,
                        repositoryId: repo.id,
                        linkedCommitShas: [commit.sha],
                    },
                    update: {
                        linkedCommitShas: { push: commit.sha },
                    },
                });
                await this.prisma.taskSuggestion.update({
                    where: { id: suggestion.id },
                    data: {
                        status: client_1.SuggestionStatus.SYNCED,
                        clickupTaskId: clickupId,
                        clickupTaskUrl: clickupUrl,
                    },
                });
                await this.clickUpService.addComment(clickupId, `🚀 **Git-ClickUp Bridge Sync**\nLinked commit [${commit.sha.slice(0, 7)}](${commit.url || '#'}): "${commit.message.split('\n')[0]}"`);
                await this.prisma.syncLog.create({
                    data: {
                        repositoryId: repo.id,
                        suggestionId: suggestion.id,
                        action: 'CREATE_TASK',
                        clickUpTaskId: clickupId,
                        status: 'SUCCESS',
                        durationMs: Date.now() - startTime,
                        details: { taskUrl: clickupUrl, commitSha: commit.sha },
                    },
                });
                this.logger.log(`Successfully created ClickUp task ${clickupId} for suggestion ${suggestion.id}`);
            }
            else if (suggestion.action === client_1.ActionDecision.UPDATE_TASK && suggestion.targetClickUpTaskId) {
                const taskId = suggestion.targetClickUpTaskId;
                await this.clickUpService.addComment(taskId, `🔄 **Update via Git-ClickUp Bridge**\n\n${suggestion.proposedDescription}\n\nCommit: [${commit.sha.slice(0, 7)}](${commit.url || '#'})`);
                await this.prisma.taskSuggestion.update({
                    where: { id: suggestion.id },
                    data: {
                        status: client_1.SuggestionStatus.SYNCED,
                        clickupTaskId: taskId,
                    },
                });
                await this.prisma.syncLog.create({
                    data: {
                        repositoryId: repo.id,
                        suggestionId: suggestion.id,
                        action: 'UPDATE_TASK',
                        clickUpTaskId: taskId,
                        status: 'SUCCESS',
                        durationMs: Date.now() - startTime,
                    },
                });
            }
        }
        catch (err) {
            this.logger.error(`Failed to synchronize ClickUp task for suggestion ${suggestion.id}: ${err.message}`);
            await this.prisma.taskSuggestion.update({
                where: { id: suggestion.id },
                data: { status: client_1.SuggestionStatus.FAILED },
            });
            await this.prisma.syncLog.create({
                data: {
                    repositoryId: repo.id,
                    suggestionId: suggestion.id,
                    action: suggestion.action,
                    status: 'FAILED',
                    durationMs: Date.now() - startTime,
                    errorMessage: err.message,
                },
            });
            throw err;
        }
    }
};
exports.SyncDispatcherService = SyncDispatcherService;
exports.SyncDispatcherService = SyncDispatcherService = SyncDispatcherService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        clickup_service_1.ClickUpService,
        ai_service_1.AIService,
        decision_engine_service_1.DecisionEngineService])
], SyncDispatcherService);
//# sourceMappingURL=sync-dispatcher.service.js.map