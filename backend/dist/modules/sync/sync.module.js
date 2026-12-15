"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SyncModule = void 0;
const common_1 = require("@nestjs/common");
const sync_dispatcher_service_1 = require("./sync-dispatcher.service");
const clickup_module_1 = require("../clickup/clickup.module");
const ai_module_1 = require("../ai/ai.module");
const decision_module_1 = require("../decision/decision.module");
let SyncModule = class SyncModule {
};
exports.SyncModule = SyncModule;
exports.SyncModule = SyncModule = __decorate([
    (0, common_1.Module)({
        imports: [clickup_module_1.ClickUpModule, ai_module_1.AIModule, decision_module_1.DecisionModule],
        providers: [sync_dispatcher_service_1.SyncDispatcherService],
        exports: [sync_dispatcher_service_1.SyncDispatcherService],
    })
], SyncModule);
//# sourceMappingURL=sync.module.js.map