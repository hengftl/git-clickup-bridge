import { ActionDecision, RepositoryConfig, SuggestionStatus } from '@prisma/client';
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
export declare class DecisionEngineService {
    private readonly logger;
    evaluate(aiOutput: AIAnalysisOutput, config: (RepositoryConfig & {
        repository?: any;
    }) | null, branchName: string): DecisionResult;
    private formatTaskDescription;
}
