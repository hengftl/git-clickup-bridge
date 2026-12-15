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
var AIService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AIService = void 0;
const common_1 = require("@nestjs/common");
const gemini_provider_1 = require("./providers/gemini.provider");
const openai_provider_1 = require("./providers/openai.provider");
let AIService = AIService_1 = class AIService {
    geminiProvider;
    openAIProvider;
    logger = new common_1.Logger(AIService_1.name);
    constructor(geminiProvider, openAIProvider) {
        this.geminiProvider = geminiProvider;
        this.openAIProvider = openAIProvider;
    }
    async analyze(input) {
        this.logger.log(`Starting AI analysis for commit ${input.commitSha.slice(0, 7)} [branch: ${input.branchName}]`);
        if (process.env.GEMINI_API_KEY) {
            try {
                this.logger.log('Routing analysis to Google Gemini API...');
                return await this.geminiProvider.analyzeCommit(input);
            }
            catch (err) {
                this.logger.error(`Gemini analysis failed: ${err.message}. Checking OpenAI or fallback.`);
            }
        }
        if (process.env.OPENAI_API_KEY) {
            try {
                this.logger.log('Routing analysis to OpenAI provider...');
                return await this.openAIProvider.analyzeCommit(input);
            }
            catch (err) {
                this.logger.error(`OpenAI analysis failed: ${err.message}. Falling back.`);
            }
        }
        this.logger.log('Using built-in deterministic heuristic engine.');
        return this.openAIProvider.analyzeCommit(input);
    }
};
exports.AIService = AIService;
exports.AIService = AIService = AIService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [gemini_provider_1.GeminiProvider,
        openai_provider_1.OpenAIProvider])
], AIService);
//# sourceMappingURL=ai.service.js.map