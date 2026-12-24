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
  existingTasks?: Array<{ id: string; title: string; status?: string }>;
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
  confidenceScore: number; // 0.0 to 1.0
  reasoning: string;
  recommendedAction: 'CREATE_TASK' | 'UPDATE_TASK' | 'ADD_ACTIVITY' | 'IGNORE';
  targetExistingTaskId?: string;
}

/** The API key to call a provider with, and what to call it with. */
export interface AIProviderCredential {
  apiKey: string;
  model: string;
  /** OpenAI-compatible endpoint; unset means the provider's official API. */
  baseURL?: string;
}

/** A provider answered with an HTTP error; the status tells a bad key from a used-up quota. */
export class AIProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'AIProviderError';
  }
}

/** The result of checking a user's key before it is saved. */
export interface AIKeyCheck {
  /** The provider definitely refuses the key; false when it couldn't be asked. */
  rejected: boolean;
  /** Where the key works, for a provider whose keys belong to one region. */
  baseURL?: string;
}

export interface IAIProvider {
  analyzeCommit(input: AIAnalysisInput, credential: AIProviderCredential): Promise<AIAnalysisOutput>;
}

/** A provider that is called with an API key. */
export interface IKeyedAIProvider extends IAIProvider {
  checkKey(apiKey: string): Promise<AIKeyCheck>;
}
