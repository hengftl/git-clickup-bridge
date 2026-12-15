export interface AIAnalysisInput {
    commitSha: string;
    commitMessage: string;
    branchName: string;
    authorName?: string;
    changedFiles?: string[];
    additions?: number;
    deletions?: number;
    rawDiff?: string;
    pullRequestTitle?: string;
    pullRequestBody?: string;
    existingTasks?: Array<{
        id: string;
        title: string;
        status?: string;
    }>;
    customInstructions?: string;
}
export interface AIAnalysisOutput {
    taskTitle: string;
    taskDescription: string;
    developmentObjective: string;
    implementationSummary: string;
    technicalDetails: string;
    affectedModules: string[];
    category: 'Feature' | 'Bug Fix' | 'Refactoring' | 'Maintenance' | 'Documentation';
    suggestedPriority: 'URGENT' | 'HIGH' | 'NORMAL' | 'LOW';
    confidenceScore: number;
    reasoning: string;
    recommendedAction: 'CREATE_TASK' | 'UPDATE_TASK' | 'ADD_ACTIVITY' | 'IGNORE';
    targetExistingTaskId?: string;
}
export interface IAIProvider {
    analyzeCommit(input: AIAnalysisInput): Promise<AIAnalysisOutput>;
}
