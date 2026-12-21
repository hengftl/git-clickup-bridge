// API Base URL
const API_BASE = '/api';

interface DashboardStats {
  overview: {
    totalRepositories: number;
    totalCommits: number;
    totalTasksCreated: number;
    totalTasksUpdated: number;
    pendingReview: number;
    failedSyncs: number;
  };
  recentActivities: any[];
  recentTasks: any[];
}

interface Repository {
  id: string;
  fullName: string;
  isActive: boolean;
  createdAt: string;
  addedById?: string | null;
  addedBy?: { id: string; githubLogin: string | null; name: string | null; avatarUrl: string | null } | null;
  githubAccount?: { login: string } | null;
  config?: {
    operatingMode: string;
    targetListId?: string;
    autoApproveMinScore: number;
    branchFilters: string[];
  };
  _count?: {
    commits: number;
    taskSuggestions: number;
    clickupTasks: number;
  };
}

interface Suggestion {
  id: string;
  proposedTitle: string;
  proposedDescription: string;
  action: string;
  status: string;
  confidenceScore: number;
  decisionReason: string;
  clickupTaskId?: string;
  clickupTaskUrl?: string;
  repository?: { fullName: string };
  commit?: { sha: string; message: string; branch: string; authorName: string };
  analysis?: {
    category: string;
    suggestedPriority: string;
    affectedModules: string[];
  };
}

// State
let currentTab = 'dashboard';
let stats: DashboardStats | null = null;
let repositories: Repository[] = [];
let suggestions: Suggestion[] = [];
let syncLogs: any[] = [];
let settings: any = null;
let clickUpWorkspaces: any[] = [];
let clickUpLists: any[] = [];
let selectedWorkspaceId = '';
let selectedListId = '';
let authRequired = false;

interface AuthUser {
  kind: 'user' | 'api-token' | 'anonymous';
  role: 'ADMIN' | 'DEVELOPER' | 'VIEWER';
  userId?: string;
  githubLogin?: string;
  name?: string | null;
  avatarUrl?: string | null;
}

interface TeamUser {
  id: string;
  githubLogin: string | null;
  name: string | null;
  avatarUrl: string | null;
  role: AuthUser['role'];
  lastLoginAt: string | null;
}

let me: AuthUser | null = null;
let authConfig: { authRequired: boolean; githubLoginEnabled: boolean } | null = null;
let teamUsers: TeamUser[] = [];

const ROLE_RANK: Record<AuthUser['role'], number> = { VIEWER: 1, DEVELOPER: 2, ADMIN: 3 };
function hasRole(required: AuthUser['role']): boolean {
  return !!me && ROLE_RANK[me.role] >= ROLE_RANK[required];
}
const isAdmin = () => hasRole('ADMIN');
const canReview = () => hasRole('DEVELOPER');
/** Admins manage every repository; developers manage the ones they added. */
const canManage = (r: Repository) => isAdmin() || (!!me?.userId && r.addedById === me.userId);
const isSignedInUser = () => me?.kind === 'user';

interface LinkedAccount {
  id: string;
  login: string;
  name: string | null;
  avatarUrl: string | null;
  isPrimary: boolean;
  hasRepoAccess: boolean;
  repositoryCount: number;
}

interface GitHubRepo {
  githubRepoId: string;
  fullName: string;
  private: boolean;
  description: string | null;
  htmlUrl: string;
  pushedAt: string | null;
  canConnect: boolean;
  registeredRepositoryId: string | null;
}

let linkedAccounts: LinkedAccount[] = [];
let showImport = false;
let importAccountId = '';
let importRepos: GitHubRepo[] | null = null;
let importLoading = false;
let importError = '';
let repoScope: 'all' | 'mine' = 'all';
let reviewScope: 'all' | 'mine' = 'all';

/** "Link another account" / "Grant repo access" go through the browser, not fetch. */
function linkAccountUrl(login?: string): string {
  return `${API_BASE}/auth/github?intent=link${login ? `&login=${encodeURIComponent(login)}` : ''}`;
}
/** Tailwind class that hides a control the signed-in user isn't allowed to use. */
const adminOnly = () => (isAdmin() ? '' : 'hidden ');

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  github_not_configured: "GitHub sign-in isn't configured on the server yet.",
  access_denied: 'GitHub sign-in was cancelled.',
  invalid_state: 'The sign-in link expired or was opened in another browser. Please try again.',
  login_failed: 'GitHub sign-in failed. Please try again.',
  account_in_use: 'That GitHub account is already linked to another GCB user. Ask them (or an admin) to unlink it first.',
  link_failed: "Couldn't link the GitHub account. Please try again.",
  sign_in_first: 'Sign in first, then link another GitHub account from Settings.',
  github_error: 'GitHub reported an error during sign-in. Please try again.',
};

/** Reads ?auth_error=… left by a failed sign-in, and removes it from the address bar. */
function takeAuthErrorFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('auth_error');
  if (!code) return '';
  params.delete('auth_error');
  const query = params.toString();
  window.history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash);
  return AUTH_ERROR_MESSAGES[code] || 'Sign-in failed. Please try again.';
}

let authErrorMessage = takeAuthErrorFromUrl();

/** Reads ?linked=<login> left by a successful link, and removes it from the address bar. */
function takeLinkedFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const login = params.get('linked');
  if (!login) return '';
  params.delete('linked');
  const query = params.toString();
  window.history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash);
  return login;
}

let noticeMessage = '';

/** Reads ?registered=1 left by a first sign-in, and removes it from the address bar. */
function takeRegisteredFromUrl(): boolean {
  const params = new URLSearchParams(window.location.search);
  if (!params.has('registered')) return false;
  params.delete('registered');
  const query = params.toString();
  window.history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash);
  return true;
}

if (takeRegisteredFromUrl()) {
  noticeMessage =
    'Welcome to GCB! Your account is created. You can review task suggestions now. Work with more than one GitHub account? Link them in Settings → My GitHub Accounts.';
}
const justLinked = takeLinkedFromUrl();
if (justLinked) {
  noticeMessage = `GitHub account @${justLinked} is linked with repository access. Add its repositories from the Repositories tab.`;
  currentTab = 'settings';
}
if (authErrorMessage && ['account_in_use', 'link_failed'].some(code => authErrorMessage === AUTH_ERROR_MESSAGES[code])) {
  currentTab = 'settings';
}

const API_TOKEN_STORAGE_KEY = 'gcb_api_token';

function getStoredApiToken(): string {
  try {
    return localStorage.getItem(API_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function setStoredApiToken(token: string) {
  try {
    if (token) {
      localStorage.setItem(API_TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(API_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getStoredApiToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    authRequired = true;
    me = null;
    throw new Error('Please sign in again.');
  }

  if (!res.ok) {
    const err = await res.text();
    let message = err;
    try {
      const parsed = JSON.parse(err);
      const detail = Array.isArray(parsed?.message) ? parsed.message.join(', ') : parsed?.message;
      if (detail) message = `${detail} (HTTP ${res.status})`;
    } catch {
      // Not JSON: keep the raw text
    }
    throw new Error(message || `Request failed (HTTP ${res.status})`);
  }
  authRequired = false;
  return res.json();
}

// Button handlers are async; without this, a failed request made the button look dead
window.addEventListener('unhandledrejection', (event) => {
  const reason: any = event.reason;
  const message = reason?.message || String(reason || 'Unknown error');
  console.error('Request failed:', reason);
  alert(`Something went wrong: ${message}`);
});

// Initial Data Load
async function init() {
  try {
    authConfig = await fetchJson('/auth/config');
  } catch {
    authConfig = null;
  }
  try {
    me = await fetchJson<AuthUser>('/auth/me');
    authRequired = false;
  } catch {
    me = null;
    authRequired = true;
  }

  render();
  if (!me) return;

  try {
    await Promise.all([
      loadDashboard(),
      loadRepositories(),
      loadSuggestions(),
      loadSettings(),
      isAdmin() ? loadUsers() : Promise.resolve(),
      loadLinkedAccounts(),
    ]);
  } catch (e: any) {
    console.error('Data load error:', e);
  }
  render();
}

async function loadUsers() {
  teamUsers = await fetchJson<TeamUser[]>('/users');
}

async function loadDashboard() {
  stats = await fetchJson<DashboardStats>('/dashboard/stats');
}

async function loadRepositories() {
  repositories = await fetchJson<Repository[]>(`/repositories${repoScope === 'mine' ? '?mine=true' : ''}`);
}

async function loadLinkedAccounts() {
  linkedAccounts = isSignedInUser() ? await fetchJson<LinkedAccount[]>('/github/accounts') : [];
}

async function loadImportRepos() {
  if (!importAccountId) return;
  importLoading = true;
  importError = '';
  importRepos = null;
  render();
  try {
    importRepos = await fetchJson<GitHubRepo[]>(`/github/accounts/${importAccountId}/repos`);
  } catch (err: any) {
    importError = err.message;
  } finally {
    importLoading = false;
    render();
  }
}

async function loadSuggestions() {
  suggestions = await fetchJson<Suggestion[]>(`/review/suggestions${reviewScope === 'mine' ? '?mine=true' : ''}`);
}

async function loadSettings() {
  settings = await fetchJson<any>('/settings');
}

async function loadLogs() {
  syncLogs = await fetchJson<any[]>('/logs/sync');
}

async function loadClickUpWorkspaces() {
  try {
    clickUpWorkspaces = await fetchJson<any[]>('/clickup/workspaces');
    if (clickUpWorkspaces.length > 0 && !selectedWorkspaceId) {
      selectedWorkspaceId = clickUpWorkspaces[0].id;
    }
  } catch (err) {
    console.warn('Clickup workspaces load error:', err);
  }
}

// Render Shell
function render() {
  const app = document.getElementById('app');
  if (!app) return;

  if (!me && authRequired) {
    app.innerHTML = renderSignIn();
    setupEvents();
    return;
  }

  app.innerHTML = `
    <!-- Top Navigation Bar -->
    <header class="bg-slate-950/80 backdrop-blur border-b border-slate-800 sticky top-0 z-50">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div class="flex items-center space-x-3">
          <img src="/logo-transparent.png" alt="Git-ClickUp Bridge Logo" class="h-10 w-10 object-contain rounded-xl drop-shadow-[0_4px_12px_rgba(123,104,238,0.35)]" />
          <div>
            <div class="flex items-center space-x-2">
              <span class="text-base font-bold tracking-tight text-white">Git-ClickUp Bridge</span>
              <span class="px-2 py-0.5 text-[10px] font-semibold bg-brand-500/20 text-brand-400 rounded-full border border-brand-500/30">v1.0</span>
            </div>
            <p class="text-[11px] text-slate-400 leading-none">Code more. Manage less.</p>
          </div>
        </div>

        <nav class="flex items-center space-x-1 sm:space-x-2">
          ${navButton('dashboard', '📊 Dashboard')}
          ${navButton('repositories', '📦 Repositories')}
          ${navButton('review', `⚖️ Task Review ${suggestions.filter(s => s.status === 'PENDING_REVIEW').length > 0 ? `<span class="ml-1 px-1.5 py-0.2 bg-amber-500 text-slate-950 font-bold rounded-full text-[10px]">${suggestions.filter(s => s.status === 'PENDING_REVIEW').length}</span>` : ''}`)}
          ${navButton('clickup', '🎯 ClickUp Setup')}
          ${navButton('logs', '📜 Logs')}
          ${navButton('settings', '⚙️ Settings')}
        </nav>

        <div class="flex items-center space-x-3">
          <div class="flex items-center space-x-1.5 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-full text-xs">
            <span class="h-2 w-2 rounded-full ${settings?.clickup?.isConfigured ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}"></span>
            <span class="text-slate-300 font-medium">${settings?.clickup?.isConfigured ? 'ClickUp Online' : 'ClickUp Disconnected'}</span>
          </div>
          ${renderUserChip()}
        </div>
      </div>
    </header>

    <!-- Main Content Area -->
    <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
      ${renderNotices()}
      ${renderContent()}
    </main>

    <!-- Footer -->
    <footer class="bg-slate-950 border-t border-slate-900 py-6 text-center text-xs text-slate-500">
      <p>Git-ClickUp Bridge &copy; 2026. Empowering developers to build without friction.</p>
    </footer>
  `;

  // Attach event handlers
  setupEvents();
}

function navButton(tab: string, label: string): string {
  const active = currentTab === tab;
  return `
    <button 
      data-tab="${tab}" 
      class="tab-btn px-3.5 py-2 text-xs font-semibold rounded-lg transition-all duration-150 flex items-center ${
        active 
          ? 'bg-brand-600 text-white shadow-md shadow-brand-600/30' 
          : 'text-slate-400 hover:text-white hover:bg-slate-800'
      }">
      ${label}
    </button>
  `;
}

function renderContent(): string {
  switch (currentTab) {
    case 'dashboard':
      return renderDashboard();
    case 'repositories':
      return renderRepositories();
    case 'review':
      return renderReview();
    case 'clickup':
      return renderClickUp();
    case 'logs':
      return renderLogs();
    case 'settings':
      return renderSettings();
    default:
      return renderDashboard();
  }
}

// 1. DASHBOARD VIEW
function renderDashboard(): string {
  const o = stats?.overview || {
    totalRepositories: 0,
    totalCommits: 0,
    totalTasksCreated: 0,
    totalTasksUpdated: 0,
    pendingReview: 0,
    failedSyncs: 0,
  };

  return `
    <div class="space-y-8">
      <!-- Metric Cards Grid -->
      <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        ${statCard('Connected Repos', o.totalRepositories, '📦', 'text-indigo-400', 'bg-indigo-950/40 border-indigo-900/50')}
        ${statCard('Commits Analyzed', o.totalCommits, '🔍', 'text-cyan-400', 'bg-cyan-950/40 border-cyan-900/50')}
        ${statCard('Tasks Created', o.totalTasksCreated, '✨', 'text-emerald-400', 'bg-emerald-950/40 border-emerald-900/50')}
        ${statCard('Tasks Updated', o.totalTasksUpdated, '🔄', 'text-blue-400', 'bg-blue-950/40 border-blue-900/50')}
        ${statCard('Pending Review', o.pendingReview, '⏳', 'text-amber-400', 'bg-amber-950/40 border-amber-900/50')}
        ${statCard('Failed Syncs', o.failedSyncs, '⚠️', 'text-rose-400', 'bg-rose-950/40 border-rose-900/50')}
      </div>

      <!-- Quick Action / Webhook Banner -->
      <div class="bg-gradient-to-r from-brand-900/40 via-indigo-950/30 to-slate-900 border border-brand-500/30 rounded-2xl p-6 relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <span class="text-xs font-bold text-brand-400 uppercase tracking-wider">Automated Webhook Endpoint</span>
          <h2 class="text-xl font-bold text-white mt-1">Ready to receive GitHub webhook triggers</h2>
          <p class="text-sm text-slate-300 mt-1 max-w-xl">
            Configure your GitHub repo to dispatch events to: <code class="px-2 py-0.5 bg-slate-950 rounded text-brand-300 border border-brand-500/30">POST /api/webhooks/github</code> with signature verification.
          </p>
        </div>
        <div class="flex gap-2">
          <button id="btn-quick-test" class="${adminOnly()}px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-brand-600/30 transition">
            🚀 Trigger Test Webhook
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Recent Activities -->
        <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span>💻</span> Recent Development Activities
            </h3>
            <span class="text-xs text-slate-500">${stats?.recentActivities?.length || 0} recent commits</span>
          </div>
          
          <div class="space-y-3">
            ${(stats?.recentActivities && stats.recentActivities.length > 0) ? stats.recentActivities.map(c => `
              <div class="p-3.5 bg-slate-900/70 border border-slate-800/80 rounded-xl hover:border-slate-700 transition">
                <div class="flex items-start justify-between">
                  <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 bg-slate-800 text-slate-300 rounded font-mono text-[11px]">${escapeHtml((c.sha || '').slice(0, 7))}</span>
                    <span class="text-xs text-indigo-400 font-semibold">${escapeHtml(c.repository?.fullName || 'Repo')}</span>
                    <span class="text-xs text-slate-500">• branch: ${escapeHtml(c.branch || 'unknown')}</span>
                  </div>
                  <span class="text-[11px] text-slate-500">${new Date(c.createdAt).toLocaleTimeString()}</span>
                </div>
                <p class="text-sm text-slate-200 mt-2 font-medium">${escapeHtml((c.message || '').split('\n')[0])}</p>
                <div class="mt-2 flex items-center justify-between text-xs text-slate-400">
                  <span>Author: ${escapeHtml(c.authorName || 'Dev')}</span>
                  <span class="text-[11px] text-slate-500">${c.changedFiles?.length || 0} files</span>
                </div>
              </div>
            `).join('') : `
              <div class="text-center py-10 text-slate-500 text-xs">
                No development activities recorded yet. Push a commit or trigger a test webhook!
              </div>
            `}
          </div>
        </div>

        <!-- Recent ClickUp Tasks Generated -->
        <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span>🎯</span> Recent ClickUp Tasks Generated
            </h3>
            <span class="text-xs text-slate-500">${stats?.recentTasks?.length || 0} synchronized</span>
          </div>

          <div class="space-y-3">
            ${(stats?.recentTasks && stats.recentTasks.length > 0) ? stats.recentTasks.map(t => `
              <div class="p-3.5 bg-slate-900/70 border border-slate-800/80 rounded-xl hover:border-slate-700 transition flex items-start justify-between">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 bg-emerald-950 text-emerald-400 border border-emerald-800/50 rounded font-mono text-[11px]">#${escapeHtml(t.clickUpId || '')}</span>
                    <span class="text-xs text-slate-400">${escapeHtml(t.repository?.fullName || 'Repo')}</span>
                  </div>
                  <h4 class="text-sm font-semibold text-white mt-1.5">${escapeHtml(t.title)}</h4>
                </div>
                <a href="${sanitizeExternalUrl(t.url)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1 bg-slate-800 hover:bg-brand-600 text-slate-300 hover:text-white rounded-lg text-xs font-semibold transition ml-3 whitespace-nowrap">
                  Open ↗
                </a>
              </div>
            `).join('') : `
              <div class="text-center py-10 text-slate-500 text-xs">
                No ClickUp tasks created yet.
              </div>
            `}
          </div>
        </div>
      </div>
    </div>
  `;
}

function statCard(title: string, value: number, icon: string, colorClass: string, bgClass: string): string {
  return `
    <div class="p-4 rounded-xl border ${bgClass} transition">
      <div class="flex items-center justify-between">
        <span class="text-lg">${icon}</span>
        <span class="text-2xl font-black ${colorClass}">${value}</span>
      </div>
      <p class="text-xs font-semibold text-slate-400 mt-2">${title}</p>
    </div>
  `;
}

// 2. REPOSITORY VIEW
function renderRepositories(): string {
  return `
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-xl font-bold text-white">Connected Repositories</h2>
          <p class="text-xs text-slate-400 mt-1">Manage GitHub repositories and configure per-repository ClickUp target lists.</p>
        </div>
        <div class="flex items-center gap-2">
          ${isSignedInUser() ? scopeToggle('repo', repoScope) : ''}
          ${isSignedInUser() && canReview() ? `
            <button id="btn-import-open" class="px-4 py-2 bg-white hover:bg-slate-200 text-slate-900 font-semibold text-xs rounded-xl transition flex items-center gap-1.5">
              ${GITHUB_ICON} Add from GitHub
            </button>` : ''}
          <button id="btn-add-repo" class="${adminOnly()}px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-brand-600/30 transition">
            + Register Manually
          </button>
        </div>
      </div>

      ${showImport ? renderImportPanel() : ''}

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${repositories.map(r => `
          <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition">
            <div class="flex items-start justify-between">
              <div>
                <div class="flex items-center gap-2">
                  <h3 class="text-base font-bold text-white font-mono">${escapeHtml(r.fullName)}</h3>
                  <span class="px-2 py-0.5 rounded text-[10px] font-bold ${r.isActive ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-slate-800 text-slate-400'}">
                    ${r.isActive ? 'ACTIVE' : 'PAUSED'}
                  </span>
                </div>
                ${r.addedBy?.githubLogin || r.githubAccount?.login ? `
                <p class="text-[11px] text-slate-500 mt-1">
                  ${r.addedBy?.githubLogin ? `Managed by <strong class="text-slate-300">@${escapeHtml(r.addedBy.githubLogin)}</strong>${r.addedById === me?.userId ? ' (you)' : ''}` : ''}
                  ${r.githubAccount?.login ? ` · via GitHub account <strong class="text-slate-300">@${escapeHtml(r.githubAccount.login)}</strong>` : ''}
                </p>` : ''}
                <p class="text-xs text-slate-400 mt-1">Mode: <strong class="text-indigo-400">${r.config?.operatingMode || 'AUTOMATIC'}</strong> | Min Confidence: <strong>${((r.config?.autoApproveMinScore || 0.8) * 100).toFixed(0)}%</strong></p>
              </div>
              <button data-toggle-repo="${r.id}" class="${canManage(r) ? '' : 'hidden '}text-xs px-2.5 py-1 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 rounded-lg">
                ${r.isActive ? 'Pause' : 'Activate'}
              </button>
            </div>

            <div class="mt-4 pt-3 border-t border-slate-900 grid grid-cols-3 gap-2 text-center text-xs">
              <div class="p-2 bg-slate-900/50 rounded-lg">
                <span class="text-slate-500 block text-[10px]">Commits</span>
                <span class="font-bold text-white">${r._count?.commits || 0}</span>
              </div>
              <div class="p-2 bg-slate-900/50 rounded-lg">
                <span class="text-slate-500 block text-[10px]">Suggestions</span>
                <span class="font-bold text-white">${r._count?.taskSuggestions || 0}</span>
              </div>
              <div class="p-2 bg-slate-900/50 rounded-lg">
                <span class="text-slate-500 block text-[10px]">ClickUp Tasks</span>
                <span class="font-bold text-emerald-400">${r._count?.clickupTasks || 0}</span>
              </div>
            </div>

            ${!r.config?.targetListId ? `
            <div class="mt-4 px-3 py-2 rounded-lg bg-amber-950/40 border border-amber-800/60 text-amber-300 text-[11px]">
              ⚠️ No ClickUp list set. Suggestions for this repository wait in the Review Center and can't be approved until you set a list ID below.
            </div>` : ''}

            <div class="mt-4 flex items-center justify-between text-xs">
              <span class="text-slate-500 text-[11px]">List ID: <code class="text-slate-300">${escapeHtml(r.config?.targetListId || 'Not configured')}</code></span>
              <div class="flex items-center gap-3 ${canManage(r) ? '' : 'hidden'}">
                <button data-delete-repo="${escapeHtml(r.id)}" data-repo-name="${escapeHtml(r.fullName)}" class="text-xs text-rose-400 hover:text-rose-300 font-semibold">Remove</button>
                <button data-edit-repo="${escapeHtml(r.id)}" class="text-xs text-brand-400 hover:text-brand-300 font-semibold">
                  Configure List & Rules &rarr;
                </button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>

      ${repositories.length === 0 ? `
        <div class="text-center py-16 bg-slate-950/40 border border-dashed border-slate-800 rounded-2xl">
          <p class="text-slate-400 text-sm">${repoScope === 'mine' ? "You haven't added any repositories yet." : 'No repositories connected yet.'}</p>
          <button id="btn-add-repo-empty" class="${adminOnly()}mt-3 px-4 py-2 bg-brand-600 text-white font-semibold text-xs rounded-xl">Register your first repository</button>
        </div>
      ` : ''}
    </div>
  `;
}

// 3. TASK REVIEW CENTER
function renderReview(): string {
  const pending = suggestions.filter(s => s.status === 'PENDING_REVIEW');
  const past = suggestions.filter(s => s.status !== 'PENDING_REVIEW');

  return `
    <div class="space-y-6">
      <div>
        <div class="flex items-center justify-between gap-3">
          <h2 class="text-xl font-bold text-white">Task Review Center</h2>
          ${isSignedInUser() ? scopeToggle('review', reviewScope) : ''}
        </div>
        <p class="text-xs text-slate-400 mt-1">Review AI-synthesized task suggestions, edit proposed descriptions, and approve or reject synchronizations.${reviewScope === 'mine' ? ' Showing commits by any of your linked GitHub accounts, and your repositories.' : ''}</p>
      </div>

      <div class="space-y-4">
        <h3 class="text-sm font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
          <span>⏳</span> Pending Review (${pending.length})
        </h3>

        ${pending.length > 0 ? pending.map(s => `
          <div class="bg-slate-950/80 border border-amber-900/40 rounded-2xl p-6 shadow-xl space-y-4">
            <div class="flex items-start justify-between">
              <div>
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 bg-brand-950 border border-brand-800 text-brand-300 rounded font-bold text-[10px]">${escapeHtml(s.action)}</span>
                  <span class="px-2 py-0.5 bg-indigo-950 text-indigo-300 rounded text-[10px] font-semibold">${escapeHtml(s.analysis?.category || 'Feature')}</span>
                  <span class="px-2 py-0.5 bg-slate-800 text-slate-300 rounded text-[10px] font-mono">Conf: ${(s.confidenceScore * 100).toFixed(0)}%</span>
                  <span class="text-xs text-slate-500 font-medium">${escapeHtml(s.repository?.fullName || 'Repo')}</span>
                </div>
                <h4 class="text-lg font-bold text-white mt-2">${escapeHtml(s.proposedTitle)}</h4>
              </div>

              <div class="flex items-center gap-2">
                <button data-approve="${s.id}" class="${canReview() ? '' : 'hidden '}px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-emerald-600/30 transition">
                  ✓ Approve & Sync
                </button>
                <button data-reject="${s.id}" class="${canReview() ? '' : 'hidden '}px-3 py-2 bg-rose-950/60 border border-rose-800/80 hover:bg-rose-900 text-rose-300 font-semibold text-xs rounded-xl transition">
                  ✕ Reject
                </button>
              </div>
            </div>

            <!-- AI Reasoning -->
            <div class="p-3 bg-slate-900/80 border border-slate-800 rounded-xl text-xs text-slate-300">
              <strong class="text-amber-400">AI Reasoning:</strong> ${escapeHtml(s.decisionReason)}
            </div>

            <!-- Description Preview -->
            <div class="p-4 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-300 whitespace-pre-wrap font-sans max-h-48 overflow-y-auto">
              ${escapeHtml(s.proposedDescription)}
            </div>
          </div>
        `).join('') : `
          <div class="text-center py-12 bg-slate-950/40 border border-slate-800/60 rounded-2xl text-xs text-slate-500">
            🎉 All suggestions have been reviewed! No items pending approval.
          </div>
        `}

        <h3 class="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2 mt-8">
          <span>📜</span> Recent Processed Suggestions (${past.length})
        </h3>
        <div class="space-y-3">
          ${past.slice(0, 10).map(s => `
            <div class="p-4 bg-slate-950/40 border border-slate-900 rounded-xl flex items-center justify-between text-xs">
              <div>
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 rounded text-[10px] font-bold ${
                    s.status === 'SYNCED' ? 'bg-emerald-950 text-emerald-400' : s.status === 'REJECTED' ? 'bg-rose-950 text-rose-400' : 'bg-slate-800 text-slate-400'
                  }">${escapeHtml(s.status)}</span>
                  <span class="font-semibold text-white">${escapeHtml(s.proposedTitle)}</span>
                </div>
                <p class="text-[11px] text-slate-500 mt-1">${escapeHtml(s.repository?.fullName || 'Repo')} • Commit: ${escapeHtml(s.commit?.sha?.slice(0, 7) || 'N/A')}</p>
              </div>

              ${s.clickupTaskUrl ? `
                <a href="${sanitizeExternalUrl(s.clickupTaskUrl)}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 bg-slate-900 text-brand-400 hover:text-white rounded border border-slate-800 font-semibold">
                  View ClickUp Task ↗
                </a>
              ` : s.status === 'FAILED' ? `
                <button data-approve="${escapeHtml(s.id)}" class="${canReview() ? '' : 'hidden '}px-2.5 py-1 bg-slate-900 text-amber-400 hover:text-white rounded border border-slate-800 font-semibold">
                  Retry sync ↻
                </button>
              ` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

// 4. CLICKUP INTEGRATION VIEW
function renderClickUp(): string {
  return `
    <div class="max-w-3xl space-y-6">
      <div>
        <h2 class="text-xl font-bold text-white">ClickUp Integration</h2>
        <p class="text-xs text-slate-400 mt-1">Configure your ClickUp Personal API Token and browse target spaces & lists.</p>
      </div>

      <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h3 class="text-base font-bold text-white">ClickUp Authentication</h3>
        <p class="text-xs text-slate-400">
          Obtain your token in ClickUp via <strong>Settings &rarr; Apps &rarr; API Token</strong> (starts with <code>pk_...</code>).
        </p>

        <div class="space-y-2">
          <label class="text-xs font-semibold text-slate-300">Personal API Token</label>
          <div class="flex gap-2">
            <input 
              id="clickup-token-input" 
              type="password" 
              placeholder="pk_00000000_..." 
              class="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-brand-500"
            />
            <button id="btn-save-token" class="${adminOnly()}px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-brand-600/30 transition">
              Save & Connect
            </button>
          </div>
        </div>

        <div id="clickup-status-msg" class="text-xs"></div>
      </div>

      <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-bold text-white">Browse Workspaces & Lists</h3>
          <button id="btn-load-workspaces" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold rounded-lg">
            Fetch Workspaces
          </button>
        </div>

        <div id="workspaces-container" class="space-y-3 text-xs text-slate-400">
          <p>Click "Fetch Workspaces" to inspect available ClickUp teams and lists.</p>
        </div>
      </div>
    </div>
  `;
}

// 5. LOGS VIEW
function renderLogs(): string {
  return `
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-xl font-bold text-white">Synchronization & Audit Logs</h2>
          <p class="text-xs text-slate-400 mt-1">Full audit trail of webhook payloads, commit AI decisions, and ClickUp API dispatches.</p>
        </div>
        <button id="btn-refresh-logs" class="px-3 py-1.5 bg-slate-800 text-slate-300 hover:text-white rounded-lg text-xs font-semibold">
          Refresh
        </button>
      </div>

      <div class="bg-slate-950/60 border border-slate-800 rounded-2xl overflow-hidden">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-900 border-b border-slate-800 text-slate-400 uppercase text-[10px] tracking-wider">
            <tr>
              <th class="px-4 py-3">Timestamp</th>
              <th class="px-4 py-3">Repository</th>
              <th class="px-4 py-3">Action</th>
              <th class="px-4 py-3">Status</th>
              <th class="px-4 py-3">Task ID</th>
              <th class="px-4 py-3">Duration</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-900">
            ${syncLogs.length > 0 ? syncLogs.map(l => `
              <tr class="hover:bg-slate-900/50">
                <td class="px-4 py-3 text-slate-400 font-mono text-[11px]">${new Date(l.createdAt).toLocaleTimeString()}</td>
                <td class="px-4 py-3 font-semibold text-slate-300">${escapeHtml(l.repository?.fullName || '-')}</td>
                <td class="px-4 py-3 font-mono text-indigo-400">${escapeHtml(l.action || '-')}</td>
                <td class="px-4 py-3">
                  <span class="px-2 py-0.5 rounded text-[10px] font-bold ${l.status === 'SUCCESS' ? 'bg-emerald-950 text-emerald-400' : 'bg-rose-950 text-rose-400'}">
                    ${escapeHtml(l.status || '-')}
                  </span>
                </td>
                <td class="px-4 py-3 font-mono text-slate-300">${escapeHtml(l.clickUpTaskId || '-')}</td>
                <td class="px-4 py-3 text-slate-500">${Number(l.durationMs) || 0}ms</td>
              </tr>
            `).join('') : `
              <tr>
                <td colspan="6" class="px-4 py-8 text-center text-slate-500">No sync logs recorded yet.</td>
              </tr>
            `}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// 6. SETTINGS VIEW
function renderSettings(): string {
  const aiProvider = settings?.ai?.provider || 'heuristic-fallback';
  const providerSubtitle =
    aiProvider === 'google-gemini'
      ? 'Google Gemini API (GEMINI_API_KEY)'
      : aiProvider === 'openai-compatible'
        ? 'OpenAI-compatible interface (OPENAI_API_KEY)'
        : 'Deterministic rule-based fallback (no AI key set)';

  const modelEnvHint =
    aiProvider === 'google-gemini'
      ? 'Configured via GEMINI_MODEL'
      : aiProvider === 'openai-compatible'
        ? 'Configured via OPENAI_MODEL'
        : 'Built-in deterministic engine';

  return `
    <div class="max-w-2xl space-y-6">
      <div>
        <h2 class="text-xl font-bold text-white">System Settings</h2>
        <p class="text-xs text-slate-400 mt-1">Platform parameters, AI provider configuration, and security options.</p>
      </div>

      <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h3 class="text-base font-bold text-white">AI Provider Configuration</h3>
        
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between p-3 bg-slate-900 rounded-xl">
            <div>
              <span class="font-semibold text-white block">Active Provider</span>
              <span class="text-slate-400 text-[11px]">${escapeHtml(providerSubtitle)}</span>
            </div>
            <span class="px-2 py-1 bg-brand-950 text-brand-300 rounded font-mono font-bold">${escapeHtml(aiProvider)}</span>
          </div>

          <div class="flex items-center justify-between p-3 bg-slate-900 rounded-xl">
            <div>
              <span class="font-semibold text-white block">Active Model</span>
              <span class="text-slate-400 text-[11px]">${escapeHtml(modelEnvHint)}</span>
            </div>
            <span class="px-2 py-1 bg-slate-800 text-slate-300 rounded font-mono">${escapeHtml(settings?.ai?.model || 'deterministic-rules-v1')}</span>
          </div>

          <div class="flex items-center justify-between p-3 bg-slate-900 rounded-xl">
            <div>
              <span class="font-semibold text-white block">API Key Status</span>
              <span class="text-slate-400 text-[11px]">Used for semantic reasoning & categorization</span>
            </div>
            <span class="px-2 py-1 rounded font-bold ${settings?.ai?.hasApiKey ? 'bg-emerald-950 text-emerald-400' : 'bg-amber-950 text-amber-400'}">
              ${settings?.ai?.hasApiKey ? 'Configured (Active)' : 'Deterministic Fallback Active'}
            </span>
          </div>

          <div class="flex items-center justify-between p-3 bg-slate-900 rounded-xl">
            <div>
              <span class="font-semibold text-white block">GitHub Diff Analysis</span>
              <span class="text-slate-400 text-[11px]">Optional GITHUB_TOKEN for private repo diffs & higher rate limits</span>
            </div>
            <span class="px-2 py-1 rounded font-bold ${settings?.github?.diffFetchConfigured ? 'bg-emerald-950 text-emerald-400' : 'bg-slate-800 text-slate-300'}">
              ${settings?.github?.diffFetchConfigured ? 'Authenticated' : 'Public Repos Only'}
            </span>
          </div>
        </div>
      </div>

      <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h3 class="text-base font-bold text-white">Admin API Token</h3>
        <p class="text-xs text-slate-400 leading-relaxed">
          Team members sign in with GitHub. The server's <code>API_AUTH_TOKEN</code> is an admin key for scripts and emergencies; store it here only on your own computer.
        </p>
        <div class="flex gap-2">
          <input
            id="settings-api-token"
            type="password"
            value="${escapeHtml(getStoredApiToken())}"
            placeholder="Optional API_AUTH_TOKEN"
            class="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-brand-500"
          />
          <button id="btn-save-api-token" class="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs rounded-xl">
            Save Token
          </button>
        </div>
      </div>

      ${isSignedInUser() ? renderLinkedAccounts() : ''}

      ${isAdmin() ? renderTeam() : ''}

      <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h3 class="text-base font-bold text-white">Security & Redaction</h3>
        <p class="text-xs text-slate-400 leading-relaxed">
          Git-ClickUp Bridge automatically scans all diffs and commit messages for API keys, bearer tokens, AWS credentials, and environment passwords before passing context to AI engines.
        </p>
        <div class="p-3 bg-slate-900 rounded-xl text-xs text-emerald-400 font-semibold flex items-center gap-2">
          <span>🛡️</span> Zero-Leak Pre-Processing Filter Active
        </div>
      </div>
    </div>
  `;
}

const GITHUB_ICON = `<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>`;

// SIGN-IN VIEW
function renderSignIn(): string {
  const githubEnabled = authConfig?.githubLoginEnabled;
  return `
    <div class="min-h-screen flex items-center justify-center px-4">
      <div class="w-full max-w-sm bg-slate-950/80 border border-slate-800 rounded-2xl p-8 space-y-6 text-center shadow-2xl">
        <img src="/logo-transparent.png" alt="Git-ClickUp Bridge Logo" class="h-14 w-14 mx-auto object-contain" />
        <div>
          <h1 class="text-lg font-bold text-white">Git-ClickUp Bridge</h1>
          <p class="text-xs text-slate-400 mt-1">Sign in to see your team's commits, tasks and reviews.</p>
        </div>

        ${authErrorMessage ? `
          <div class="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-xs">${escapeHtml(authErrorMessage)}</div>
        ` : ''}

        ${githubEnabled ? `
          <a href="${API_BASE}/auth/github" class="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-white text-slate-900 font-semibold text-sm rounded-xl hover:bg-slate-200 transition">
            ${GITHUB_ICON} Sign in with GitHub
          </a>

          <div class="flex items-center gap-3 text-[11px] text-slate-600">
            <span class="flex-1 h-px bg-slate-800"></span>New to GCB?<span class="flex-1 h-px bg-slate-800"></span>
          </div>

          <div class="space-y-2">
            <a href="${API_BASE}/auth/github?intent=register" class="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-brand-600 hover:bg-brand-500 text-white font-semibold text-sm rounded-xl transition">
              ${GITHUB_ICON} Create an account with GitHub
            </a>
            <p class="text-[11px] text-slate-500 leading-relaxed">
              Your GCB account is your GitHub account: no new password. GitHub asks which account to use, and you join the team as a <strong class="text-slate-300">Developer</strong>. You can link your other GitHub accounts afterwards.
            </p>
            <p class="text-[11px] text-slate-500">
              No GitHub account yet? <a href="https://github.com/signup" target="_blank" rel="noopener" class="text-brand-400 hover:text-brand-300 underline">Create one on GitHub</a>, then come back here.
            </p>
          </div>
        ` : `
          <p class="p-3 rounded-xl bg-amber-950/50 border border-amber-800/60 text-amber-300 text-xs">GitHub sign-in isn't configured on the server yet. An admin can still use the API token below.</p>
        `}

        <details class="text-left text-xs text-slate-400">
          <summary class="cursor-pointer select-none hover:text-slate-200">Use an admin API token instead</summary>
          <div class="flex gap-2 mt-3">
            <input id="banner-api-token" type="password" placeholder="API_AUTH_TOKEN" class="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-brand-500" />
            <button id="btn-save-banner-token" class="px-3 py-1.5 bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs rounded-lg">Unlock</button>
          </div>
        </details>
      </div>
    </div>
  `;
}

function renderUserChip(): string {
  if (!me) return '';
  const label =
    me.kind === 'user' ? me.githubLogin || me.name || 'Signed in' : me.kind === 'api-token' ? 'API token' : 'Local mode';
  const avatar = me.avatarUrl
    ? `<img src="${sanitizeExternalUrl(me.avatarUrl)}" alt="" class="h-7 w-7 rounded-full border border-slate-700" />`
    : '';
  return `
    <div class="flex items-center gap-2 bg-slate-900 border border-slate-800 pl-1.5 pr-2 py-1 rounded-full">
      ${avatar}
      <div class="leading-tight">
        <span class="text-xs text-white font-semibold block">${escapeHtml(label)}</span>
        <span class="text-[10px] text-slate-400">${escapeHtml(me.role)}</span>
      </div>
      ${me.kind !== 'anonymous' ? `<button id="btn-sign-out" class="ml-1 text-[11px] text-slate-400 hover:text-white">Sign out</button>` : ''}
    </div>
  `;
}

function renderNotices(): string {
  if (!noticeMessage && !authErrorMessage) return '';
  const ok = Boolean(noticeMessage);
  return `
    <div class="mb-6 p-3 rounded-xl text-xs flex items-center justify-between gap-3 ${ok ? 'bg-emerald-950/60 border border-emerald-800 text-emerald-300' : 'bg-rose-950/60 border border-rose-800 text-rose-300'}">
      <span>${escapeHtml(noticeMessage || authErrorMessage)}</span>
      <button id="btn-dismiss-notice" class="text-slate-400 hover:text-white">✕</button>
    </div>
  `;
}

function scopeToggle(kind: 'repo' | 'review', value: 'all' | 'mine'): string {
  const btn = (v: 'all' | 'mine', label: string) => `
    <button data-${kind}-scope="${v}" class="px-3 py-1.5 text-xs font-semibold rounded-lg transition ${value === v ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-white'}">${label}</button>`;
  return `<div class="flex bg-slate-900 border border-slate-800 rounded-xl p-0.5">${btn('all', 'All')}${btn('mine', 'Mine')}</div>`;
}

function renderLinkedAccounts(): string {
  return `
    <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6 space-y-4">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h3 class="text-base font-bold text-white">My GitHub Accounts</h3>
          <p class="text-xs text-slate-400 mt-1">Link every GitHub account you work with (e.g. a work and a personal one). You can sign in with any of them, their commits show up under <strong>Mine</strong>, and you can add their repositories to GCB.</p>
        </div>
        <a href="${linkAccountUrl()}" class="shrink-0 flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-200 text-slate-900 font-semibold text-xs rounded-xl">${GITHUB_ICON} Link another account</a>
      </div>
      <div class="space-y-2">
        ${linkedAccounts.map(a => `
          <div class="flex items-center justify-between p-3 bg-slate-900 rounded-xl text-xs gap-3">
            <div class="flex items-center gap-2 min-w-0">
              ${a.avatarUrl ? `<img src="${sanitizeExternalUrl(a.avatarUrl)}" alt="" class="h-8 w-8 rounded-full" />` : ''}
              <div class="min-w-0">
                <span class="font-semibold text-white block truncate">@${escapeHtml(a.login)}
                  ${a.isPrimary ? '<span class="ml-1 px-1.5 py-0.5 bg-brand-500/20 text-brand-300 rounded text-[10px]">Primary</span>' : ''}
                </span>
                <span class="text-[11px] ${a.hasRepoAccess ? 'text-emerald-400' : 'text-slate-500'}">
                  ${a.hasRepoAccess ? `✓ Repository access${a.repositoryCount ? ` · ${a.repositoryCount} repositor${a.repositoryCount === 1 ? 'y' : 'ies'} in GCB` : ''}` : 'Sign-in only (no repository access)'}
                </span>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${a.hasRepoAccess
                ? `<button data-remove-access="${escapeHtml(a.id)}" data-login="${escapeHtml(a.login)}" class="px-2.5 py-1 text-slate-400 hover:text-white">Remove access</button>`
                : `<a href="${linkAccountUrl(a.login)}" class="px-2.5 py-1 bg-brand-600 hover:bg-brand-500 text-white font-semibold rounded-lg">Grant repo access</a>`}
              ${a.isPrimary ? '' : `<button data-unlink-account="${escapeHtml(a.id)}" data-login="${escapeHtml(a.login)}" class="px-2.5 py-1 text-rose-400 hover:text-rose-300">Unlink</button>`}
            </div>
          </div>
        `).join('')}
      </div>
      <p class="text-[11px] text-slate-500 leading-relaxed">
        Linking opens GitHub's account picker. If your other account isn't listed, add it on github.com first (profile menu &rarr; <em>Add account</em>), then link again.
        Repository access lets GCB list your repositories and create its webhook on the ones you administer. The token is stored encrypted and revoked when you remove it.
      </p>
    </div>
  `;
}

function renderImportPanel(): string {
  const withAccess = linkedAccounts.filter(a => a.hasRepoAccess);
  const header = `
    <div class="flex items-center justify-between">
      <h3 class="text-base font-bold text-white">Add repositories from GitHub</h3>
      <button id="btn-import-close" class="text-slate-400 hover:text-white text-xs">Close ✕</button>
    </div>`;

  if (withAccess.length === 0) {
    return `
      <div class="bg-slate-950/80 border border-slate-700 rounded-2xl p-6 space-y-4">
        ${header}
        <p class="text-xs text-slate-400">None of your GitHub accounts has given GCB repository access yet.</p>
        <div class="flex flex-wrap gap-2">
          ${linkedAccounts.map(a => `<a href="${linkAccountUrl(a.login)}" class="px-3 py-2 bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs rounded-lg">Grant repo access for @${escapeHtml(a.login)}</a>`).join('')}
          <a href="${linkAccountUrl()}" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-lg">Link another account</a>
        </div>
      </div>`;
  }

  const rows = (importRepos || []).map(r => {
    const action = r.registeredRepositoryId
      ? '<span class="text-emerald-400 font-semibold">In GCB ✓</span>'
      : r.canConnect
        ? `<button data-connect-repo="${escapeHtml(r.fullName)}" class="px-3 py-1 bg-brand-600 hover:bg-brand-500 text-white font-semibold rounded-lg">Add</button>`
        : '<span class="text-slate-500" title="Only repository admins can add the webhook">Needs admin</span>';
    return `
      <div data-import-row="${escapeHtml(r.fullName.toLowerCase())}" class="flex items-center justify-between p-3 bg-slate-900 rounded-xl text-xs gap-3">
        <div class="min-w-0">
          <a href="${sanitizeExternalUrl(r.htmlUrl)}" target="_blank" rel="noopener" class="font-mono font-semibold text-white hover:underline">${escapeHtml(r.fullName)}</a>
          ${r.private ? '<span class="ml-1 px-1.5 py-0.5 bg-slate-800 text-slate-400 rounded text-[10px]">private</span>' : ''}
          ${r.description ? `<p class="text-[11px] text-slate-500 truncate">${escapeHtml(r.description)}</p>` : ''}
        </div>
        <div class="shrink-0">${action}</div>
      </div>`;
  }).join('');

  return `
    <div class="bg-slate-950/80 border border-slate-700 rounded-2xl p-6 space-y-4">
      ${header}
      <div class="flex flex-wrap items-center gap-2">
        <select id="import-account" class="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white">
          ${withAccess.map(a => `<option value="${escapeHtml(a.id)}" ${a.id === importAccountId ? 'selected' : ''}>@${escapeHtml(a.login)}</option>`).join('')}
        </select>
        <input id="import-filter" type="search" placeholder="Filter repositories…" class="flex-1 min-w-[10rem] bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-brand-500" />
        <input id="import-list-id" type="text" placeholder="ClickUp list ID (optional)" class="w-48 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-brand-500" />
      </div>
      <p class="text-[11px] text-slate-500">Adding a repository creates GCB's webhook on GitHub (push and pull request events) with a new secret. You'll manage the repositories you add.</p>
      ${importLoading ? '<p class="text-xs text-slate-400">Loading repositories from GitHub…</p>' : ''}
      ${importError ? `<p class="text-xs text-rose-400">${escapeHtml(importError)}</p>` : ''}
      ${importRepos && importRepos.length === 0 ? '<p class="text-xs text-slate-400">No repositories found for this account.</p>' : ''}
      <div class="space-y-2 max-h-[28rem] overflow-y-auto">${rows}</div>
    </div>`;
}

function renderTeam(): string {
  return `
    <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6 space-y-4">
      <div>
        <h3 class="text-base font-bold text-white">Team</h3>
        <p class="text-xs text-slate-400 mt-1">Anyone with a GitHub account can sign in and joins as a <strong>Developer</strong> (view and review). Viewers can only look; admins can change repositories, ClickUp and roles.</p>
      </div>
      <div class="space-y-2">
        ${teamUsers.length === 0 ? '<p class="text-xs text-slate-500">No one has signed in with GitHub yet.</p>' : teamUsers.map(u => `
          <div class="flex items-center justify-between p-3 bg-slate-900 rounded-xl text-xs">
            <div class="flex items-center gap-2">
              ${u.avatarUrl ? `<img src="${sanitizeExternalUrl(u.avatarUrl)}" alt="" class="h-7 w-7 rounded-full" />` : ''}
              <div>
                <span class="font-semibold text-white block">${escapeHtml(u.githubLogin || u.name || 'Unknown')}${u.id === me?.userId ? ' <span class="text-slate-500">(you)</span>' : ''}</span>
                <span class="text-[11px] text-slate-500">${u.lastLoginAt ? 'Last sign-in ' + escapeHtml(new Date(u.lastLoginAt).toLocaleString()) : 'Never signed in'}</span>
              </div>
            </div>
            <select data-user-role="${escapeHtml(u.id)}" ${u.id === me?.userId ? 'disabled title="You can\'t change your own role"' : ''} class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white disabled:opacity-50">
              ${(['VIEWER', 'DEVELOPER', 'ADMIN'] as const).map(r => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${r.charAt(0) + r.slice(1).toLowerCase()}</option>`).join('')}
            </select>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

// Helpers
function escapeHtml(str: string): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeExternalUrl(url?: string): string {
  if (!url) return '#';
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return escapeHtml(parsed.toString());
    }
  } catch {
    // Invalid URL
  }
  return '#';
}

function setupEvents() {
  // Tab switching
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const target = (e.currentTarget as HTMLElement).dataset.tab;
      if (target) {
        currentTab = target;
        if (currentTab === 'logs') await loadLogs();
        if (currentTab === 'review') await loadSuggestions();
        render();
      }
    });
  });

  // Quick test webhook button (uses authenticated /api/webhooks/test endpoint)
  const quickTestBtn = document.getElementById('btn-quick-test');
  if (quickTestBtn) {
    quickTestBtn.addEventListener('click', async () => {
      quickTestBtn.innerText = 'Sending...';
      try {
        await fetchJson('/webhooks/test', {
          method: 'POST',
          body: JSON.stringify({
            repositoryFullName: repositories[0]?.fullName,
          }),
        });

        await Promise.all([loadDashboard(), loadSuggestions()]);
        render();
        alert('Test webhook processed! Check Recent Activities and Task Review Center.');
      } catch (err: any) {
        alert('Webhook trigger error: ' + err.message);
      } finally {
        quickTestBtn.innerText = '🚀 Trigger Test Webhook';
      }
    });
  }

  // Sign out
  const signOutBtn = document.getElementById('btn-sign-out');
  if (signOutBtn) {
    signOutBtn.addEventListener('click', async () => {
      await fetch(`${API_BASE}/auth/logout`, { method: 'POST' }).catch(() => undefined);
      setStoredApiToken('');
      me = null;
      authRequired = true;
      render();
    });
  }

  // Dismiss a notice
  document.getElementById('btn-dismiss-notice')?.addEventListener('click', () => {
    noticeMessage = '';
    authErrorMessage = '';
    render();
  });

  // Mine / All
  document.querySelectorAll<HTMLElement>('[data-repo-scope]').forEach(btn => {
    btn.addEventListener('click', async () => {
      repoScope = btn.dataset.repoScope === 'mine' ? 'mine' : 'all';
      await loadRepositories();
      render();
    });
  });
  document.querySelectorAll<HTMLElement>('[data-review-scope]').forEach(btn => {
    btn.addEventListener('click', async () => {
      reviewScope = btn.dataset.reviewScope === 'mine' ? 'mine' : 'all';
      await loadSuggestions();
      render();
    });
  });

  // Add from GitHub
  document.getElementById('btn-import-open')?.addEventListener('click', async () => {
    showImport = true;
    await loadLinkedAccounts();
    const withAccess = linkedAccounts.filter(a => a.hasRepoAccess);
    if (!withAccess.some(a => a.id === importAccountId)) importAccountId = withAccess[0]?.id || '';
    render();
    if (importAccountId && !importRepos) await loadImportRepos();
  });
  document.getElementById('btn-import-close')?.addEventListener('click', () => {
    showImport = false;
    render();
  });
  document.getElementById('import-account')?.addEventListener('change', async (e) => {
    importAccountId = (e.target as HTMLSelectElement).value;
    await loadImportRepos();
  });
  document.getElementById('import-filter')?.addEventListener('input', (e) => {
    // Filter in place: re-rendering would steal the input's focus
    const q = (e.target as HTMLInputElement).value.trim().toLowerCase();
    document.querySelectorAll<HTMLElement>('[data-import-row]').forEach(row => {
      row.style.display = !q || (row.dataset.importRow || '').includes(q) ? '' : 'none';
    });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-connect-repo]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const fullName = btn.dataset.connectRepo;
      if (!fullName || !importAccountId) return;
      const listId = (document.getElementById('import-list-id') as HTMLInputElement | null)?.value.trim();
      btn.disabled = true;
      btn.innerText = 'Adding…';
      try {
        const created: any = await fetchJson(`/github/accounts/${importAccountId}/repos`, {
          method: 'POST',
          body: JSON.stringify({ fullName, ...(listId ? { targetListId: listId } : {}) }),
        });
        const repo = importRepos?.find(r => r.fullName === fullName);
        if (repo) repo.registeredRepositoryId = created?.id || 'added';
        await Promise.all([loadRepositories(), loadLinkedAccounts()]);
        render();
      } catch (err: any) {
        btn.disabled = false;
        btn.innerText = 'Add';
        alert(`Couldn't add ${fullName}: ${err.message}`);
      }
    });
  });

  // Remove a repository (managers and admins)
  document.querySelectorAll<HTMLElement>('[data-delete-repo]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.deleteRepo;
      const name = btn.dataset.repoName || 'this repository';
      if (!id || !confirm(`Remove ${name} from GCB? Its commits, suggestions and sync history in GCB are deleted, and the webhook GCB created on GitHub is removed. Tasks already in ClickUp stay.`)) return;
      await fetchJson(`/repositories/${id}`, { method: 'DELETE' });
      importRepos = null;
      await Promise.all([loadRepositories(), loadLinkedAccounts()]);
      render();
    });
  });

  // Linked GitHub accounts
  document.querySelectorAll<HTMLElement>('[data-remove-access]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.removeAccess;
      if (!id || !confirm(`Remove GCB's repository access for @${btn.dataset.login}? Repositories added with it keep their webhooks, but GCB can no longer read their diffs with this account.`)) return;
      await fetchJson(`/github/accounts/${id}/token`, { method: 'DELETE' });
      importRepos = null;
      await loadLinkedAccounts();
      render();
    });
  });
  document.querySelectorAll<HTMLElement>('[data-unlink-account]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.unlinkAccount;
      if (!id || !confirm(`Unlink @${btn.dataset.login}? You won't be able to sign in with it, and its commits no longer count as yours.`)) return;
      await fetchJson(`/github/accounts/${id}`, { method: 'DELETE' });
      importRepos = null;
      await loadLinkedAccounts();
      render();
    });
  });

  // Change a team member's role (admin)
  document.querySelectorAll<HTMLSelectElement>('[data-user-role]').forEach(select => {
    select.addEventListener('change', async () => {
      const id = select.dataset.userRole;
      if (!id) return;
      try {
        await fetchJson(`/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role: select.value }) });
      } finally {
        await loadUsers();
        render();
      }
    });
  });

  // Banner API token unlock
  const bannerTokenBtn = document.getElementById('btn-save-banner-token');
  if (bannerTokenBtn) {
    bannerTokenBtn.addEventListener('click', async () => {
      const input = document.getElementById('banner-api-token') as HTMLInputElement;
      setStoredApiToken(input?.value.trim() || '');
      await init();
    });
  }

  // Settings API token save
  const settingsTokenBtn = document.getElementById('btn-save-api-token');
  if (settingsTokenBtn) {
    settingsTokenBtn.addEventListener('click', async () => {
      const input = document.getElementById('settings-api-token') as HTMLInputElement;
      setStoredApiToken(input?.value.trim() || '');
      await init();
      alert('API token updated.');
    });
  }

  // Add Repository button
  const addRepoBtn = document.getElementById('btn-add-repo') || document.getElementById('btn-add-repo-empty');
  if (addRepoBtn) {
    addRepoBtn.addEventListener('click', async () => {
      const fullName = prompt('Enter GitHub repository full name (e.g. acme/payment-service):', 'acme/payment-service');
      if (!fullName) return;

      const targetListId = prompt('Enter target ClickUp List ID (optional):', '');
      try {
        await fetchJson('/repositories', {
          method: 'POST',
          body: JSON.stringify({ fullName, targetListId }),
        });
        await loadRepositories();
        render();
      } catch (err: any) {
        alert('Failed to add repo: ' + err.message);
      }
    });
  }

  // Toggle active repo
  document.querySelectorAll('[data-toggle-repo]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = (e.currentTarget as HTMLElement).dataset.toggleRepo;
      if (id) {
        await fetchJson(`/repositories/${id}/toggle`, { method: 'PATCH' });
        await loadRepositories();
        render();
      }
    });
  });

  // Edit repo config
  document.querySelectorAll('[data-edit-repo]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = (e.currentTarget as HTMLElement).dataset.editRepo;
      if (id) {
        const targetListId = prompt('Enter Target ClickUp List ID for this repository:', '');
        if (targetListId !== null) {
          const mode = confirm('Press OK for AUTOMATIC mode (auto-sync when confident), or CANCEL for REVIEW mode (manual approval required).')
            ? 'AUTOMATIC'
            : 'REVIEW';
          await fetchJson(`/repositories/${id}/config`, {
            method: 'PATCH',
            body: JSON.stringify({ targetListId, operatingMode: mode }),
          });
          await loadRepositories();
          render();
        }
      }
    });
  });

  // Approve suggestion
  document.querySelectorAll('[data-approve]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = (e.currentTarget as HTMLElement).dataset.approve;
      if (id) {
        (e.currentTarget as HTMLButtonElement).innerText = 'Syncing...';
        try {
          await fetchJson(`/review/suggestions/${id}/approve`, { method: 'POST', body: JSON.stringify({}) });
          await loadSuggestions();
          await loadDashboard();
          render();
        } catch (err: any) {
          alert('Sync error: ' + err.message);
          render();
        }
      }
    });
  });

  // Reject suggestion
  document.querySelectorAll('[data-reject]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = (e.currentTarget as HTMLElement).dataset.reject;
      if (id) {
        const reason = prompt('Reason for rejection:', 'Not relevant for ClickUp');
        await fetchJson(`/review/suggestions/${id}/reject`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
        await loadSuggestions();
        render();
      }
    });
  });

  // Save ClickUp token
  const saveTokenBtn = document.getElementById('btn-save-token');
  if (saveTokenBtn) {
    saveTokenBtn.addEventListener('click', async () => {
      const input = document.getElementById('clickup-token-input') as HTMLInputElement;
      const statusMsg = document.getElementById('clickup-status-msg');
      if (!input?.value) return;

      try {
        await fetchJson('/clickup/token', {
          method: 'POST',
          body: JSON.stringify({ token: input.value }),
        });
        const verify = await fetchJson<any>('/clickup/verify');
        if (verify.authenticated) {
          if (statusMsg) statusMsg.innerHTML = `<span class="text-emerald-400">✓ Connected as <strong>${escapeHtml(verify.user?.username || 'User')}</strong> (${escapeHtml(verify.user?.email || '')})</span>`;
          await loadSettings();
        } else {
          if (statusMsg) statusMsg.innerHTML = `<span class="text-rose-400">✕ Token invalid or unauthorized.</span>`;
        }
      } catch (err: any) {
        if (statusMsg) statusMsg.innerHTML = `<span class="text-rose-400">✕ Error: ${escapeHtml(err.message)}</span>`;
      }
    });
  }

  // Load ClickUp workspaces
  const loadWsBtn = document.getElementById('btn-load-workspaces');
  if (loadWsBtn) {
    loadWsBtn.addEventListener('click', async () => {
      const container = document.getElementById('workspaces-container');
      if (container) container.innerHTML = 'Fetching teams...';
      try {
        await loadClickUpWorkspaces();
        if (container) {
          container.innerHTML = clickUpWorkspaces.map(w => `
            <div class="p-3 bg-slate-900 border border-slate-800 rounded-xl">
              <div class="flex items-center justify-between">
                <span class="font-bold text-white">${escapeHtml(w.name)}</span>
                <span class="text-slate-500 font-mono text-[10px]">Team ID: ${escapeHtml(w.id)}</span>
              </div>
            </div>
          `).join('');
        }
      } catch (err: any) {
        if (container) container.innerHTML = `<span class="text-rose-400">Failed: ${escapeHtml(err.message)}</span>`;
      }
    });
  }

  // Refresh logs button
  const refreshLogsBtn = document.getElementById('btn-refresh-logs');
  if (refreshLogsBtn) {
    refreshLogsBtn.addEventListener('click', async () => {
      await loadLogs();
      render();
    });
  }
}

// Start
init();
