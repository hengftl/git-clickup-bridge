"use strict";
var __esDecorate = (this && this.__esDecorate) || function (ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
    function accept(f) { if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected"); return f; }
    var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
    var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
    var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
    var _, done = false;
    for (var i = decorators.length - 1; i >= 0; i--) {
        var context = {};
        for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
        for (var p in contextIn.access) context.access[p] = contextIn.access[p];
        context.addInitializer = function (f) { if (done) throw new TypeError("Cannot add initializers after decoration has completed"); extraInitializers.push(accept(f || null)); };
        var result = (0, decorators[i])(kind === "accessor" ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context);
        if (kind === "accessor") {
            if (result === void 0) continue;
            if (result === null || typeof result !== "object") throw new TypeError("Object expected");
            if (_ = accept(result.get)) descriptor.get = _;
            if (_ = accept(result.set)) descriptor.set = _;
            if (_ = accept(result.init)) initializers.unshift(_);
        }
        else if (_ = accept(result)) {
            if (kind === "field") initializers.unshift(_);
            else descriptor[key] = _;
        }
    }
    if (target) Object.defineProperty(target, contextIn.name, descriptor);
    done = true;
};
var __runInitializers = (this && this.__runInitializers) || function (thisArg, initializers, value) {
    var useValue = arguments.length > 2;
    for (var i = 0; i < initializers.length; i++) {
        value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
    }
    return useValue ? value : void 0;
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
var __setFunctionName = (this && this.__setFunctionName) || function (f, name, prefix) {
    if (typeof name === "symbol") name = name.description ? "[".concat(name.description, "]") : "";
    return Object.defineProperty(f, "name", { configurable: true, value: prefix ? "".concat(prefix, " ", name) : name });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SyncDispatcherService = void 0;
var common_1 = require("@nestjs/common");
var client_1 = require("@prisma/client");
var SyncDispatcherService = function () {
    var _classDecorators = [(0, common_1.Injectable)()];
    var _classDescriptor;
    var _classExtraInitializers = [];
    var _classThis;
    var SyncDispatcherService = _classThis = /** @class */ (function () {
        function SyncDispatcherService_1(prisma, clickUpService, aiService, decisionEngine) {
            this.prisma = prisma;
            this.clickUpService = clickUpService;
            this.aiService = aiService;
            this.decisionEngine = decisionEngine;
            this.logger = new common_1.Logger(SyncDispatcherService.name);
        }
        /**
         * Process a commit through AI Analysis, Decision Engine, and ClickUp Sync.
         */
        SyncDispatcherService_1.prototype.processCommit = function (commitId) {
            return __awaiter(this, void 0, void 0, function () {
                var startTime, commit, repo, config, existingTasks, err_1, aiOutput, analysis, decision, suggestion;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0:
                            startTime = Date.now();
                            return [4 /*yield*/, this.prisma.commit.findUnique({
                                    where: { id: commitId },
                                    include: {
                                        repository: {
                                            include: { config: true },
                                        },
                                    },
                                })];
                        case 1:
                            commit = _a.sent();
                            if (!commit) {
                                throw new Error("Commit ".concat(commitId, " not found"));
                            }
                            repo = commit.repository;
                            config = repo.config;
                            existingTasks = [];
                            if (!(config === null || config === void 0 ? void 0 : config.targetListId)) return [3 /*break*/, 5];
                            _a.label = 2;
                        case 2:
                            _a.trys.push([2, 4, , 5]);
                            return [4 /*yield*/, this.clickUpService.getTasksInList(config.targetListId)];
                        case 3:
                            existingTasks = _a.sent();
                            return [3 /*break*/, 5];
                        case 4:
                            err_1 = _a.sent();
                            this.logger.warn("Could not fetch existing ClickUp tasks: ".concat(err_1.message));
                            return [3 /*break*/, 5];
                        case 5: return [4 /*yield*/, this.aiService.analyze({
                                commitSha: commit.sha,
                                commitMessage: commit.message,
                                branchName: commit.branch,
                                authorName: commit.authorName || undefined,
                                changedFiles: commit.changedFiles,
                                additions: commit.additions,
                                deletions: commit.deletions,
                                rawDiff: commit.rawDiff || undefined,
                                existingTasks: existingTasks,
                                customInstructions: (config === null || config === void 0 ? void 0 : config.customInstructions) || undefined,
                            })];
                        case 6:
                            aiOutput = _a.sent();
                            return [4 /*yield*/, this.prisma.aIAnalysisResult.create({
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
                                })];
                        case 7:
                            analysis = _a.sent();
                            decision = this.decisionEngine.evaluate(aiOutput, config, commit.branch);
                            return [4 /*yield*/, this.prisma.taskSuggestion.create({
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
                                })];
                        case 8:
                            suggestion = _a.sent();
                            if (!(decision.status === client_1.SuggestionStatus.APPROVED && (config === null || config === void 0 ? void 0 : config.targetListId))) return [3 /*break*/, 10];
                            return [4 /*yield*/, this.executeClickUpSync(suggestion.id, config.targetListId, commit, aiOutput)];
                        case 9:
                            _a.sent();
                            return [3 /*break*/, 11];
                        case 10:
                            this.logger.log("Suggestion ".concat(suggestion.id, " kept at status ").concat(decision.status, ". Awaiting manual approval or ignored."));
                            _a.label = 11;
                        case 11: return [2 /*return*/, suggestion];
                    }
                });
            });
        };
        /**
         * Execute actual ClickUp task creation or update
         */
        SyncDispatcherService_1.prototype.executeClickUpSync = function (suggestionId, listId, commitParam, aiOutputParam) {
            return __awaiter(this, void 0, void 0, function () {
                var startTime, suggestion, commit, repo, priorityMap, priority, taskRes, clickupId, clickupUrl, taskId, err_2;
                var _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0:
                            startTime = Date.now();
                            return [4 /*yield*/, this.prisma.taskSuggestion.findUnique({
                                    where: { id: suggestionId },
                                    include: {
                                        commit: { include: { repository: true } },
                                        analysis: true,
                                    },
                                })];
                        case 1:
                            suggestion = _b.sent();
                            if (!suggestion)
                                throw new Error("Suggestion ".concat(suggestionId, " not found"));
                            commit = commitParam || suggestion.commit;
                            repo = commit === null || commit === void 0 ? void 0 : commit.repository;
                            _b.label = 2;
                        case 2:
                            _b.trys.push([2, 13, , 16]);
                            if (!(suggestion.action === client_1.ActionDecision.CREATE_TASK)) return [3 /*break*/, 8];
                            priorityMap = {
                                URGENT: 1,
                                HIGH: 2,
                                NORMAL: 3,
                                LOW: 4,
                            };
                            priority = suggestion.analysis ? priorityMap[suggestion.analysis.suggestedPriority] || 3 : 3;
                            return [4 /*yield*/, this.clickUpService.createTask(listId, {
                                    name: suggestion.proposedTitle,
                                    description: "".concat(suggestion.proposedDescription, "\n\n**Commit Reference:** [").concat(commit.sha.slice(0, 7), "](").concat(commit.url || '#', ") by @").concat(commit.authorName || 'developer'),
                                    priority: priority,
                                    tags: ((_a = suggestion.analysis) === null || _a === void 0 ? void 0 : _a.affectedModules) || [],
                                })];
                        case 3:
                            taskRes = _b.sent();
                            clickupId = taskRes.id;
                            clickupUrl = taskRes.url || "https://app.clickup.com/t/".concat(clickupId);
                            // Save local ClickUp task mapping
                            return [4 /*yield*/, this.prisma.clickUpTask.upsert({
                                    where: { clickUpId: clickupId },
                                    create: {
                                        clickUpId: clickupId,
                                        url: clickupUrl,
                                        title: suggestion.proposedTitle,
                                        description: suggestion.proposedDescription,
                                        listId: listId,
                                        repositoryId: repo.id,
                                        linkedCommitShas: [commit.sha],
                                    },
                                    update: {
                                        linkedCommitShas: { push: commit.sha },
                                    },
                                })];
                        case 4:
                            // Save local ClickUp task mapping
                            _b.sent();
                            // Update Suggestion state
                            return [4 /*yield*/, this.prisma.taskSuggestion.update({
                                    where: { id: suggestion.id },
                                    data: {
                                        status: client_1.SuggestionStatus.SYNCED,
                                        clickupTaskId: clickupId,
                                        clickupTaskUrl: clickupUrl,
                                    },
                                })];
                        case 5:
                            // Update Suggestion state
                            _b.sent();
                            // Add commit link comment
                            return [4 /*yield*/, this.clickUpService.addComment(clickupId, "\uD83D\uDE80 **Git-ClickUp Bridge Sync**\nLinked commit [".concat(commit.sha.slice(0, 7), "](").concat(commit.url || '#', "): \"").concat(commit.message.split('\n')[0], "\""))];
                        case 6:
                            // Add commit link comment
                            _b.sent();
                            // Record Sync Log
                            return [4 /*yield*/, this.prisma.syncLog.create({
                                    data: {
                                        repositoryId: repo.id,
                                        suggestionId: suggestion.id,
                                        action: 'CREATE_TASK',
                                        clickUpTaskId: clickupId,
                                        status: 'SUCCESS',
                                        durationMs: Date.now() - startTime,
                                        details: { taskUrl: clickupUrl, commitSha: commit.sha },
                                    },
                                })];
                        case 7:
                            // Record Sync Log
                            _b.sent();
                            this.logger.log("Successfully created ClickUp task ".concat(clickupId, " for suggestion ").concat(suggestion.id));
                            return [3 /*break*/, 12];
                        case 8:
                            if (!(suggestion.action === client_1.ActionDecision.UPDATE_TASK && suggestion.targetClickUpTaskId)) return [3 /*break*/, 12];
                            taskId = suggestion.targetClickUpTaskId;
                            return [4 /*yield*/, this.clickUpService.addComment(taskId, "\uD83D\uDD04 **Update via Git-ClickUp Bridge**\n\n".concat(suggestion.proposedDescription, "\n\nCommit: [").concat(commit.sha.slice(0, 7), "](").concat(commit.url || '#', ")"))];
                        case 9:
                            _b.sent();
                            return [4 /*yield*/, this.prisma.taskSuggestion.update({
                                    where: { id: suggestion.id },
                                    data: {
                                        status: client_1.SuggestionStatus.SYNCED,
                                        clickupTaskId: taskId,
                                    },
                                })];
                        case 10:
                            _b.sent();
                            return [4 /*yield*/, this.prisma.syncLog.create({
                                    data: {
                                        repositoryId: repo.id,
                                        suggestionId: suggestion.id,
                                        action: 'UPDATE_TASK',
                                        clickUpTaskId: taskId,
                                        status: 'SUCCESS',
                                        durationMs: Date.now() - startTime,
                                    },
                                })];
                        case 11:
                            _b.sent();
                            _b.label = 12;
                        case 12: return [3 /*break*/, 16];
                        case 13:
                            err_2 = _b.sent();
                            this.logger.error("Failed to synchronize ClickUp task for suggestion ".concat(suggestion.id, ": ").concat(err_2.message));
                            return [4 /*yield*/, this.prisma.taskSuggestion.update({
                                    where: { id: suggestion.id },
                                    data: { status: client_1.SuggestionStatus.FAILED },
                                })];
                        case 14:
                            _b.sent();
                            return [4 /*yield*/, this.prisma.syncLog.create({
                                    data: {
                                        repositoryId: repo.id,
                                        suggestionId: suggestion.id,
                                        action: suggestion.action,
                                        status: 'FAILED',
                                        durationMs: Date.now() - startTime,
                                        errorMessage: err_2.message,
                                    },
                                })];
                        case 15:
                            _b.sent();
                            throw err_2;
                        case 16: return [2 /*return*/];
                    }
                });
            });
        };
        return SyncDispatcherService_1;
    }());
    __setFunctionName(_classThis, "SyncDispatcherService");
    (function () {
        var _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        SyncDispatcherService = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return SyncDispatcherService = _classThis;
}();
exports.SyncDispatcherService = SyncDispatcherService;
