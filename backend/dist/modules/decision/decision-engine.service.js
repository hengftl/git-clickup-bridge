"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var DecisionEngineService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.DecisionEngineService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
let DecisionEngineService = DecisionEngineService_1 = class DecisionEngineService {
    logger = new common_1.Logger(DecisionEngineService_1.name);
    evaluate(aiOutput, config, branchName) {
        const confidence = aiOutput.confidenceScore;
        const minThreshold = config?.autoApproveMinScore ?? 0.8;
        const operatingMode = config?.operatingMode ?? client_1.OperatingMode.AUTOMATIC;
        const branchFilters = config?.branchFilters ?? ['main', 'master', 'develop'];
        const isBranchMonitored = branchFilters.length === 0 || branchFilters.some(b => branchName.includes(b));
        if (!isBranchMonitored) {
            return {
                action: client_1.ActionDecision.IGNORE,
                status: client_1.SuggestionStatus.REJECTED,
                decisionReason: `Branch '${branchName}' does not match monitored branch filters (${branchFilters.join(', ')}).`,
                proposedTitle: aiOutput.taskTitle,
                proposedDescription: aiOutput.taskDescription,
                confidenceScore: confidence,
            };
        }
        let action = client_1.ActionDecision[aiOutput.recommendedAction] || client_1.ActionDecision.CREATE_TASK;
        let status = client_1.SuggestionStatus.PENDING_REVIEW;
        let reason = aiOutput.reasoning || 'Evaluated by Decision Engine';
        if (action === client_1.ActionDecision.IGNORE) {
            status = client_1.SuggestionStatus.REJECTED;
            reason = `Ignored: ${reason}`;
        }
        else if (operatingMode === client_1.OperatingMode.REVIEW) {
            status = client_1.SuggestionStatus.PENDING_REVIEW;
            reason = `Repository is in REVIEW mode. Sent to Task Review Center for approval.`;
        }
        else if (confidence < minThreshold) {
            status = client_1.SuggestionStatus.PENDING_REVIEW;
            reason = `Confidence score (${confidence.toFixed(2)}) is below auto-approval threshold (${minThreshold.toFixed(2)}). Sent to Review Center.`;
        }
        else {
            status = client_1.SuggestionStatus.APPROVED;
            reason = `Auto-approved in AUTOMATIC mode with high confidence (${confidence.toFixed(2)} >= ${minThreshold.toFixed(2)}).`;
        }
        this.logger.log(`Decision made: Action=${action}, Status=${status}, Reason=${reason}`);
        return {
            action,
            status,
            decisionReason: reason,
            proposedTitle: aiOutput.taskTitle,
            proposedDescription: this.formatTaskDescription(aiOutput),
            targetClickUpTaskId: aiOutput.targetExistingTaskId,
            confidenceScore: confidence,
        };
    }
    formatTaskDescription(ai) {
        return `## 🎯 Development Objective
${ai.developmentObjective}

## 📝 Implementation Summary
${ai.implementationSummary}

## 🔬 Technical Details
${ai.technicalDetails}

## 📦 Affected Modules
${ai.affectedModules.map(m => `- \`${m}\``).join('\n') || '- Global'}

---
*Generated automatically by **Git-ClickUp Bridge** (Confidence: ${(ai.confidenceScore * 100).toFixed(0)}%, Category: **${ai.category}**)*`;
    }
};
exports.DecisionEngineService = DecisionEngineService;
exports.DecisionEngineService = DecisionEngineService = DecisionEngineService_1 = __decorate([
    (0, common_1.Injectable)()
], DecisionEngineService);
//# sourceMappingURL=decision-engine.service.js.map