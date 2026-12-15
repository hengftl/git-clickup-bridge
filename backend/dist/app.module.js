"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const database_module_1 = require("./database/database.module");
const webhooks_module_1 = require("./modules/webhooks/webhooks.module");
const ai_module_1 = require("./modules/ai/ai.module");
const decision_module_1 = require("./modules/decision/decision.module");
const clickup_module_1 = require("./modules/clickup/clickup.module");
const sync_module_1 = require("./modules/sync/sync.module");
const repositories_module_1 = require("./modules/repositories/repositories.module");
const review_module_1 = require("./modules/review/review.module");
const dashboard_module_1 = require("./modules/dashboard/dashboard.module");
const logs_module_1 = require("./modules/logs/logs.module");
const settings_module_1 = require("./modules/settings/settings.module");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({ isGlobal: true }),
            database_module_1.DatabaseModule,
            ai_module_1.AIModule,
            decision_module_1.DecisionModule,
            clickup_module_1.ClickUpModule,
            sync_module_1.SyncModule,
            webhooks_module_1.WebhooksModule,
            repositories_module_1.RepositoriesModule,
            review_module_1.ReviewModule,
            dashboard_module_1.DashboardModule,
            logs_module_1.LogsModule,
            settings_module_1.SettingsModule,
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map