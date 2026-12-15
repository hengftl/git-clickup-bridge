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
var __setFunctionName = (this && this.__setFunctionName) || function (f, name, prefix) {
    if (typeof name === "symbol") name = name.description ? "[".concat(name.description, "]") : "";
    return Object.defineProperty(f, "name", { configurable: true, value: prefix ? "".concat(prefix, " ", name) : name });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DecisionEngineService = void 0;
var common_1 = require("@nestjs/common");
var client_1 = require("@prisma/client");
var DecisionEngineService = function () {
    var _classDecorators = [(0, common_1.Injectable)()];
    var _classDescriptor;
    var _classExtraInitializers = [];
    var _classThis;
    var DecisionEngineService = _classThis = /** @class */ (function () {
        function DecisionEngineService_1() {
            this.logger = new common_1.Logger(DecisionEngineService.name);
        }
        DecisionEngineService_1.prototype.evaluate = function (aiOutput, config, branchName) {
            var _a, _b, _c;
            var confidence = aiOutput.confidenceScore;
            var minThreshold = (_a = config === null || config === void 0 ? void 0 : config.autoApproveMinScore) !== null && _a !== void 0 ? _a : 0.8;
            var operatingMode = (_b = config === null || config === void 0 ? void 0 : config.operatingMode) !== null && _b !== void 0 ? _b : client_1.OperatingMode.AUTOMATIC;
            var branchFilters = (_c = config === null || config === void 0 ? void 0 : config.branchFilters) !== null && _c !== void 0 ? _c : ['main', 'master', 'develop'];
            // 1. Branch check: if configured branch filters exist, check if current branch is monitored
            var isBranchMonitored = branchFilters.length === 0 || branchFilters.some(function (b) { return branchName.includes(b); });
            if (!isBranchMonitored) {
                return {
                    action: client_1.ActionDecision.IGNORE,
                    status: client_1.SuggestionStatus.REJECTED,
                    decisionReason: "Branch '".concat(branchName, "' does not match monitored branch filters (").concat(branchFilters.join(', '), ")."),
                    proposedTitle: aiOutput.taskTitle,
                    proposedDescription: aiOutput.taskDescription,
                    confidenceScore: confidence,
                };
            }
            // 2. Action mapping from AI output
            var action = client_1.ActionDecision[aiOutput.recommendedAction] || client_1.ActionDecision.CREATE_TASK;
            // 3. Status determination: Review mode vs Automatic mode
            var status = client_1.SuggestionStatus.PENDING_REVIEW;
            var reason = aiOutput.reasoning || 'Evaluated by Decision Engine';
            if (action === client_1.ActionDecision.IGNORE) {
                status = client_1.SuggestionStatus.REJECTED;
                reason = "Ignored: ".concat(reason);
            }
            else if (operatingMode === client_1.OperatingMode.REVIEW) {
                status = client_1.SuggestionStatus.PENDING_REVIEW;
                reason = "Repository is in REVIEW mode. Sent to Task Review Center for approval.";
            }
            else if (confidence < minThreshold) {
                status = client_1.SuggestionStatus.PENDING_REVIEW;
                reason = "Confidence score (".concat(confidence.toFixed(2), ") is below auto-approval threshold (").concat(minThreshold.toFixed(2), "). Sent to Review Center.");
            }
            else {
                // Auto-approved! Ready to synchronize with ClickUp
                status = client_1.SuggestionStatus.APPROVED;
                reason = "Auto-approved in AUTOMATIC mode with high confidence (".concat(confidence.toFixed(2), " >= ").concat(minThreshold.toFixed(2), ").");
            }
            this.logger.log("Decision made: Action=".concat(action, ", Status=").concat(status, ", Reason=").concat(reason));
            return {
                action: action,
                status: status,
                decisionReason: reason,
                proposedTitle: aiOutput.taskTitle,
                proposedDescription: this.formatTaskDescription(aiOutput),
                targetClickUpTaskId: aiOutput.targetExistingTaskId,
                confidenceScore: confidence,
            };
        };
        DecisionEngineService_1.prototype.formatTaskDescription = function (ai) {
            return "## \uD83C\uDFAF Development Objective\n".concat(ai.developmentObjective, "\n\n## \uD83D\uDCDD Implementation Summary\n").concat(ai.implementationSummary, "\n\n## \uD83D\uDD2C Technical Details\n").concat(ai.technicalDetails, "\n\n## \uD83D\uDCE6 Affected Modules\n").concat(ai.affectedModules.map(function (m) { return "- `".concat(m, "`"); }).join('\n') || '- Global', "\n\n---\n*Generated automatically by **Git-ClickUp Bridge** (Confidence: ").concat((ai.confidenceScore * 100).toFixed(0), "%, Category: **").concat(ai.category, "**)*");
        };
        return DecisionEngineService_1;
    }());
    __setFunctionName(_classThis, "DecisionEngineService");
    (function () {
        var _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        DecisionEngineService = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return DecisionEngineService = _classThis;
}();
exports.DecisionEngineService = DecisionEngineService;
