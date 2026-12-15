import { PrismaService } from '../../database/prisma.service';
export declare class RepositoriesController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    findAll(): Promise<({
        config: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            repositoryId: string;
            operatingMode: import(".prisma/client").$Enums.OperatingMode;
            targetWorkspaceId: string | null;
            targetSpaceId: string | null;
            targetFolderId: string | null;
            targetListId: string | null;
            branchFilters: string[];
            autoApproveMinScore: number;
            enableDiffAnalysis: boolean;
            customInstructions: string | null;
        };
        _count: {
            commits: number;
            taskSuggestions: number;
            clickupTasks: number;
        };
    } & {
        id: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        githubRepoId: string | null;
        fullName: string;
        owner: string;
        webhookSecret: string | null;
    })[]>;
    findOne(id: string): Promise<{
        config: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            repositoryId: string;
            operatingMode: import(".prisma/client").$Enums.OperatingMode;
            targetWorkspaceId: string | null;
            targetSpaceId: string | null;
            targetFolderId: string | null;
            targetListId: string | null;
            branchFilters: string[];
            autoApproveMinScore: number;
            enableDiffAnalysis: boolean;
            customInstructions: string | null;
        };
        commits: {
            id: string;
            createdAt: Date;
            url: string | null;
            repositoryId: string;
            sha: string;
            message: string;
            authorName: string | null;
            authorEmail: string | null;
            branch: string;
            changedFiles: string[];
            additions: number;
            deletions: number;
            rawDiff: string | null;
        }[];
        taskSuggestions: {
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
        }[];
        clickupTasks: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            title: string;
            status: string | null;
            url: string;
            repositoryId: string;
            clickUpId: string;
            description: string | null;
            listId: string;
            linkedCommitShas: string[];
            lastSyncedAt: Date;
        }[];
        syncLogs: {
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
        }[];
    } & {
        id: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        githubRepoId: string | null;
        fullName: string;
        owner: string;
        webhookSecret: string | null;
    }>;
    create(body: {
        fullName: string;
        webhookSecret?: string;
        targetListId?: string;
    }): Promise<{
        config: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            repositoryId: string;
            operatingMode: import(".prisma/client").$Enums.OperatingMode;
            targetWorkspaceId: string | null;
            targetSpaceId: string | null;
            targetFolderId: string | null;
            targetListId: string | null;
            branchFilters: string[];
            autoApproveMinScore: number;
            enableDiffAnalysis: boolean;
            customInstructions: string | null;
        };
    } & {
        id: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        githubRepoId: string | null;
        fullName: string;
        owner: string;
        webhookSecret: string | null;
    }>;
    updateConfig(id: string, body: {
        operatingMode?: 'AUTOMATIC' | 'REVIEW';
        targetWorkspaceId?: string;
        targetSpaceId?: string;
        targetFolderId?: string;
        targetListId?: string;
        branchFilters?: string[];
        autoApproveMinScore?: number;
        customInstructions?: string;
    }): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        repositoryId: string;
        operatingMode: import(".prisma/client").$Enums.OperatingMode;
        targetWorkspaceId: string | null;
        targetSpaceId: string | null;
        targetFolderId: string | null;
        targetListId: string | null;
        branchFilters: string[];
        autoApproveMinScore: number;
        enableDiffAnalysis: boolean;
        customInstructions: string | null;
    }>;
    toggleActive(id: string): Promise<{
        id: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        githubRepoId: string | null;
        fullName: string;
        owner: string;
        webhookSecret: string | null;
    }>;
    remove(id: string): Promise<{
        id: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        githubRepoId: string | null;
        fullName: string;
        owner: string;
        webhookSecret: string | null;
    }>;
}
