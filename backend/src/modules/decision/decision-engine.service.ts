import { Injectable, Logger } from '@nestjs/common';
import { ActionDecision, OperatingMode, RepositoryConfig, SuggestionStatus } from '@prisma/client';
import { AIAnalysisOutput } from '../ai/interfaces/ai-provider.interface';

export interface DecisionResult {
  action: ActionDecision;
  status: SuggestionStatus;
  decisionReason: string;
  proposedTitle: string;
  proposedDescription: string;
  targetClickUpTaskId?: string;
  confidenceScore: number;
}

/**
 * Matches a branch name against an exact name or glob pattern (supporting `*` and `**`).
 * Examples:
 *  - "main" matches ONLY "main" (not "fix/maintain-deps")
 *  - "release/*" matches "release/1.2"
 *  - "feat/**" matches "feat/auth/oauth"
 */
export function matchesBranchPattern(branchName: string, pattern: string): boolean {
  const normalizedBranch = branchName.trim();
  const normalizedPattern = pattern.trim();
  if (!normalizedPattern) return false;
  if (normalizedPattern === normalizedBranch) return true;

  if (!normalizedPattern.includes('*')) {
    return false;
  }

  // Escape regex metacharacters except `*`, then translate `**` -> `.*` and `*` -> `[^/]*`
  const escaped = normalizedPattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const regexStr = '^' + escaped.replace(/\*\*/g, '___DOUBLE_STAR___').replace(/\*/g, '[^/]*').replace(/___DOUBLE_STAR___/g, '.*') + '$';
  return new RegExp(regexStr).test(normalizedBranch);
}

export const DEFAULT_BRANCH_FILTERS = ['main', 'master', 'develop'];

/**
 * Whether a branch is monitored by a repository's branch filters.
 * An empty filter list means "monitor every branch".
 */
export function isBranchMonitored(
  config: Pick<RepositoryConfig, 'branchFilters'> | null | undefined,
  branchName: string,
): boolean {
  const branchFilters = config?.branchFilters ?? DEFAULT_BRANCH_FILTERS;
  return (
    branchFilters.length === 0 ||
    branchFilters.some((pattern) => matchesBranchPattern(branchName, pattern))
  );
}

@Injectable()
export class DecisionEngineService {
  private readonly logger = new Logger(DecisionEngineService.name);

  evaluate(
    aiOutput: AIAnalysisOutput,
    config: (RepositoryConfig & { repository?: any }) | null,
    branchName: string,
  ): DecisionResult {
    const confidence = aiOutput.confidenceScore;
    const minThreshold = config?.autoApproveMinScore ?? 0.8;
    const operatingMode = config?.operatingMode ?? OperatingMode.AUTOMATIC;
    const branchFilters = config?.branchFilters ?? DEFAULT_BRANCH_FILTERS;

    // 1. Branch check: exact or glob pattern matching
    if (!isBranchMonitored(config, branchName)) {
      return {
        action: ActionDecision.IGNORE,
        status: SuggestionStatus.REJECTED,
        decisionReason: `Branch '${branchName}' does not match monitored branch filters (${branchFilters.join(', ')}).`,
        proposedTitle: aiOutput.taskTitle,
        proposedDescription: aiOutput.taskDescription,
        confidenceScore: confidence,
      };
    }

    // 2. Action mapping from AI output
    const action = ActionDecision[aiOutput.recommendedAction] || ActionDecision.CREATE_TASK;

    const normalizedTargetId =
      aiOutput.targetExistingTaskId && aiOutput.targetExistingTaskId !== 'null'
        ? aiOutput.targetExistingTaskId
        : undefined;
    const needsTargetTask =
      action === ActionDecision.UPDATE_TASK || action === ActionDecision.ADD_ACTIVITY;

    // 3. Status determination: Review mode vs Automatic mode
    let status: SuggestionStatus = SuggestionStatus.PENDING_REVIEW;
    let reason = aiOutput.reasoning || 'Evaluated by Decision Engine';

    if (action === ActionDecision.IGNORE) {
      status = SuggestionStatus.REJECTED;
      reason = `Ignored: ${reason}`;
    } else if (operatingMode === OperatingMode.REVIEW) {
      status = SuggestionStatus.PENDING_REVIEW;
      reason = `Repository is in REVIEW mode. Sent to Task Review Center for approval.`;
    } else if (confidence < minThreshold) {
      status = SuggestionStatus.PENDING_REVIEW;
      reason = `Confidence score (${confidence.toFixed(2)}) is below auto-approval threshold (${minThreshold.toFixed(2)}). Sent to Review Center.`;
    } else if (!config?.targetListId) {
      // Without a list there is nowhere to sync to; don't leave it silently APPROVED
      status = SuggestionStatus.PENDING_REVIEW;
      reason = `No target ClickUp list is configured for this repository, so it can't be synced automatically. Set a list ID on the repository, then approve it.`;
    } else if (needsTargetTask && !normalizedTargetId) {
      // An update or comment with no known task to attach to: let a person decide
      status = SuggestionStatus.PENDING_REVIEW;
      reason = `Recommended ${action} but no matching existing ClickUp task was found. Sent to Review Center; approving will create a new task.`;
    } else {
      // Auto-approved! Ready to synchronize with ClickUp
      status = SuggestionStatus.APPROVED;
      reason = `Auto-approved in AUTOMATIC mode with high confidence (${confidence.toFixed(2)} >= ${minThreshold.toFixed(2)}).`;
    }

    this.logger.log(`Decision made: Action=${action}, Status=${status}, Reason=${reason}`);

    return {
      action,
      status,
      decisionReason: reason,
      proposedTitle: aiOutput.taskTitle,
      proposedDescription: this.formatTaskDescription(aiOutput),
      targetClickUpTaskId: normalizedTargetId,
      confidenceScore: confidence,
    };
  }

  private formatTaskDescription(ai: AIAnalysisOutput): string {
    const modules = Array.isArray(ai.affectedModules) ? ai.affectedModules : [];
    return `## 🎯 Development Objective
${ai.developmentObjective}

## 📝 Implementation Summary
${ai.implementationSummary}

## 🔬 Technical Details
${ai.technicalDetails}

## 📦 Affected Modules
${modules.map((m) => `- \`${m}\``).join('\n') || '- Global'}

---
*Generated automatically by **Git-ClickUp Bridge** (Confidence: ${(ai.confidenceScore * 100).toFixed(0)}%, Category: **${ai.category}**)*`;
  }
}
