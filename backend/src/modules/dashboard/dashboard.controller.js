"use strict";
var __runInitializers = (this && this.__runInitializers) || function (thisArg, initializers, value) {
    var useValue = arguments.length > 2;
    for (var i = 0; i < initializers.length; i++) {
        value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
    }
    return useValue ? value : void 0;
};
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
exports.DashboardController = void 0;
var common_1 = require("@nestjs/common");
var swagger_1 = require("@nestjs/swagger");
var DashboardController = function () {
    var _classDecorators = [(0, swagger_1.ApiTags)('Dashboard'), (0, common_1.Controller)('dashboard')];
    var _classDescriptor;
    var _classExtraInitializers = [];
    var _classThis;
    var _instanceExtraInitializers = [];
    var _getStats_decorators;
    var _getCharts_decorators;
    var DashboardController = _classThis = /** @class */ (function () {
        function DashboardController_1(prisma) {
            this.prisma = (__runInitializers(this, _instanceExtraInitializers), prisma);
        }
        DashboardController_1.prototype.getStats = function () {
            return __awaiter(this, void 0, void 0, function () {
                var _a, totalRepositories, totalCommits, totalTasksCreated, totalTasksUpdated, pendingReview, failedSyncs, recentActivities, recentTasks;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4 /*yield*/, Promise.all([
                                this.prisma.repository.count({ where: { isActive: true } }),
                                this.prisma.commit.count(),
                                this.prisma.taskSuggestion.count({ where: { status: 'SYNCED', action: 'CREATE_TASK' } }),
                                this.prisma.taskSuggestion.count({ where: { status: 'SYNCED', action: 'UPDATE_TASK' } }),
                                this.prisma.taskSuggestion.count({ where: { status: 'PENDING_REVIEW' } }),
                                this.prisma.syncLog.count({ where: { status: 'FAILED' } }),
                            ])];
                        case 1:
                            _a = _b.sent(), totalRepositories = _a[0], totalCommits = _a[1], totalTasksCreated = _a[2], totalTasksUpdated = _a[3], pendingReview = _a[4], failedSyncs = _a[5];
                            return [4 /*yield*/, this.prisma.commit.findMany({
                                    take: 6,
                                    orderBy: { createdAt: 'desc' },
                                    include: {
                                        repository: true,
                                        suggestions: true,
                                    },
                                })];
                        case 2:
                            recentActivities = _b.sent();
                            return [4 /*yield*/, this.prisma.clickUpTask.findMany({
                                    take: 6,
                                    orderBy: { createdAt: 'desc' },
                                    include: { repository: true },
                                })];
                        case 3:
                            recentTasks = _b.sent();
                            return [2 /*return*/, {
                                    overview: {
                                        totalRepositories: totalRepositories,
                                        totalCommits: totalCommits,
                                        totalTasksCreated: totalTasksCreated,
                                        totalTasksUpdated: totalTasksUpdated,
                                        pendingReview: pendingReview,
                                        failedSyncs: failedSyncs,
                                    },
                                    recentActivities: recentActivities,
                                    recentTasks: recentTasks,
                                }];
                    }
                });
            });
        };
        DashboardController_1.prototype.getCharts = function () {
            return __awaiter(this, void 0, void 0, function () {
                var days, now, i, d, dayStr, start, end, _a, commits, tasks;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0:
                            days = [];
                            now = new Date();
                            i = 6;
                            _b.label = 1;
                        case 1:
                            if (!(i >= 0)) return [3 /*break*/, 4];
                            d = new Date(now);
                            d.setDate(d.getDate() - i);
                            dayStr = d.toISOString().split('T')[0];
                            start = new Date("".concat(dayStr, "T00:00:00.000Z"));
                            end = new Date("".concat(dayStr, "T23:59:59.999Z"));
                            return [4 /*yield*/, Promise.all([
                                    this.prisma.commit.count({
                                        where: { createdAt: { gte: start, lte: end } },
                                    }),
                                    this.prisma.taskSuggestion.count({
                                        where: { status: 'SYNCED', createdAt: { gte: start, lte: end } },
                                    }),
                                ])];
                        case 2:
                            _a = _b.sent(), commits = _a[0], tasks = _a[1];
                            days.push({
                                date: dayStr,
                                commits: commits,
                                tasks: tasks,
                            });
                            _b.label = 3;
                        case 3:
                            i--;
                            return [3 /*break*/, 1];
                        case 4: return [2 /*return*/, days];
                    }
                });
            });
        };
        return DashboardController_1;
    }());
    __setFunctionName(_classThis, "DashboardController");
    (function () {
        var _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        _getStats_decorators = [(0, swagger_1.ApiOperation)({ summary: 'Get aggregated dashboard metrics and summary' }), (0, common_1.Get)('stats')];
        _getCharts_decorators = [(0, swagger_1.ApiOperation)({ summary: 'Get activity charts data' }), (0, common_1.Get)('charts')];
        __esDecorate(_classThis, null, _getStats_decorators, { kind: "method", name: "getStats", static: false, private: false, access: { has: function (obj) { return "getStats" in obj; }, get: function (obj) { return obj.getStats; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(_classThis, null, _getCharts_decorators, { kind: "method", name: "getCharts", static: false, private: false, access: { has: function (obj) { return "getCharts" in obj; }, get: function (obj) { return obj.getCharts; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        DashboardController = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return DashboardController = _classThis;
}();
exports.DashboardController = DashboardController;
