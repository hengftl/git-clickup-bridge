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
exports.ReviewController = void 0;
var common_1 = require("@nestjs/common");
var swagger_1 = require("@nestjs/swagger");
var client_1 = require("@prisma/client");
var ReviewController = function () {
    var _classDecorators = [(0, swagger_1.ApiTags)('Task Review'), (0, common_1.Controller)('review')];
    var _classDescriptor;
    var _classExtraInitializers = [];
    var _classThis;
    var _instanceExtraInitializers = [];
    var _getSuggestions_decorators;
    var _getSuggestion_decorators;
    var _updateSuggestion_decorators;
    var _approveSuggestion_decorators;
    var _rejectSuggestion_decorators;
    var ReviewController = _classThis = /** @class */ (function () {
        function ReviewController_1(prisma, syncDispatcher) {
            this.prisma = (__runInitializers(this, _instanceExtraInitializers), prisma);
            this.syncDispatcher = syncDispatcher;
        }
        ReviewController_1.prototype.getSuggestions = function (status, repoId) {
            return __awaiter(this, void 0, void 0, function () {
                var where;
                return __generator(this, function (_a) {
                    where = {};
                    if (status)
                        where.status = status;
                    if (repoId)
                        where.repositoryId = repoId;
                    return [2 /*return*/, this.prisma.taskSuggestion.findMany({
                            where: where,
                            include: {
                                repository: true,
                                commit: true,
                                analysis: true,
                            },
                            orderBy: { createdAt: 'desc' },
                            take: 50,
                        })];
                });
            });
        };
        ReviewController_1.prototype.getSuggestion = function (id) {
            return __awaiter(this, void 0, void 0, function () {
                var s;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0: return [4 /*yield*/, this.prisma.taskSuggestion.findUnique({
                                where: { id: id },
                                include: {
                                    repository: { include: { config: true } },
                                    commit: true,
                                    analysis: true,
                                    syncLogs: true,
                                },
                            })];
                        case 1:
                            s = _a.sent();
                            if (!s)
                                throw new common_1.NotFoundException('Suggestion not found');
                            return [2 /*return*/, s];
                    }
                });
            });
        };
        ReviewController_1.prototype.updateSuggestion = function (id, body) {
            return __awaiter(this, void 0, void 0, function () {
                return __generator(this, function (_a) {
                    return [2 /*return*/, this.prisma.taskSuggestion.update({
                            where: { id: id },
                            data: body,
                        })];
                });
            });
        };
        ReviewController_1.prototype.approveSuggestion = function (id, listId) {
            return __awaiter(this, void 0, void 0, function () {
                var suggestion, targetListId;
                var _a;
                return __generator(this, function (_b) {
                    switch (_b.label) {
                        case 0: return [4 /*yield*/, this.prisma.taskSuggestion.findUnique({
                                where: { id: id },
                                include: { repository: { include: { config: true } } },
                            })];
                        case 1:
                            suggestion = _b.sent();
                            if (!suggestion)
                                throw new common_1.NotFoundException('Suggestion not found');
                            targetListId = listId || ((_a = suggestion.repository.config) === null || _a === void 0 ? void 0 : _a.targetListId);
                            if (!targetListId) {
                                throw new Error('Target ClickUp List ID is required for synchronization.');
                            }
                            // Update status to APPROVED
                            return [4 /*yield*/, this.prisma.taskSuggestion.update({
                                    where: { id: id },
                                    data: { status: client_1.SuggestionStatus.APPROVED },
                                })];
                        case 2:
                            // Update status to APPROVED
                            _b.sent();
                            // Execute sync
                            return [4 /*yield*/, this.syncDispatcher.executeClickUpSync(suggestion.id, targetListId)];
                        case 3:
                            // Execute sync
                            _b.sent();
                            return [2 /*return*/, this.prisma.taskSuggestion.findUnique({
                                    where: { id: id },
                                    include: { syncLogs: true },
                                })];
                    }
                });
            });
        };
        ReviewController_1.prototype.rejectSuggestion = function (id, reason) {
            return __awaiter(this, void 0, void 0, function () {
                return __generator(this, function (_a) {
                    return [2 /*return*/, this.prisma.taskSuggestion.update({
                            where: { id: id },
                            data: {
                                status: client_1.SuggestionStatus.REJECTED,
                                reviewNotes: reason || 'Rejected by user',
                            },
                        })];
                });
            });
        };
        return ReviewController_1;
    }());
    __setFunctionName(_classThis, "ReviewController");
    (function () {
        var _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        _getSuggestions_decorators = [(0, swagger_1.ApiOperation)({ summary: 'List task suggestions pending review or all' }), (0, common_1.Get)('suggestions')];
        _getSuggestion_decorators = [(0, swagger_1.ApiOperation)({ summary: 'Get suggestion details' }), (0, common_1.Get)('suggestions/:id')];
        _updateSuggestion_decorators = [(0, swagger_1.ApiOperation)({ summary: 'Edit proposed title or description before approval' }), (0, common_1.Patch)('suggestions/:id')];
        _approveSuggestion_decorators = [(0, swagger_1.ApiOperation)({ summary: 'Approve suggestion and trigger ClickUp sync' }), (0, common_1.Post)('suggestions/:id/approve')];
        _rejectSuggestion_decorators = [(0, swagger_1.ApiOperation)({ summary: 'Reject suggestion' }), (0, common_1.Post)('suggestions/:id/reject')];
        __esDecorate(_classThis, null, _getSuggestions_decorators, { kind: "method", name: "getSuggestions", static: false, private: false, access: { has: function (obj) { return "getSuggestions" in obj; }, get: function (obj) { return obj.getSuggestions; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(_classThis, null, _getSuggestion_decorators, { kind: "method", name: "getSuggestion", static: false, private: false, access: { has: function (obj) { return "getSuggestion" in obj; }, get: function (obj) { return obj.getSuggestion; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(_classThis, null, _updateSuggestion_decorators, { kind: "method", name: "updateSuggestion", static: false, private: false, access: { has: function (obj) { return "updateSuggestion" in obj; }, get: function (obj) { return obj.updateSuggestion; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(_classThis, null, _approveSuggestion_decorators, { kind: "method", name: "approveSuggestion", static: false, private: false, access: { has: function (obj) { return "approveSuggestion" in obj; }, get: function (obj) { return obj.approveSuggestion; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(_classThis, null, _rejectSuggestion_decorators, { kind: "method", name: "rejectSuggestion", static: false, private: false, access: { has: function (obj) { return "rejectSuggestion" in obj; }, get: function (obj) { return obj.rejectSuggestion; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        ReviewController = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return ReviewController = _classThis;
}();
exports.ReviewController = ReviewController;
