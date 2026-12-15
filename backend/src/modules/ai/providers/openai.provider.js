"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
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
exports.OpenAIProvider = void 0;
var common_1 = require("@nestjs/common");
var openai_1 = require("openai");
var redact_util_1 = require("../../../common/security/redact.util");
var OpenAIProvider = function () {
    var _classDecorators = [(0, common_1.Injectable)()];
    var _classDescriptor;
    var _classExtraInitializers = [];
    var _classThis;
    var OpenAIProvider = _classThis = /** @class */ (function () {
        function OpenAIProvider_1() {
            this.logger = new common_1.Logger(OpenAIProvider.name);
            this.openai = null;
            this.model = 'gpt-4o-mini';
            this.initClient();
        }
        OpenAIProvider_1.prototype.initClient = function () {
            var apiKey = process.env.OPENAI_API_KEY;
            var baseURL = process.env.OPENAI_BASE_URL || undefined;
            this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
            if (apiKey) {
                this.openai = new openai_1.default({
                    apiKey: apiKey,
                    baseURL: baseURL,
                });
                this.logger.log("Initialized OpenAI Provider with model: ".concat(this.model));
            }
            else {
                this.logger.warn('OPENAI_API_KEY not configured. Falling back to deterministic rule-based AI engine.');
            }
        };
        OpenAIProvider_1.prototype.analyzeCommit = function (input) {
            return __awaiter(this, void 0, void 0, function () {
                var sanitizedDiff, sanitizedMsg, systemPrompt, userPrompt, response, content, parsed, err_1;
                var _a, _b, _c;
                return __generator(this, function (_d) {
                    switch (_d.label) {
                        case 0:
                            sanitizedDiff = input.rawDiff ? (0, redact_util_1.redactSensitiveData)(input.rawDiff).slice(0, 8000) : '';
                            sanitizedMsg = (0, redact_util_1.redactSensitiveData)(input.commitMessage);
                            if (!this.openai || !process.env.OPENAI_API_KEY) {
                                return [2 /*return*/, this.heuristicFallback(input, sanitizedMsg)];
                            }
                            systemPrompt = "You are a Principal Software Architect and Project Manager AI for \"Git-ClickUp Bridge\" (GCB).\nYour job is to analyze Git code commits and Pull Requests, understand the true development intent, and produce structured ClickUp task specifications.\n\nCRITICAL RULES:\n1. Never simply repeat commit messages verbatim. Explain WHY the change was made and WHAT it achieves.\n2. The AI must never claim that functionality was completed unless the available code evidence supports that conclusion.\n3. Classify action into:\n   - CREATE_TASK: A distinct new independent feature, major bugfix, or significant enhancement.\n   - UPDATE_TASK: Continuation of ongoing work, refinement, or bugfix directly matching an existing ClickUp task in context.\n   - ADD_ACTIVITY: Very minor tweaks, typo corrections, formatting, or incremental patches suitable as an activity comment.\n   - IGNORE: Generated files, minor lockfile updates, dependency bumps with no app impact, trivial README typos.\n4. Output MUST BE valid JSON adhering to the required schema.";
                            userPrompt = "\nCommit SHA: ".concat(input.commitSha, "\nBranch: ").concat(input.branchName, "\nAuthor: ").concat(input.authorName || 'Unknown', "\nCommit Message:\n").concat(sanitizedMsg, "\n\nChanged Files (").concat(((_a = input.changedFiles) === null || _a === void 0 ? void 0 : _a.length) || 0, "):\n").concat((input.changedFiles || []).slice(0, 25).join('\n'), "\nAdditions: ").concat(input.additions || 0, ", Deletions: ").concat(input.deletions || 0, "\n\n").concat(input.pullRequestTitle ? "Pull Request: \"".concat(input.pullRequestTitle, "\"\nPR Description: ").concat(input.pullRequestBody || 'None') : '', "\n\n").concat(input.existingTasks && input.existingTasks.length > 0 ? "Existing Active ClickUp Tasks:\n".concat(JSON.stringify(input.existingTasks, null, 2)) : '', "\n\n").concat(input.customInstructions ? "Repository Custom Instructions:\n".concat(input.customInstructions) : '', "\n\nCode Diff Snippet:\n").concat(sanitizedDiff || '(No diff provided)', "\n\nRespond in strictly valid JSON with this exact structure:\n{\n  \"taskTitle\": \"Clear concise task title (5-10 words)\",\n  \"taskDescription\": \"Rich markdown description with context and motivations\",\n  \"developmentObjective\": \"1-2 sentences on what this development solves\",\n  \"implementationSummary\": \"Bullet points detailing architectural and code changes\",\n  \"technicalDetails\": \"Specific packages, functions, endpoints, or DB tables affected\",\n  \"affectedModules\": [\"module1\", \"module2\"],\n  \"category\": \"Feature\" | \"Bug Fix\" | \"Refactoring\" | \"Maintenance\" | \"Documentation\",\n  \"suggestedPriority\": \"URGENT\" | \"HIGH\" | \"NORMAL\" | \"LOW\",\n  \"confidenceScore\": 0.85,\n  \"reasoning\": \"Reasoning behind the classification and action decision\",\n  \"recommendedAction\": \"CREATE_TASK\" | \"UPDATE_TASK\" | \"ADD_ACTIVITY\" | \"IGNORE\",\n  \"targetExistingTaskId\": \"existing task id if UPDATE_TASK, else null\"\n}\n");
                            _d.label = 1;
                        case 1:
                            _d.trys.push([1, 3, , 4]);
                            return [4 /*yield*/, this.openai.chat.completions.create({
                                    model: this.model,
                                    messages: [
                                        { role: 'system', content: systemPrompt },
                                        { role: 'user', content: userPrompt },
                                    ],
                                    temperature: 0.2,
                                    response_format: { type: 'json_object' },
                                })];
                        case 2:
                            response = _d.sent();
                            content = (_c = (_b = response.choices[0]) === null || _b === void 0 ? void 0 : _b.message) === null || _c === void 0 ? void 0 : _c.content;
                            if (!content) {
                                throw new Error('Empty AI response from provider');
                            }
                            parsed = JSON.parse(content);
                            return [2 /*return*/, __assign(__assign({}, parsed), { confidenceScore: Math.min(1, Math.max(0, parsed.confidenceScore || 0.75)) })];
                        case 3:
                            err_1 = _d.sent();
                            this.logger.error("OpenAI analysis error: ".concat(err_1.message, ". Using heuristic fallback."));
                            return [2 /*return*/, this.heuristicFallback(input, sanitizedMsg)];
                        case 4: return [2 /*return*/];
                    }
                });
            });
        };
        /**
         * Deterministic, production-ready fallback when API key is missing or external AI service is unreachable.
         */
        OpenAIProvider_1.prototype.heuristicFallback = function (input, cleanMsg) {
            var msg = cleanMsg.toLowerCase();
            var files = input.changedFiles || [];
            // Category detection
            var category = 'Feature';
            var priority = 'NORMAL';
            var action = 'CREATE_TASK';
            if (msg.includes('fix') || msg.includes('bug') || msg.includes('patch') || msg.includes('issue')) {
                category = 'Bug Fix';
                priority = 'HIGH';
            }
            else if (msg.includes('refactor') || msg.includes('clean') || msg.includes('reorganize')) {
                category = 'Refactoring';
                priority = 'LOW';
            }
            else if (msg.includes('doc') || msg.includes('readme') || files.every(function (f) { return f.endsWith('.md'); })) {
                category = 'Documentation';
                priority = 'LOW';
            }
            else if (msg.includes('chore') || msg.includes('bump') || msg.includes('deps') || files.every(function (f) { return f.endsWith('.lock') || f.endsWith('package-lock.json'); })) {
                category = 'Maintenance';
                priority = 'LOW';
            }
            // Action decision heuristics
            var isTiny = (input.additions || 0) + (input.deletions || 0) < 5 && files.length <= 1;
            var isLockfileOnly = files.length === 1 && (files[0].includes('lock') || files[0].includes('.git'));
            if (isLockfileOnly) {
                action = 'IGNORE';
            }
            else if (isTiny && category === 'Documentation') {
                action = 'ADD_ACTIVITY';
            }
            // Check if matching an existing task
            var targetExistingTaskId;
            if (input.existingTasks && input.existingTasks.length > 0) {
                for (var _i = 0, _a = input.existingTasks; _i < _a.length; _i++) {
                    var t = _a[_i];
                    if (msg.includes(t.title.toLowerCase()) || (t.id && msg.includes(t.id.toLowerCase()))) {
                        action = 'UPDATE_TASK';
                        targetExistingTaskId = t.id;
                        break;
                    }
                }
            }
            var titleWords = cleanMsg.split('\n')[0].replace(/^(feat|fix|chore|docs|refactor|test)(\(.*\))?:\s*/i, '').trim();
            var taskTitle = titleWords.length > 5 ? titleWords.charAt(0).toUpperCase() + titleWords.slice(1) : "Implement: ".concat(cleanMsg.slice(0, 40));
            var modules = Array.from(new Set(files.map(function (f) { return f.split('/')[0] || f.split('\\')[0]; }))).filter(Boolean);
            return {
                taskTitle: taskTitle.slice(0, 100),
                taskDescription: "### Context\nThis task was automatically synthesized by Git-ClickUp Bridge for commit `".concat(input.commitSha.slice(0, 7), "` on branch `").concat(input.branchName, "`.\n\n### Commit Summary\n> ").concat(cleanMsg, "\n\n### Changed Modules\n").concat(modules.map(function (m) { return "- `".concat(m, "`"); }).join('\n') || '- Global'),
                developmentObjective: "Address and implement changes designated in commit ".concat(input.commitSha.slice(0, 7), ": \"").concat(titleWords, "\"."),
                implementationSummary: "- Modified ".concat(files.length, " file(s) across branch ").concat(input.branchName, ".\n- Added ").concat(input.additions || 0, " line(s) and deleted ").concat(input.deletions || 0, " line(s).\n- Category assessed as ").concat(category, "."),
                technicalDetails: "Touched entities:\n".concat(files.slice(0, 10).map(function (f) { return "  * ".concat(f); }).join('\n')),
                affectedModules: modules.slice(0, 6),
                category: category,
                suggestedPriority: priority,
                confidenceScore: 0.88,
                reasoning: "Categorized as ".concat(category, " with recommended action ").concat(action, " based on commit message semantic analysis and file change distribution."),
                recommendedAction: action,
                targetExistingTaskId: targetExistingTaskId,
            };
        };
        return OpenAIProvider_1;
    }());
    __setFunctionName(_classThis, "OpenAIProvider");
    (function () {
        var _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        OpenAIProvider = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return OpenAIProvider = _classThis;
}();
exports.OpenAIProvider = OpenAIProvider;
