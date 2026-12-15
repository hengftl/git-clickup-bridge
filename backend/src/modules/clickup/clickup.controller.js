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
exports.ClickUpController = void 0;
var common_1 = require("@nestjs/common");
var swagger_1 = require("@nestjs/swagger");
var crypto_util_1 = require("../../common/security/crypto.util");
var ClickUpController = function () {
    var _classDecorators = [(0, swagger_1.ApiTags)('ClickUp'), (0, common_1.Controller)('clickup')];
    var _classDescriptor;
    var _classExtraInitializers = [];
    var _classThis;
    var _instanceExtraInitializers = [];
    var _verify_decorators;
    var _saveToken_decorators;
    var _getWorkspaces_decorators;
    var _getSpaces_decorators;
    var _getFolders_decorators;
    var _getListsInFolder_decorators;
    var _getFolderlessLists_decorators;
    var _getTasksInList_decorators;
    var ClickUpController = _classThis = /** @class */ (function () {
        function ClickUpController_1(clickUpService, prisma) {
            this.clickUpService = (__runInitializers(this, _instanceExtraInitializers), clickUpService);
            this.prisma = prisma;
        }
        ClickUpController_1.prototype.verify = function () {
            return __awaiter(this, void 0, void 0, function () {
                return __generator(this, function (_a) {
                    return [2 /*return*/, this.clickUpService.verifyAuth()];
                });
            });
        };
        ClickUpController_1.prototype.saveToken = function (token) {
            return __awaiter(this, void 0, void 0, function () {
                var encrypted;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0:
                            if (!token)
                                throw new Error('Token is required');
                            encrypted = (0, crypto_util_1.encryptSecret)(token);
                            return [4 /*yield*/, this.prisma.integration.upsert({
                                    where: { provider: 'clickup' },
                                    create: { provider: 'clickup', encryptedKey: encrypted, isActive: true },
                                    update: { encryptedKey: encrypted, isActive: true },
                                })];
                        case 1:
                            _a.sent();
                            return [2 /*return*/, { success: true, message: 'ClickUp token securely stored.' }];
                    }
                });
            });
        };
        ClickUpController_1.prototype.getWorkspaces = function () {
            return __awaiter(this, void 0, void 0, function () {
                return __generator(this, function (_a) {
                    return [2 /*return*/, this.clickUpService.getWorkspaces()];
                });
            });
        };
        ClickUpController_1.prototype.getSpaces = function (workspaceId) {
            return __awaiter(this, void 0, void 0, function () {
                return __generator(this, function (_a) {
                    return [2 /*return*/, this.clickUpService.getSpaces(workspaceId)];
                });
            });
        };
        ClickUpController_1.prototype.getFolders = function (spaceId) {
            return __awaiter(this, void 0, void 0, function () {
                return __generator(this, function (_a) {
                    return [2 /*return*/, this.clickUpService.getFolders(spaceId)];
                });
            });
        };
        ClickUpController_1.prototype.getListsInFolder = function (folderId) {
            return __awaiter(this, void 0, void 0, function () {
                return __generator(this, function (_a) {
                    return [2 /*return*/, this.clickUpService.getListsInFolder(folderId)];
                });
            });
        };
        ClickUpController_1.prototype.getFolderlessLists = function (spaceId) {
            return __awaiter(this, void 0, void 0, function () {
                return __generator(this, function (_a) {
                    return [2 /*return*/, this.clickUpService.getFolderlessLists(spaceId)];
                });
            });
        };
        ClickUpController_1.prototype.getTasksInList = function (listId) {
            return __awaiter(this, void 0, void 0, function () {
                return __generator(this, function (_a) {
                    return [2 /*return*/, this.clickUpService.getTasksInList(listId)];
                });
            });
        };
        return ClickUpController_1;
    }());
    __setFunctionName(_classThis, "ClickUpController");
    (function () {
        var _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        _verify_decorators = [(0, swagger_1.ApiOperation)({ summary: 'Verify ClickUp authentication status' }), (0, common_1.Get)('verify')];
        _saveToken_decorators = [(0, swagger_1.ApiOperation)({ summary: 'Save ClickUp API Personal Token' }), (0, common_1.Post)('token')];
        _getWorkspaces_decorators = [(0, swagger_1.ApiOperation)({ summary: 'List available Workspaces (Teams)' }), (0, common_1.Get)('workspaces')];
        _getSpaces_decorators = [(0, swagger_1.ApiOperation)({ summary: 'List Spaces in Workspace' }), (0, common_1.Get)('workspaces/:workspaceId/spaces')];
        _getFolders_decorators = [(0, swagger_1.ApiOperation)({ summary: 'List Folders in Space' }), (0, common_1.Get)('spaces/:spaceId/folders')];
        _getListsInFolder_decorators = [(0, swagger_1.ApiOperation)({ summary: 'List Lists in Folder' }), (0, common_1.Get)('folders/:folderId/lists')];
        _getFolderlessLists_decorators = [(0, swagger_1.ApiOperation)({ summary: 'List Folderless Lists in Space' }), (0, common_1.Get)('spaces/:spaceId/lists')];
        _getTasksInList_decorators = [(0, swagger_1.ApiOperation)({ summary: 'List active tasks in list' }), (0, common_1.Get)('lists/:listId/tasks')];
        __esDecorate(_classThis, null, _verify_decorators, { kind: "method", name: "verify", static: false, private: false, access: { has: function (obj) { return "verify" in obj; }, get: function (obj) { return obj.verify; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(_classThis, null, _saveToken_decorators, { kind: "method", name: "saveToken", static: false, private: false, access: { has: function (obj) { return "saveToken" in obj; }, get: function (obj) { return obj.saveToken; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(_classThis, null, _getWorkspaces_decorators, { kind: "method", name: "getWorkspaces", static: false, private: false, access: { has: function (obj) { return "getWorkspaces" in obj; }, get: function (obj) { return obj.getWorkspaces; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(_classThis, null, _getSpaces_decorators, { kind: "method", name: "getSpaces", static: false, private: false, access: { has: function (obj) { return "getSpaces" in obj; }, get: function (obj) { return obj.getSpaces; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(_classThis, null, _getFolders_decorators, { kind: "method", name: "getFolders", static: false, private: false, access: { has: function (obj) { return "getFolders" in obj; }, get: function (obj) { return obj.getFolders; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(_classThis, null, _getListsInFolder_decorators, { kind: "method", name: "getListsInFolder", static: false, private: false, access: { has: function (obj) { return "getListsInFolder" in obj; }, get: function (obj) { return obj.getListsInFolder; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(_classThis, null, _getFolderlessLists_decorators, { kind: "method", name: "getFolderlessLists", static: false, private: false, access: { has: function (obj) { return "getFolderlessLists" in obj; }, get: function (obj) { return obj.getFolderlessLists; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(_classThis, null, _getTasksInList_decorators, { kind: "method", name: "getTasksInList", static: false, private: false, access: { has: function (obj) { return "getTasksInList" in obj; }, get: function (obj) { return obj.getTasksInList; } }, metadata: _metadata }, null, _instanceExtraInitializers);
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        ClickUpController = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return ClickUpController = _classThis;
}();
exports.ClickUpController = ClickUpController;
