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
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebhooksController = void 0;
var common_1 = require("@nestjs/common");
var swagger_1 = require("@nestjs/swagger");
var crypto_util_1 = require("../../common/security/crypto.util");
var WebhooksController = function () {
    var _classDecorators = [(0, swagger_1.ApiTags)('Webhooks'), (0, common_1.Controller)('webhooks')];
    var _classDescriptor;
    var _classExtraInitializers = [];
    var _classThis;
    var _instanceExtraInitializers = [];
    var _handleGithubWebhook_decorators;
    var WebhooksController = _classThis = /** @class */ (function () {
        function WebhooksController_1(prisma, syncDispatcher) {
            this.prisma = (__runInitializers(this, _instanceExtraInitializers), prisma);
            this.syncDispatcher = syncDispatcher;
            this.logger = new common_1.Logger(WebhooksController.name);
        }
        WebhooksController_1.prototype.handleGithubWebhook = function (deliveryId, event, signature, payload, req) {
            return __awaiter(this, void 0, void 0, function () {
                var existingDelivery, repoFullName, repo, _a, rawSecret, rawBody, isValid, webhookRecord;
                var _this = this;
                var _b;
                return __generator(this, function (_c) {
                    switch (_c.label) {
                        case 0:
                            if (!deliveryId) {
                                throw new common_1.BadRequestException('Missing X-GitHub-Delivery header');
                            }
                            this.logger.log("Received GitHub webhook: event=\"".concat(event, "\", delivery=\"").concat(deliveryId, "\""));
                            return [4 /*yield*/, this.prisma.webhookEvent.findUnique({
                                    where: { deliveryId: deliveryId },
                                })];
                        case 1:
                            existingDelivery = _c.sent();
                            if (existingDelivery) {
                                this.logger.warn("Duplicate webhook event ignored: ".concat(deliveryId));
                                return [2 /*return*/, { status: 'duplicate_ignored', deliveryId: deliveryId }];
                            }
                            repoFullName = (_b = payload.repository) === null || _b === void 0 ? void 0 : _b.full_name;
                            if (!repoFullName) return [3 /*break*/, 3];
                            return [4 /*yield*/, this.prisma.repository.findUnique({
                                    where: { fullName: repoFullName },
                                    include: { config: true },
                                })];
                        case 2:
                            _a = _c.sent();
                            return [3 /*break*/, 4];
                        case 3:
                            _a = null;
                            _c.label = 4;
                        case 4:
                            repo = _a;
                            // 3. Signature Verification
                            if (repo === null || repo === void 0 ? void 0 : repo.webhookSecret) {
                                rawSecret = (0, crypto_util_1.decryptSecret)(repo.webhookSecret);
                                rawBody = req.rawBody || JSON.stringify(payload);
                                isValid = (0, crypto_util_1.verifyGithubSignature)(rawBody, signature, rawSecret);
                                if (!isValid) {
                                    this.logger.error("Invalid webhook signature for repo ".concat(repoFullName));
                                    throw new common_1.UnauthorizedException('Invalid GitHub webhook HMAC signature');
                                }
                            }
                            return [4 /*yield*/, this.prisma.webhookEvent.create({
                                    data: {
                                        deliveryId: deliveryId,
                                        event: event,
                                        repositoryId: (repo === null || repo === void 0 ? void 0 : repo.id) || null,
                                        payload: payload,
                                        processed: false,
                                    },
                                })];
                        case 5:
                            webhookRecord = _c.sent();
                            // 5. Asynchronous Processing (Decoupled execution)
                            setImmediate(function () { return __awaiter(_this, void 0, void 0, function () {
                                var err_1;
                                return __generator(this, function (_a) {
                                    switch (_a.label) {
                                        case 0:
                                            _a.trys.push([0, 3, , 5]);
                                            return [4 /*yield*/, this.processGithubEvent(event, payload, repo)];
                                        case 1:
                                            _a.sent();
                                            return [4 /*yield*/, this.prisma.webhookEvent.update({
                                                    where: { id: webhookRecord.id },
                                                    data: { processed: true },
                                                })];
                                        case 2:
                                            _a.sent();
                                            return [3 /*break*/, 5];
                                        case 3:
                                            err_1 = _a.sent();
                                            this.logger.error("Error processing webhook ".concat(deliveryId, ": ").concat(err_1.message), err_1.stack);
                                            return [4 /*yield*/, this.prisma.webhookEvent.update({
                                                    where: { id: webhookRecord.id },
                                                    data: { error: err_1.message },
                                                })];
                                        case 4:
                                            _a.sent();
                                            return [3 /*break*/, 5];
                                        case 5: return [2 /*return*/];
                                    }
                                });
                            }); });
                            return [2 /*return*/, { status: 'accepted', deliveryId: deliveryId }];
                    }
                });
            });
        };
        WebhooksController_1.prototype.processGithubEvent = function (event, payload, repo) {
            return __awaiter(this, void 0, void 0, function () {
                var ref, branch, commits, _i, commits_1, c, commitRecord, pr, action, commitRecord;
                var _a, _b, _c, _d, _e, _f, _g;
                return __generator(this, function (_h) {
                    switch (_h.label) {
                        case 0:
                            if (!repo || !repo.isActive) {
                                this.logger.log("Repository ".concat((_a = payload.repository) === null || _a === void 0 ? void 0 : _a.full_name, " not registered or inactive. Skipping commit sync."));
                                return [2 /*return*/];
                            }
                            if (!(event === 'push')) return [3 /*break*/, 6];
                            ref = payload.ref || '';
                            branch = ref.replace('refs/heads/', '');
                            commits = payload.commits || [];
                            this.logger.log("Processing push event on ".concat(repo.fullName, " branch ").concat(branch, " with ").concat(commits.length, " commits"));
                            _i = 0, commits_1 = commits;
                            _h.label = 1;
                        case 1:
                            if (!(_i < commits_1.length)) return [3 /*break*/, 5];
                            c = commits_1[_i];
                            return [4 /*yield*/, this.prisma.commit.upsert({
                                    where: { sha: c.id },
                                    create: {
                                        sha: c.id,
                                        message: c.message,
                                        authorName: ((_b = c.author) === null || _b === void 0 ? void 0 : _b.name) || ((_c = c.author) === null || _c === void 0 ? void 0 : _c.username),
                                        authorEmail: (_d = c.author) === null || _d === void 0 ? void 0 : _d.email,
                                        branch: branch,
                                        url: c.url,
                                        repositoryId: repo.id,
                                        changedFiles: __spreadArray(__spreadArray(__spreadArray([], (c.added || []), true), (c.modified || []), true), (c.removed || []), true),
                                        additions: 0,
                                        deletions: 0,
                                    },
                                    update: {
                                        message: c.message,
                                        branch: branch,
                                    },
                                })];
                        case 2:
                            commitRecord = _h.sent();
                            // Trigger AI analysis and decision pipeline
                            return [4 /*yield*/, this.syncDispatcher.processCommit(commitRecord.id)];
                        case 3:
                            // Trigger AI analysis and decision pipeline
                            _h.sent();
                            _h.label = 4;
                        case 4:
                            _i++;
                            return [3 /*break*/, 1];
                        case 5: return [3 /*break*/, 9];
                        case 6:
                            if (!(event === 'pull_request')) return [3 /*break*/, 9];
                            pr = payload.pull_request;
                            action = payload.action;
                            this.logger.log("Processing pull_request event \"".concat(action, "\" for PR #").concat(pr.number, ": \"").concat(pr.title, "\""));
                            if (!(['opened', 'synchronize', 'closed'].includes(action) && ((_e = pr.head) === null || _e === void 0 ? void 0 : _e.sha))) return [3 /*break*/, 9];
                            return [4 /*yield*/, this.prisma.commit.upsert({
                                    where: { sha: pr.head.sha },
                                    create: {
                                        sha: pr.head.sha,
                                        message: "PR #".concat(pr.number, ": ").concat(pr.title, "\n\n").concat(pr.body || ''),
                                        authorName: (_f = pr.user) === null || _f === void 0 ? void 0 : _f.login,
                                        branch: ((_g = pr.head) === null || _g === void 0 ? void 0 : _g.ref) || 'unknown',
                                        url: pr.html_url,
                                        repositoryId: repo.id,
                                        changedFiles: [],
                                        additions: pr.additions || 0,
                                        deletions: pr.deletions || 0,
                                    },
                                    update: {
                                        message: "PR #".concat(pr.number, ": ").concat(pr.title, "\n\n").concat(pr.body || ''),
                                    },
                                })];
                        case 7:
                            commitRecord = _h.sent();
                            return [4 /*yield*/, this.syncDispatcher.processCommit(commitRecord.id)];
                        case 8:
                            _h.sent();
                            _h.label = 9;
                        case 9: return [2 /*return*/];
                    }
                });
            });
        };
        return WebhooksController_1;
    }());
    __setFunctionName(_classThis, "WebhooksController");
    (function () {
        var _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        _handleGithubWebhook_decorators = [(0, common_1.Post)('github'), (0, common_1.HttpCode)(common_1.HttpStatus.OK), (0, swagger_1.ApiOperation)({ summary: 'Receive GitHub Webhook Events (Push, Pull Request)' }), (0, swagger_1.ApiResponse)({ status: 200, description: 'Webhook received and queued for processing.' })];
        __esDecorate(_classThis, null, _handleGithubWebhook_decorators, { kind: "method", name: "handleGithubWebhook", static: false, private: false, access: { has: function (obj) { return "handleGithubWebhook" in obj; }, get: function (obj) { return obj.handleGithubWebhook; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        WebhooksController = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return WebhooksController = _classThis;
}();
exports.WebhooksController = WebhooksController;
