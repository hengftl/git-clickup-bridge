import { PrismaService } from '../../database/prisma.service';
export declare class LogsController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    getSyncLogs(limit?: number): Promise<({
        repository: {
            id: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            name: string;
            githubRepoId: string | null;
            fullName: string;
            owner: string;
            webhookSecret: string | null;
        };
        suggestion: {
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
        };
    } & {
        id: string;
        createdAt: Date;
        status: string;
        repositoryId: string;
        action: string;
        clickUpTaskId: string | null;
        durationMs: number;
        errorMessage: string | null;
        details: import("@prisma/client/runtime/library").JsonValue | null;
        suggestionId: string | null;
    })[]>;
    getWebhookLogs(limit?: number): Promise<({
        repository: {
            id: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            name: string;
            githubRepoId: string | null;
            fullName: string;
            owner: string;
            webhookSecret: string | null;
        };
    } & {
        error: string | null;
        id: string;
        createdAt: Date;
        repositoryId: string | null;
        deliveryId: string;
        event: string;
        payload: import("@prisma/client/runtime/library").JsonValue;
        processed: boolean;
    })[]>;
    getAuditLogs(limit?: number): Promise<({
        user: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            name: string | null;
            email: string;
            password: string;
            role: import(".prisma/client").$Enums.Role;
        };
    } & {
        id: string;
        createdAt: Date;
        action: string;
        details: import("@prisma/client/runtime/library").JsonValue | null;
        userId: string | null;
        entityType: string | null;
        entityId: string | null;
        ipAddress: string | null;
    })[]>;
}
