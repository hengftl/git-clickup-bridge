export type TabId = 'dashboard' | 'repositories' | 'review' | 'clickup' | 'logs' | 'settings' | 'donate';

export type UserRole = 'ADMIN' | 'DEVELOPER' | 'VIEWER';

export interface AuthUser {
  kind: 'user' | 'api-token' | 'anonymous';
  role: UserRole;
  userId?: string;
  githubLogin?: string;
  name?: string | null;
  avatarUrl?: string | null;
}

export interface AuthConfig {
  authRequired: boolean;
  githubLoginEnabled: boolean;
}

export interface TeamUser {
  id: string;
  githubLogin: string | null;
  name: string | null;
  avatarUrl: string | null;
  role: UserRole;
  lastLoginAt: string | null;
}

export interface DashboardStats {
  overview: {
    totalRepositories: number;
    totalCommits: number;
    totalTasksCreated: number;
    totalTasksUpdated: number;
    pendingReview: number;
    failedSyncs: number;
  };
  recentActivities: Array<{
    id: string;
    sha: string;
    message: string;
    branch: string;
    authorName: string;
    changedFiles?: unknown[];
    createdAt: string;
    repository?: { fullName: string };
  }>;
  recentTasks: Array<{
    id: string;
    clickUpId: string;
    title: string;
    url: string;
    createdAt: string;
    repository?: { fullName: string };
  }>;
}

export interface RepositoryConfig {
  operatingMode: 'AUTOMATIC' | 'REVIEW' | string;
  targetWorkspaceId?: string | null;
  targetSpaceId?: string | null;
  targetFolderId?: string | null;
  targetListId?: string | null;
  autoApproveMinScore: number;
  branchFilters: string[];
  enableDiffAnalysis?: boolean;
  customInstructions?: string | null;
}

export interface Repository {
  id: string;
  fullName: string;
  isActive: boolean;
  hasWebhookSecret?: boolean;
  lastWebhookAt?: string | null;
  createdAt: string;
  addedById?: string | null;
  addedBy?: { id: string; githubLogin: string | null; name: string | null; avatarUrl: string | null } | null;
  githubAccount?: { login: string } | null;
  config?: RepositoryConfig | null;
  _count?: {
    commits: number;
    taskSuggestions: number;
    clickupTasks: number;
  };
}

export interface Suggestion {
  id: string;
  repositoryId?: string;
  proposedTitle: string;
  proposedDescription: string;
  action: string;
  status: string;
  confidenceScore: number;
  decisionReason: string;
  clickupTaskId?: string;
  clickupTaskUrl?: string;
  reviewNotes?: string | null;
  reviewedBy?: string | null;
  createdAt?: string;
  repository?: {
    id?: string;
    fullName: string;
    addedById?: string | null;
    config?: {
      operatingMode: 'AUTOMATIC' | 'REVIEW' | string;
      targetListId?: string | null;
      autoApproveMinScore?: number;
    } | null;
  };
  commit?: { sha: string; message: string; branch: string; authorName: string };
  analysis?: {
    category: string;
    suggestedPriority: string;
    affectedModules: string[];
  };
}

export interface BulkApproveResult {
  repositoryId: string;
  total: number;
  synced: number;
  failed: number;
  skipped: number;
  errors: Array<{ suggestionId: string; title: string; error: string }>;
}

export interface LinkedAccount {
  id: string;
  login: string;
  name: string | null;
  avatarUrl: string | null;
  isPrimary: boolean;
  hasRepoAccess: boolean;
  repositoryCount: number;
}

export type AIKeyProvider = 'GEMINI' | 'OPENAI' | 'CLAUDE' | 'QWEN';

/** One of my saved AI keys. The key itself is never sent back. */
export interface SavedAIKey {
  provider: AIKeyProvider;
  lastFour: string;
  lastUsedAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  updatedAt: string;
}

export interface GitHubRepo {
  githubRepoId: string;
  fullName: string;
  private: boolean;
  description: string | null;
  htmlUrl: string;
  pushedAt: string | null;
  canConnect: boolean;
  registeredRepositoryId: string | null;
}

export interface SyncLog {
  id: string;
  createdAt: string;
  action: string;
  status: string;
  clickUpTaskId?: string | null;
  durationMs?: number | null;
  errorMessage?: string | null;
  repository?: { fullName: string } | null;
}

export interface WebhookLog {
  id: string;
  createdAt: string;
  eventType?: string;
  deliveryId?: string;
  status?: string;
  errorMessage?: string | null;
  repository?: { fullName: string } | null;
}

export interface SystemSettings {
  ai?: {
    provider: string;
    model: string;
    hasApiKey: boolean;
    /** Whose key analyzes the repositories I add: my own, the server's (trial: for a few commits), or none. */
    keySource?: 'personal' | 'server' | 'trial' | 'none';
    /** Set while I have no key of my own and need one after the trial. */
    trial?: { used: number; limit: number; waitingCommits: number };
  };
  clickup?: {
    isConfigured: boolean;
    source?: string;
  };
  github?: {
    diffFetchConfigured: boolean;
    globalWebhookSecretConfigured?: boolean;
    webhookUrl?: string;
  };
  security?: {
    apiAuthEnabled: boolean;
  };
  system?: {
    appVersion: string;
    environment: string;
  };
}

export interface ClickUpWorkspace {
  id: string;
  name: string;
}

export interface ClickUpSpace {
  id: string;
  name: string;
}

export interface ClickUpFolder {
  id: string;
  name: string;
  lists?: ClickUpList[];
}

export interface ClickUpList {
  id: string;
  name: string;
  task_count?: number;
}
