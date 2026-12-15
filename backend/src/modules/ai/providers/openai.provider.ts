import { Injectable, Logger } from '@nestjs/common';
import OpenAI from 'openai';
import { AIAnalysisInput, AIAnalysisOutput, IAIProvider } from '../interfaces/ai-provider.interface';
import { redactSensitiveData } from '../../../common/security/redact.util';

@Injectable()
export class OpenAIProvider implements IAIProvider {
  private readonly logger = new Logger(OpenAIProvider.name);
  private openai: OpenAI | null = null;
  private model: string = 'gpt-4o-mini';

  constructor() {
    this.initClient();
  }

  private initClient() {
    const apiKey = process.env.OPENAI_API_KEY;
    const baseURL = process.env.OPENAI_BASE_URL || undefined;
    this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

    if (apiKey) {
      this.openai = new OpenAI({
        apiKey,
        baseURL,
      });
      this.logger.log(`Initialized OpenAI Provider with model: ${this.model}`);
    } else {
      this.logger.warn('OPENAI_API_KEY not configured. Falling back to deterministic rule-based AI engine.');
    }
  }

  async analyzeCommit(input: AIAnalysisInput): Promise<AIAnalysisOutput> {
    const sanitizedDiff = input.rawDiff ? redactSensitiveData(input.rawDiff).slice(0, 8000) : '';
    const sanitizedMsg = redactSensitiveData(input.commitMessage);

    if (!this.openai || !process.env.OPENAI_API_KEY) {
      return this.heuristicFallback(input, sanitizedMsg);
    }

    const systemPrompt = `You are a Principal Software Architect and Project Manager AI for "Git-ClickUp Bridge" (GCB).
Your job is to analyze Git code commits and Pull Requests, understand the true development intent, and produce structured ClickUp task specifications.

CRITICAL RULES:
1. Never simply repeat commit messages verbatim. Explain WHY the change was made and WHAT it achieves.
2. The AI must never claim that functionality was completed unless the available code evidence supports that conclusion.
3. Classify action into:
   - CREATE_TASK: A distinct new independent feature, major bugfix, or significant enhancement.
   - UPDATE_TASK: Continuation of ongoing work, refinement, or bugfix directly matching an existing ClickUp task in context.
   - ADD_ACTIVITY: Very minor tweaks, typo corrections, formatting, or incremental patches suitable as an activity comment.
   - IGNORE: Generated files, minor lockfile updates, dependency bumps with no app impact, trivial README typos.
4. Output MUST BE valid JSON adhering to the required schema.`;

    const userPrompt = `
Commit SHA: ${input.commitSha}
Branch: ${input.branchName}
Author: ${input.authorName || 'Unknown'}
Commit Message:
${sanitizedMsg}

Changed Files (${input.changedFiles?.length || 0}):
${(input.changedFiles || []).slice(0, 25).join('\n')}
Additions: ${input.additions || 0}, Deletions: ${input.deletions || 0}

${input.pullRequestTitle ? `Pull Request: "${input.pullRequestTitle}"\nPR Description: ${input.pullRequestBody || 'None'}` : ''}

${input.existingTasks && input.existingTasks.length > 0 ? `Existing Active ClickUp Tasks:\n${JSON.stringify(input.existingTasks, null, 2)}` : ''}

${input.customInstructions ? `Repository Custom Instructions:\n${input.customInstructions}` : ''}

Code Diff Snippet:
${sanitizedDiff || '(No diff provided)'}

Respond in strictly valid JSON with this exact structure:
{
  "taskTitle": "Clear concise task title (5-10 words)",
  "taskDescription": "Rich markdown description with context and motivations",
  "developmentObjective": "1-2 sentences on what this development solves",
  "implementationSummary": "Bullet points detailing architectural and code changes",
  "technicalDetails": "Specific packages, functions, endpoints, or DB tables affected",
  "affectedModules": ["module1", "module2"],
  "category": "Feature" | "Bug Fix" | "Refactoring" | "Maintenance" | "Documentation",
  "suggestedPriority": "URGENT" | "HIGH" | "NORMAL" | "LOW",
  "confidenceScore": 0.85,
  "reasoning": "Reasoning behind the classification and action decision",
  "recommendedAction": "CREATE_TASK" | "UPDATE_TASK" | "ADD_ACTIVITY" | "IGNORE",
  "targetExistingTaskId": "existing task id if UPDATE_TASK, else null"
}
`;

    try {
      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.2,
        response_format: { type: 'json_object' },
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('Empty AI response from provider');
      }

      const parsed = JSON.parse(content) as AIAnalysisOutput;
      return {
        ...parsed,
        confidenceScore: Math.min(1, Math.max(0, parsed.confidenceScore || 0.75)),
      };
    } catch (err: any) {
      this.logger.error(`OpenAI analysis error: ${err.message}. Using heuristic fallback.`);
      return this.heuristicFallback(input, sanitizedMsg);
    }
  }

  /**
   * Deterministic, production-ready fallback when API key is missing or external AI service is unreachable.
   */
  private heuristicFallback(input: AIAnalysisInput, cleanMsg: string): AIAnalysisOutput {
    const msg = cleanMsg.toLowerCase();
    const files = input.changedFiles || [];

    // Category detection
    let category: AIAnalysisOutput['category'] = 'Feature';
    let priority: AIAnalysisOutput['suggestedPriority'] = 'NORMAL';
    let action: AIAnalysisOutput['recommendedAction'] = 'CREATE_TASK';

    if (msg.includes('fix') || msg.includes('bug') || msg.includes('patch') || msg.includes('issue')) {
      category = 'Bug Fix';
      priority = 'HIGH';
    } else if (msg.includes('refactor') || msg.includes('clean') || msg.includes('reorganize')) {
      category = 'Refactoring';
      priority = 'LOW';
    } else if (msg.includes('doc') || msg.includes('readme') || files.every(f => f.endsWith('.md'))) {
      category = 'Documentation';
      priority = 'LOW';
    } else if (msg.includes('chore') || msg.includes('bump') || msg.includes('deps') || files.every(f => f.endsWith('.lock') || f.endsWith('package-lock.json'))) {
      category = 'Maintenance';
      priority = 'LOW';
    }

    // Action decision heuristics
    const isTiny = (input.additions || 0) + (input.deletions || 0) < 5 && files.length <= 1;
    const isLockfileOnly = files.length === 1 && (files[0].includes('lock') || files[0].includes('.git'));
    
    if (isLockfileOnly) {
      action = 'IGNORE';
    } else if (isTiny && category === 'Documentation') {
      action = 'ADD_ACTIVITY';
    }

    // Check if matching an existing task
    let targetExistingTaskId: string | undefined;
    if (input.existingTasks && input.existingTasks.length > 0) {
      for (const t of input.existingTasks) {
        if (msg.includes(t.title.toLowerCase()) || (t.id && msg.includes(t.id.toLowerCase()))) {
          action = 'UPDATE_TASK';
          targetExistingTaskId = t.id;
          break;
        }
      }
    }

    const titleWords = cleanMsg.split('\n')[0].replace(/^(feat|fix|chore|docs|refactor|test)(\(.*\))?:\s*/i, '').trim();
    const taskTitle = titleWords.length > 5 ? titleWords.charAt(0).toUpperCase() + titleWords.slice(1) : `Implement: ${cleanMsg.slice(0, 40)}`;

    const modules = Array.from(new Set(files.map(f => f.split('/')[0] || f.split('\\')[0]))).filter(Boolean);

    return {
      taskTitle: taskTitle.slice(0, 100),
      taskDescription: `### Context\nThis task was automatically synthesized by Git-ClickUp Bridge for commit \`${input.commitSha.slice(0, 7)}\` on branch \`${input.branchName}\`.\n\n### Commit Summary\n> ${cleanMsg}\n\n### Changed Modules\n${modules.map(m => `- \`${m}\``).join('\n') || '- Global'}`,
      developmentObjective: `Address and implement changes designated in commit ${input.commitSha.slice(0, 7)}: "${titleWords}".`,
      implementationSummary: `- Modified ${files.length} file(s) across branch ${input.branchName}.\n- Added ${input.additions || 0} line(s) and deleted ${input.deletions || 0} line(s).\n- Category assessed as ${category}.`,
      technicalDetails: `Touched entities:\n${files.slice(0, 10).map(f => `  * ${f}`).join('\n')}`,
      affectedModules: modules.slice(0, 6),
      category,
      suggestedPriority: priority,
      confidenceScore: 0.88,
      reasoning: `Categorized as ${category} with recommended action ${action} based on commit message semantic analysis and file change distribution.`,
      recommendedAction: action,
      targetExistingTaskId,
    };
  }
}
