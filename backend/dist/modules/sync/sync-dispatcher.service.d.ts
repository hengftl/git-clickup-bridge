import { PrismaService } from '../../database/prisma.service';
import { ClickUpService } from '../clickup/clickup.service';
import { AIService } from '../ai/ai.service';
import { DecisionEngineService } from '../decision/decision-engine.service';
export declare class SyncDispatcherService {
    private readonly prisma;
    private readonly clickUpService;
    private readonly aiService;
    private readonly decisionEngine;
    private readonly logger;
    constructor(prisma: PrismaService, clickUpService: ClickUpService, aiService: AIService, decisionEngine: DecisionEngineService);
    processCommit(commitId: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import(".prisma/client").$Enums.SuggestionStatus;
        confidenceScore: number;
        repositoryId: string;
        commitId: string | null;
        action: import(".prisma/client").$Enums.ActionDecision;
        proposedTitle: string;
        proposedDescription: string;
        targetClickUpTaskId: string | null;
        decisionReason: string | null;
        reviewedBy: string | null;
        reviewNotes: string | null;
        clickupTaskId: string | null;
        clickupTaskUrl: string | null;
        analysisId: string | null;
    }>;
    executeClickUpSync(suggestionId: string, listId: string, commitParam?: any, aiOutputParam?: any): Promise<void>;
}
