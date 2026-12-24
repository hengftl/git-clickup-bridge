import { Injectable, Logger } from '@nestjs/common';
import OpenAI from 'openai';
import {
  AIAnalysisInput,
  AIAnalysisOutput,
  AIProviderCredential,
  IAIProvider,
} from '../interfaces/ai-provider.interface';
import { redactSensitiveData } from '../../../common/security/redact.util';

const OFFICIAL_BASE_URL = 'https://api.openai.com/v1';

@Injectable()
export class OpenAIProvider implements IAIProvider {
  private readonly logger = new Logger(OpenAIProvider.name);

  /** Whether OpenAI definitely rejects this key. Listing models is free. */
  async isKeyRejected(apiKey: string): Promise<boolean> {
    try {
      const res = await fetch(`${OFFICIAL_BASE_URL}/models`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(10_000),
      });
      // 403 is a valid key without permission to list models
      return res.status === 401;
    } catch (err: any) {
      this.logger.warn(`Could not check an OpenAI key: ${err.message}`);
      return false;
    }
  }

  async analyzeCommit(
    input: AIAnalysisInput,
    { apiKey, model, baseURL }: AIProviderCredential,
  ): Promise<AIAnalysisOutput> {
    // Always pass the URL: left out, the SDK reads OPENAI_BASE_URL itself, which would send a
    // user's key to the server's endpoint
    const openai = new OpenAI({ apiKey, baseURL: baseURL || OFFICIAL_BASE_URL, timeout: 30_000 });

    const sanitizedDiff = input.rawDiff ? redactSensitiveData(input.rawDiff).slice(0, 8000) : '';
    const sanitizedMsg = redactSensitiveData(input.commitMessage);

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

    const response = await openai.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.2,
      response_format: { type: 'json_object' },
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('Empty AI response from OpenAI provider');
    }

    const parsed = JSON.parse(content) as AIAnalysisOutput;
    return {
      ...parsed,
      affectedModules: Array.isArray(parsed.affectedModules) ? parsed.affectedModules : [],
      targetExistingTaskId:
        parsed.targetExistingTaskId && parsed.targetExistingTaskId !== 'null'
          ? parsed.targetExistingTaskId
          : undefined,
      confidenceScore: Math.min(1, Math.max(0, Number(parsed.confidenceScore) || 0.75)),
    };
  }
}
