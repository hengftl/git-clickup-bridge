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
    const branchFilters = config?.branchFilters ?? ['main', 'master', 'develop'];

    // 1. Branch check: if configured branch filters exist, check if current branch is monitored
    const isBranchMonitored = branchFilters.length === 0 || branchFilters.some(b => branchName.includes(b));
    if (!isBranchMonitored) {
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
    let action = ActionDecision[aiOutput.recommendedAction] || ActionDecision.CREATE_TASK;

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
      targetClickUpTaskId: aiOutput.targetExistingTaskId,
      confidenceScore: confidence,
    };
  }

  private formatTaskDescription(ai: AIAnalysisOutput): string {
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
}
