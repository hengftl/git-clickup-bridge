import './styles/app.css';
import { API_BASE, fetchJson, setStoredApiToken, setUnauthorizedHandler } from './api';
import { updateDocumentSeo } from './seo';
import { getPendingCount, loadTabData, state } from './state';
import type { AuthConfig, AuthUser, TabId } from './types';
import { isShellMounted, mountShell, resetShellMount, updateShellChrome } from './ui/shell';
import { showToast } from './ui/toast';
import { renderClickUpView } from './views/clickup';
import { renderDashboardView, type ViewContext } from './views/dashboard';
import { renderDonateView, renderPublicDonatePage } from './views/donate';
import { renderLogsView } from './views/logs';
import { renderRepositoriesView } from './views/repositories';
import { renderReviewView } from './views/review';
import { renderSettingsView } from './views/settings';
import { renderSignIn } from './views/signin';

const VALID_TABS: TabId[] = ['dashboard', 'repositories', 'review', 'clickup', 'logs', 'settings', 'donate'];

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  github_not_configured: "GitHub sign-in isn't configured on the server yet.",
  access_denied: 'GitHub sign-in was cancelled.',
  invalid_state: 'The sign-in link expired or was opened in another browser. Please try again.',
  login_failed: 'GitHub sign-in failed. Please try again.',
  account_in_use:
    'That GitHub account is already linked to another GCB user. Ask them (or an admin) to unlink it first.',
  link_failed: "Couldn't link the GitHub account. Please try again.",
  sign_in_first: 'Sign in first, then link another GitHub account from Settings.',
  github_error: 'GitHub reported an error during sign-in. Please try again.',
};

function consumeUrlParam(key: string): string {
  const params = new URLSearchParams(window.location.search);
  const val = params.get(key);
  if (val === null) return '';
  params.delete(key);
  const query = params.toString();
  window.history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash);
  return val;
}

function readTabFromLocation(): TabId | null {
  const normalizedPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (normalizedPath === '/donate') return 'donate';
  const raw = window.location.hash.replace(/^#\/?/, '') as TabId;
  return VALID_TABS.includes(raw) ? raw : null;
}

function parseInitialParams() {
  const initialTab = readTabFromLocation();
  if (initialTab) state.currentTab = initialTab;

  const errorCode = consumeUrlParam('auth_error');
  if (errorCode) {
    state.authErrorMessage = AUTH_ERROR_MESSAGES[errorCode] || 'Sign-in failed. Please try again.';
    if (errorCode === 'account_in_use' || errorCode === 'link_failed') {
      state.currentTab = 'settings';
    }
  }

  if (consumeUrlParam('registered')) {
    state.noticeMessage =
      'Welcome to GCB! Your account is ready. Link additional GitHub accounts anytime in Settings.';
  }

  const linked = consumeUrlParam('linked');
  if (linked) {
    state.noticeMessage = `GitHub account @${linked} is linked with repository access. Add its repositories from the Repositories tab.`;
    state.currentTab = 'settings';
  }
}

setUnauthorizedHandler(() => {
  state.authRequired = true;
  state.me = null;
});

window.addEventListener('unhandledrejection', (event) => {
  const reason: any = event.reason;
  const message = reason?.message || String(reason || 'Unexpected error');
  console.error('Unhandled request error:', reason);
  showToast(message, 'error');
});

const viewContext: ViewContext = {
  navigate: (tab) => navigateTo(tab),
  rerender: () => renderActiveView(),
  reinit: () => init(),
};

function openPublicDonate() {
  state.currentTab = 'donate';
  if (window.location.pathname.replace(/\/+$/, '').toLowerCase() !== '/donate') {
    window.history.pushState(null, '', '/donate');
  }
  renderActiveView();
}

function closePublicDonate() {
  state.currentTab = 'dashboard';
  if (window.location.pathname !== '/' || window.location.hash) {
    window.history.pushState(null, '', '/');
  }
  renderActiveView();
}

function renderActiveView() {
  const app = document.getElementById('app');
  if (!app) return;

  if (!state.me && state.authRequired) {
    resetShellMount();
    if (state.currentTab === 'donate') {
      updateDocumentSeo('donate');
      renderPublicDonatePage(app, {
        isAuthenticated: false,
        onBack: () => closePublicDonate(),
      });
      return;
    }
    updateDocumentSeo('signin');
    renderSignIn(app, () => init(), () => openPublicDonate());
    return;
  }

  if (!isShellMounted()) {
    mountShell(app, {
      onNavigate: (tab) => navigateTo(tab),
      onRefresh: async () => {
        try {
          await loadTabData(state.currentTab, true);
          renderActiveView();
          showToast('Refreshed.', 'info', 1800);
        } catch (err: any) {
          showToast(err.message, 'error');
        }
      },
      onSignOut: async () => {
        await fetch(`${API_BASE}/auth/logout`, { method: 'POST' }).catch(() => undefined);
        setStoredApiToken('');
        state.me = null;
        state.authRequired = true;
        state.currentTab = 'dashboard';
        if (window.location.pathname !== '/' || window.location.hash) {
          window.history.replaceState(null, '', '/');
        }
        resetShellMount();
        renderActiveView();
      },
      onDismissNotice: () => {
        state.noticeMessage = '';
        state.authErrorMessage = '';
        updateShellChrome();
      },
    });
  }

  updateShellChrome();
  updateDocumentSeo(state.currentTab, getPendingCount());

  const viewRoot = document.getElementById('view-root');
  if (!viewRoot) return;

  switch (state.currentTab) {
    case 'dashboard':
      renderDashboardView(viewRoot, viewContext);
      break;
    case 'repositories':
      renderRepositoriesView(viewRoot, viewContext);
      break;
    case 'review':
      renderReviewView(viewRoot, viewContext);
      break;
    case 'clickup':
      renderClickUpView(viewRoot, viewContext);
      break;
    case 'logs':
      renderLogsView(viewRoot, viewContext);
      break;
    case 'settings':
      renderSettingsView(viewRoot, viewContext);
      break;
    case 'donate':
      renderDonateView(viewRoot);
      break;
  }
}

async function navigateTo(tab: TabId, updateUrl = true) {
  if (!VALID_TABS.includes(tab)) return;
  state.currentTab = tab;
  if (updateUrl) {
    if (tab === 'donate') {
      if (window.location.pathname.replace(/\/+$/, '').toLowerCase() !== '/donate' || window.location.hash) {
        window.history.pushState(null, '', '/donate');
      }
    } else {
      const target = `/#${tab}`;
      if (window.location.pathname !== '/' || window.location.hash !== `#${tab}`) {
        window.history.replaceState(null, '', target);
      }
    }
  }
  renderActiveView();
  try {
    await loadTabData(tab);
  } catch (err: any) {
    showToast(err.message, 'error');
  }
  renderActiveView();
}

function syncFromLocation() {
  const tab = readTabFromLocation();
  if (!state.me && state.authRequired) {
    state.currentTab = tab === 'donate' ? 'donate' : 'dashboard';
    renderActiveView();
    return;
  }
  if (tab && tab !== state.currentTab && state.me) {
    navigateTo(tab, false);
  } else if (!tab && state.me && state.currentTab === 'donate') {
    navigateTo('dashboard', false);
  }
}

window.addEventListener('hashchange', syncFromLocation);
window.addEventListener('popstate', syncFromLocation);

// Quick keyboard shortcuts: 1-6 switch tabs when not typing in an input
window.addEventListener('keydown', (e) => {
  if (!state.me || e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement)?.isContentEditable) {
    return;
  }
  const idx = Number(e.key) - 1;
  if (idx >= 0 && idx < VALID_TABS.length) {
    navigateTo(VALID_TABS[idx]);
  }
});

async function init() {
  try {
    const [cfg, user] = await Promise.all([
      fetchJson<AuthConfig>('/auth/config').catch(() => null),
      fetchJson<AuthUser>('/auth/me').catch(() => null),
    ]);
    state.authConfig = cfg;
    state.me = user;
    state.authRequired = !user;
  } catch {
    state.me = null;
    state.authRequired = true;
  }

  renderActiveView();
  if (!state.me) return;

  // Lazy-load only the current view (plus lightweight settings/status in parallel)
  try {
    await loadTabData(state.currentTab, true);
  } catch (err: any) {
    console.error('Initial data load error:', err);
  }
  renderActiveView();
}

parseInitialParams();
init();
