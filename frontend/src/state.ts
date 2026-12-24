import { fetchJson } from './api';
import type {
  AuthConfig,
  AuthUser,
  ClickUpFolder,
  ClickUpList,
  ClickUpSpace,
  ClickUpWorkspace,
  DashboardStats,
  GitHubRepo,
  LinkedAccount,
  Repository,
  RepositoryConfig,
  SavedAIKey,
  Suggestion,
  SyncLog,
  SystemSettings,
  TabId,
  TeamUser,
  UserRole,
  WebhookLog,
} from './types';

export const ROLE_RANK: Record<UserRole, number> = {
  VIEWER: 1,
  DEVELOPER: 2,
  ADMIN: 3,
};

export interface AppState {
  currentTab: TabId;
  authRequired: boolean;
  authConfig: AuthConfig | null;
  /** Whether the server has told us who is signed in: still asking, answered, or no answer. */
  authStatus: 'loading' | 'ready' | 'unreachable';
  me: AuthUser | null;
  noticeMessage: string;
  authErrorMessage: string;

  // Cached domain data (lazy loaded per view)
  stats: DashboardStats | null;
  repositories: Repository[] | null;
  reviewRepos: Repository[] | null;
  suggestions: Suggestion[] | null;
  syncLogs: SyncLog[] | null;
  webhookLogs: WebhookLog[] | null;
  settings: SystemSettings | null;
  teamUsers: TeamUser[] | null;
  linkedAccounts: LinkedAccount[];
  /** My saved AI keys; null when they could not be loaded. */
  aiKeys: SavedAIKey[] | null;

  // UI view state
  repoScope: 'all' | 'mine';
  reviewScope: 'all' | 'mine';
  repoSearch: string;
  reviewRepoSearch: string;
  logsTab: 'sync' | 'webhooks';
  logsFilter: 'ALL' | 'SUCCESS' | 'FAILED';

  // GitHub import panel state
  showImport: boolean;
  importAccountId: string;
  importRepos: GitHubRepo[] | null;
  importLoading: boolean;
  importError: string;

  // ClickUp explorer cache
  clickUpWorkspaces: ClickUpWorkspace[] | null;
  clickUpSpaces: Record<string, ClickUpSpace[]>;
  clickUpFolders: Record<string, ClickUpFolder[]>;
  clickUpFolderlessLists: Record<string, ClickUpList[]>;
  expandedWorkspaces: Set<string>;
  expandedSpaces: Set<string>;

  // Loading indicators
  loadingTabs: Set<TabId>;
  editingSuggestionId: string | null;
}

export const state: AppState = {
  currentTab: 'dashboard',
  authRequired: false,
  authConfig: null,
  authStatus: 'loading',
  me: null,
  noticeMessage: '',
  authErrorMessage: '',

  stats: null,
  repositories: null,
  reviewRepos: null,
  suggestions: null,
  syncLogs: null,
  webhookLogs: null,
  settings: null,
  teamUsers: null,
  linkedAccounts: [],
  aiKeys: null,

  repoScope: 'all',
  reviewScope: 'all',
  repoSearch: '',
  reviewRepoSearch: '',
  logsTab: 'sync',
  logsFilter: 'ALL',

  showImport: false,
  importAccountId: '',
  importRepos: null,
  importLoading: false,
  importError: '',

  clickUpWorkspaces: null,
  clickUpSpaces: {},
  clickUpFolders: {},
  clickUpFolderlessLists: {},
  expandedWorkspaces: new Set(),
  expandedSpaces: new Set(),

  loadingTabs: new Set(),
  editingSuggestionId: null,
};

// Permission helpers
export function hasRole(required: UserRole): boolean {
  return !!state.me && ROLE_RANK[state.me.role] >= ROLE_RANK[required];
}
export const isAdmin = () => hasRole('ADMIN');
export const canReview = () => hasRole('DEVELOPER');
export const isSignedInUser = () => state.me?.kind === 'user';
export const canManageRepo = (r: Repository) =>
  isAdmin() || (!!state.me?.userId && r.addedById === state.me.userId);

export function getPendingCount(): number {
  if (state.suggestions) {
    return state.suggestions.filter((s) => s.status === 'PENDING_REVIEW').length;
  }
  return state.stats?.overview?.pendingReview ?? 0;
}

// Data loaders
export async function loadDashboard() {
  state.stats = await fetchJson<DashboardStats>('/dashboard/stats');
}

export async function loadRepositories() {
  state.repositories = await fetchJson<Repository[]>(
    `/repositories${state.repoScope === 'mine' ? '?mine=true' : ''}`,
  );
}

export async function loadReviewRepositories() {
  state.reviewRepos = await fetchJson<Repository[]>(
    `/repositories${state.reviewScope === 'mine' ? '?mine=true' : ''}`,
  );
}

export function syncRepoConfigInState(repoId: string, config: RepositoryConfig) {
  for (const list of [state.repositories, state.reviewRepos]) {
    if (!list) continue;
    const found = list.find((r) => r.id === repoId);
    if (found) found.config = config;
  }
}

export async function loadSuggestions() {
  state.suggestions = await fetchJson<Suggestion[]>(
    `/review/suggestions${state.reviewScope === 'mine' ? '?mine=true' : ''}`,
  );
}

export async function loadSettings() {
  state.settings = await fetchJson<SystemSettings>('/settings');
}

export async function loadUsers() {
  if (!isAdmin()) return;
  state.teamUsers = await fetchJson<TeamUser[]>('/users');
}

export async function loadLinkedAccounts() {
  state.linkedAccounts = isSignedInUser()
    ? await fetchJson<LinkedAccount[]>('/github/accounts')
    : [];
}

/** A failure here must not take the rest of Settings down with it. */
/** Set once my trial of the default AI is used up and new commits wait for a key of my own. */
export function trialEnded() {
  const trial = state.settings?.ai?.trial;
  return trial && trial.used >= trial.limit ? trial : null;
}

export async function loadAIKeys() {
  if (!isSignedInUser()) return;
  state.aiKeys = await fetchJson<SavedAIKey[]>('/settings/ai-keys').catch(() => null);
}

export async function loadSyncLogs() {
  state.syncLogs = await fetchJson<SyncLog[]>('/logs/sync');
}

export async function loadWebhookLogs() {
  state.webhookLogs = await fetchJson<WebhookLog[]>('/logs/webhooks');
}

export async function loadTabData(tab: TabId, force = false): Promise<void> {
  if (!state.me) return;
  state.loadingTabs.add(tab);
  try {
    switch (tab) {
      case 'dashboard':
        if (force || !state.stats) {
          await Promise.all([
            loadDashboard(),
            force || !state.settings ? loadSettings() : Promise.resolve(),
          ]);
        }
        break;
      case 'repositories':
        await Promise.all([
          force || !state.repositories ? loadRepositories() : Promise.resolve(),
          isSignedInUser() && (force || state.linkedAccounts.length === 0)
            ? loadLinkedAccounts()
            : Promise.resolve(),
        ]);
        break;
      case 'review':
        await Promise.all([
          force || !state.suggestions ? loadSuggestions() : Promise.resolve(),
          force || !state.reviewRepos ? loadReviewRepositories() : Promise.resolve(),
        ]);
        break;
      case 'clickup':
        if (force || !state.settings) {
          await loadSettings();
        }
        break;
      case 'logs':
        if (state.logsTab === 'sync') {
          if (force || !state.syncLogs) await loadSyncLogs();
        } else {
          if (force || !state.webhookLogs) await loadWebhookLogs();
        }
        break;
      case 'settings':
        await Promise.all([
          force || !state.settings ? loadSettings() : Promise.resolve(),
          isSignedInUser() ? loadLinkedAccounts() : Promise.resolve(),
          loadAIKeys(),
          isAdmin() && (force || !state.teamUsers) ? loadUsers() : Promise.resolve(),
        ]);
        break;
      case 'donate':
        if (force || !state.settings) {
          await loadSettings().catch(() => undefined);
        }
        break;
    }
  } finally {
    state.loadingTabs.delete(tab);
  }
}
