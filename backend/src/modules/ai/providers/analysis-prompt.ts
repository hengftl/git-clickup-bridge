import { AIAnalysisInput, AIAnalysisOutput } from '../interfaces/ai-provider.interface';
import { redactSensitiveData } from '../../../common/security/redact.util';

/** The instructions and commit details sent to OpenAI, Claude and Qwen, with secrets removed. */
export function buildAnalysisPrompt(input: AIAnalysisInput): { systemPrompt: string; userPrompt: string } {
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

  return { systemPrompt, userPrompt };
}

/** Reads the model's JSON answer, filling in what it may leave out. */
export function parseAnalysis(content: string): AIAnalysisOutput {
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
