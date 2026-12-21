import { syncThemeColorMeta } from '../seo';
import { getPendingCount, state } from '../state';
import type { TabId } from '../types';
import { escapeHtml, sanitizeExternalUrl } from './format';
import { icons } from './icons';

export interface NavItemDef {
  id: TabId;
  label: string;
  shortLabel: string;
  title: string;
  icon: string;
  group: 'workspace' | 'system' | 'community';
}

export const NAV_ITEMS: NavItemDef[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', title: 'Dashboard', icon: icons.dashboard, group: 'workspace' },
  { id: 'repositories', label: 'Repositories', shortLabel: 'Repos', title: 'Repositories', icon: icons.repo, group: 'workspace' },
  { id: 'review', label: 'Task Review', shortLabel: 'Review', title: 'Task Review Center', icon: icons.review, group: 'workspace' },
  { id: 'clickup', label: 'ClickUp Setup', shortLabel: 'ClickUp', title: 'ClickUp Integration', icon: icons.clickup, group: 'system' },
  { id: 'logs', label: 'Activity Logs', shortLabel: 'Logs', title: 'Activity & Sync Logs', icon: icons.logs, group: 'system' },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', title: 'Settings', icon: icons.settings, group: 'system' },
  { id: 'donate', label: 'Donate', shortLabel: 'Donate', title: 'Support & Donate', icon: icons.heart, group: 'community' },
];

export interface ShellCallbacks {
  onNavigate: (tab: TabId) => void;
  onRefresh: () => void;
  onSignOut: () => void;
  onDismissNotice: () => void;
}

let mounted = false;

export function isShellMounted(): boolean {
  return mounted && Boolean(document.getElementById('view-root'));
}

export function resetShellMount() {
  mounted = false;
}

function currentTheme(): 'dark' | 'light' {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  syncThemeColorMeta(next);
  try {
    localStorage.setItem('gcb_theme', next);
  } catch {
    // Ignore storage errors
  }
  const btn = document.getElementById('btn-theme-toggle');
  if (btn) {
    btn.innerHTML = next === 'dark' ? icons.sun : icons.moon;
    btn.title = next === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  }
}

export function closeDrawer() {
  document.getElementById('app-shell')?.classList.remove('drawer-open');
}

export function mountShell(root: HTMLElement, callbacks: ShellCallbacks) {
  const theme = currentTheme();
  syncThemeColorMeta(theme);
  const workspaceItems = NAV_ITEMS.filter((i) => i.group === 'workspace');
  const systemItems = NAV_ITEMS.filter((i) => i.group === 'system');
  const communityItems = NAV_ITEMS.filter((i) => i.group === 'community');
  const mobileItems = NAV_ITEMS.slice(0, 4);

  root.innerHTML = `
    <div id="app-shell" class="app-shell">
      <div id="sidebar-backdrop" class="sidebar-backdrop"></div>

      <aside class="sidebar" aria-label="Primary navigation">
        <div class="sidebar-brand">
          ${icons.brand}
          <div style="min-width:0">
            <div class="brand-title">Git-ClickUp Bridge</div>
            <div class="brand-sub">Code more. Manage less.</div>
          </div>
          <button id="btn-drawer-close" class="btn btn-ghost btn-icon-sm mobile-menu-btn" style="margin-left:auto" aria-label="Close navigation">
            ${icons.close}
          </button>
        </div>

        <nav class="sidebar-nav">
          <div class="nav-section-label">Workspace</div>
          ${workspaceItems.map(renderNavItem).join('')}
          <div class="nav-section-label">Configuration</div>
          ${systemItems.map(renderNavItem).join('')}
          <div class="nav-section-label">Support</div>
          ${communityItems.map(renderNavItem).join('')}
        </nav>

        <div class="sidebar-footer">
          <button id="btn-clickup-status" class="status-pill-btn" data-nav="clickup" title="Open ClickUp Setup">
            <span id="clickup-dot" class="status-dot offline"></span>
            <span id="clickup-label" style="flex:1;text-align:left">Checking ClickUp…</span>
          </button>
          <div id="sidebar-user"></div>
        </div>
      </aside>

      <div class="main-col">
        <header class="topbar">
          <div class="topbar-left">
            <button id="btn-drawer-open" class="btn btn-secondary btn-icon mobile-menu-btn" aria-label="Open menu">
              ${icons.menu}
            </button>
            <h1 id="topbar-title" class="topbar-title">Dashboard</h1>
          </div>
          <div class="topbar-actions">
            <button id="btn-refresh-view" class="btn btn-secondary btn-icon" title="Refresh current view" aria-label="Refresh">
              ${icons.refresh}
            </button>
            <button id="btn-theme-toggle" class="btn btn-secondary btn-icon" title="${theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}" aria-label="Toggle theme">
              ${theme === 'dark' ? icons.sun : icons.moon}
            </button>
          </div>
        </header>

        <main class="content-wrap">
          <div id="notice-root"></div>
          <div id="view-root"></div>
        </main>
      </div>

      <nav class="bottom-nav" aria-label="Mobile navigation">
        <div class="bottom-nav-grid">
          ${mobileItems
            .map(
              (item) => `
            <button class="bottom-nav-btn" data-nav="${item.id}">
              ${item.icon}
              <span>${item.shortLabel}</span>
              ${item.id === 'review' ? '<span id="mobile-review-badge" class="bottom-nav-dot hidden"></span>' : ''}
            </button>
          `,
            )
            .join('')}
          <button id="btn-mobile-more" class="bottom-nav-btn" aria-label="More navigation">
            ${icons.menu}
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  `;

  // Bind persistent shell events once
  root.querySelectorAll<HTMLElement>('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.nav as TabId;
      closeDrawer();
      callbacks.onNavigate(tab);
    });
  });

  document.getElementById('btn-drawer-open')?.addEventListener('click', () => {
    document.getElementById('app-shell')?.classList.add('drawer-open');
  });
  document.getElementById('btn-mobile-more')?.addEventListener('click', () => {
    document.getElementById('app-shell')?.classList.add('drawer-open');
  });
  document.getElementById('btn-drawer-close')?.addEventListener('click', closeDrawer);
  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeDrawer);

  document.getElementById('btn-theme-toggle')?.addEventListener('click', toggleTheme);
  document.getElementById('btn-refresh-view')?.addEventListener('click', callbacks.onRefresh);

  // Delegate sign-out & notice dismiss
  document.getElementById('sidebar-user')?.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('#btn-sign-out')) {
      callbacks.onSignOut();
    }
  });
  document.getElementById('notice-root')?.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('#btn-dismiss-notice')) {
      callbacks.onDismissNotice();
    }
  });

  mounted = true;
}

function renderNavItem(item: NavItemDef): string {
  return `
    <button class="nav-item${item.id === 'donate' ? ' nav-item-donate' : ''}" data-nav="${item.id}">
      ${item.icon}
      <span>${item.label}</span>
      ${item.id === 'review' ? '<span id="sidebar-review-badge" class="nav-badge hidden"></span>' : ''}
    </button>
  `;
}

export function updateShellChrome() {
  if (!isShellMounted()) return;

  // Active nav states
  const current = NAV_ITEMS.find((i) => i.id === state.currentTab) || NAV_ITEMS[0];
  const titleEl = document.getElementById('topbar-title');
  if (titleEl) titleEl.textContent = current.title;

  document.querySelectorAll<HTMLElement>('[data-nav]').forEach((el) => {
    if (el.id === 'btn-clickup-status') return;
    el.classList.toggle('active', el.dataset.nav === state.currentTab);
  });

  // Pending review badge
  const pending = getPendingCount();
  for (const id of ['sidebar-review-badge', 'mobile-review-badge']) {
    const badge = document.getElementById(id);
    if (!badge) continue;
    if (pending > 0) {
      badge.textContent = pending > 99 ? '99+' : String(pending);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  // ClickUp status pill
  const dot = document.getElementById('clickup-dot');
  const label = document.getElementById('clickup-label');
  if (dot && label && state.settings) {
    const online = Boolean(state.settings.clickup?.isConfigured);
    dot.className = `status-dot ${online ? 'online' : 'offline'}`;
    label.textContent = online ? 'ClickUp Connected' : 'ClickUp Not Set';
  }

  // User card
  const userHost = document.getElementById('sidebar-user');
  if (userHost && state.me) {
    const u = state.me;
    const displayName =
      u.kind === 'user'
        ? u.githubLogin || u.name || 'Signed in'
        : u.kind === 'api-token'
          ? 'Admin API Token'
          : 'Local Mode';
    const initial = displayName.charAt(0).toUpperCase();
    const avatarHtml = u.avatarUrl
      ? `<img src="${sanitizeExternalUrl(u.avatarUrl)}" alt="" class="avatar" loading="lazy" />`
      : `<span class="avatar">${escapeHtml(initial)}</span>`;

    userHost.innerHTML = `
      <div class="user-card">
        ${avatarHtml}
        <div class="user-meta">
          <div class="user-name">${escapeHtml(displayName)}</div>
          <div class="user-role">${escapeHtml(u.role)}</div>
        </div>
        ${
          u.kind !== 'anonymous'
            ? `<button id="btn-sign-out" class="btn btn-ghost btn-icon-sm" title="Sign out" aria-label="Sign out">${icons.logout}</button>`
            : ''
        }
      </div>
    `;
  }

  // Notices
  const noticeHost = document.getElementById('notice-root');
  if (noticeHost) {
    if (state.noticeMessage || state.authErrorMessage) {
      const ok = Boolean(state.noticeMessage);
      noticeHost.innerHTML = `
        <div class="banner ${ok ? 'banner-success' : 'banner-danger'}" style="margin-bottom:18px">
          <span>${escapeHtml(state.noticeMessage || state.authErrorMessage)}</span>
          <button id="btn-dismiss-notice" class="btn btn-ghost btn-icon-sm" aria-label="Dismiss">${icons.close}</button>
        </div>
      `;
    } else {
      noticeHost.innerHTML = '';
    }
  }
}

export function renderSkeleton(cards = 3): string {
  return `
    <div class="stack">
      <div class="kpi-grid">
        ${Array.from({ length: 6 }, () => '<div class="skeleton" style="height:82px"></div>').join('')}
      </div>
      <div class="grid-2">
        ${Array.from({ length: cards }, () => '<div class="skeleton" style="height:180px"></div>').join('')}
      </div>
    </div>
  `;
}
