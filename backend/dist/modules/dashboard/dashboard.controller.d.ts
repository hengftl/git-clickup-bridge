import { PrismaService } from '../../database/prisma.service';
export declare class DashboardController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    getStats(): Promise<{
        overview: {
            totalRepositories: number;
            totalCommits: number;
            totalTasksCreated: number;
            totalTasksUpdated: number;
            pendingReview: number;
            failedSyncs: number;
        };
        recentActivities: ({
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
            suggestions: {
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
        } & {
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
        })[];
        recentTasks: ({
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
        })[];
    }>;
    getCharts(): Promise<{
        date: string;
        commits: number;
        tasks: number;
    }[]>;
}
