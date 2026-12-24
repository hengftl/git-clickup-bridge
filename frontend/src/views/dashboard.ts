import { fetchJson } from '../api';
import { canReview, isAdmin, isSignedInUser, loadDashboard, loadSuggestions, state, trialEnded } from '../state';
import type { TabId } from '../types';
import { countCommits, escapeHtml, exactTime, relativeTime, sanitizeExternalUrl } from '../ui/format';
import { icons } from '../ui/icons';
import { renderSkeleton } from '../ui/shell';
import { showToast } from '../ui/toast';
import { openImportPanel } from './repositories';

export interface ViewContext {
  navigate: (tab: TabId) => void;
  rerender: () => void;
  reinit: () => Promise<void>;
}

export function renderDashboardView(host: HTMLElement, ctx: ViewContext) {
  if (!state.stats && state.loadingTabs.has('dashboard')) {
    host.innerHTML = renderSkeleton(2);
    return;
  }

  const o = state.stats?.overview || {
    totalRepositories: 0,
    totalCommits: 0,
    totalTasksCreated: 0,
    totalTasksUpdated: 0,
    pendingReview: 0,
    failedSyncs: 0,
  };

  const clickupReady = Boolean(state.settings?.clickup?.isConfigured);
  const hasRepos = o.totalRepositories > 0;
  const hasActivity = o.totalCommits > 0 || o.totalTasksCreated > 0;
  const showChecklist = !clickupReady || !hasRepos;
  const ended = trialEnded();

  host.innerHTML = `
    <div class="stack">
      ${
        ended
          ? `
        <section class="card banner-brand">
          <div class="row-between">
            <div style="min-width:0;flex:1">
              <h2 class="card-title">${icons.sparkles} Add your AI key to continue</h2>
              <p class="card-sub">You have used your ${countCommits(ended.limit)} on the default AI. ${
                ended.waitingCommits > 0
                  ? `${countCommits(ended.waitingCommits)} waiting will be analyzed once you save a key.`
                  : 'New commits in the repositories you added will wait until you save a key.'
              }</p>
            </div>
            <button type="button" data-go="settings" class="btn btn-primary">Add AI Key</button>
          </div>
        </section>
      `
          : ''
      }
      ${
        showChecklist
          ? `
        <section class="card">
          <div class="card-header" style="margin-bottom:10px">
            <div>
              <h2 class="card-title">${icons.sparkles} Quick Setup</h2>
              <p class="card-sub">Finish these steps to turn GitHub pushes into ClickUp tasks automatically.</p>
            </div>
          </div>
          <div class="checklist">
            <button type="button" class="check-step ${clickupReady ? 'done' : ''}" data-go="clickup">
              <span class="check-icon">${clickupReady ? '✓' : '1'}</span>
              <div>
                <div class="item-title">Connect ClickUp</div>
                <div class="item-meta">${clickupReady ? 'Token verified and active' : 'Add your API token and browse lists'}</div>
              </div>
            </button>
            <button type="button" class="check-step ${hasRepos ? 'done' : ''}" data-go="repositories">
              <span class="check-icon">${hasRepos ? '✓' : '2'}</span>
              <div>
                <div class="item-title">Add a Repository</div>
                <div class="item-meta">${hasRepos ? `${o.totalRepositories} active repo(s)` : 'Import from GitHub or register manually'}</div>
              </div>
            </button>
            <button type="button" class="check-step ${hasActivity ? 'done' : ''}" data-go="review">
              <span class="check-icon">${hasActivity ? '✓' : '3'}</span>
              <div>
                <div class="item-title">Push or Test Webhook</div>
                <div class="item-meta">${hasActivity ? 'Events are flowing cleanly' : 'Send a test event below or push a commit'}</div>
              </div>
            </button>
          </div>
        </section>
      `
          : ''
      }

      <!-- Compact KPI Strip -->
      <section class="kpi-grid" aria-label="Overview metrics">
        ${kpiCard('Connected Repos', o.totalRepositories, icons.repo, 'tone-brand', 'repositories')}
        ${kpiCard('Commits Analyzed', o.totalCommits, icons.commit, 'tone-info', 'logs')}
        ${kpiCard('Tasks Created', o.totalTasksCreated, icons.sparkles, 'tone-success', 'review')}
        ${kpiCard('Tasks Updated', o.totalTasksUpdated, icons.refresh, 'tone-info', 'review')}
        ${kpiCard('Pending Review', o.pendingReview, icons.clock, 'tone-warning', 'review')}
        ${kpiCard('Failed Syncs', o.failedSyncs, icons.alert, 'tone-danger', 'logs')}
      </section>

      <!-- Connect a repository -->
      <section class="card banner-brand">
        <div class="row-between">
          <div style="min-width:0;flex:1">
            <div class="badge badge-brand" style="margin-bottom:6px">${icons.zap} GitHub Webhooks</div>
            <h2 style="margin:0;font-size:15px;font-weight:700">Connect a repository</h2>
            <p class="card-sub" style="margin:6px 0 0">Add from GitHub creates the webhook for you, with the right URL, events and secret.</p>
          </div>
          <div class="row">
            ${
              isSignedInUser() && canReview()
                ? `<button type="button" id="btn-dashboard-import" class="btn btn-github">${icons.github} Add from GitHub</button>`
                : `<button type="button" data-go="repositories" class="btn btn-secondary">${icons.repo} Open Repositories</button>`
            }
            ${
              isAdmin()
                ? `<button type="button" id="btn-quick-test" class="btn btn-secondary" title="Simulates a push inside GCB. It doesn't check the webhook on GitHub, and may create a ClickUp task.">${icons.zap} Send Test Webhook</button>`
                : ''
            }
          </div>
        </div>
      </section>

      <!-- Recent Commits & Tasks -->
      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">${icons.commit} Recent Commits</h2>
            <span class="item-meta">${state.stats?.recentActivities?.length || 0} latest</span>
          </div>
          <div class="stack-sm">
            ${
              state.stats?.recentActivities?.length
                ? state.stats.recentActivities
                    .map(
                      (c) => `
                  <div class="list-item">
                    <div class="row-between" style="gap:8px">
                      <div class="row" style="gap:6px">
                        <code class="mono">${escapeHtml((c.sha || '').slice(0, 7))}</code>
                        <span style="font-size:12px;font-weight:600;color:var(--brand-text)">${escapeHtml(c.repository?.fullName || 'Repo')}</span>
                        <span class="item-meta">${escapeHtml(c.branch || 'unknown')}</span>
                      </div>
                      <span class="item-meta" title="${escapeHtml(exactTime(c.createdAt))}">${relativeTime(c.createdAt)}</span>
                    </div>
                    <p class="item-title" style="margin-top:6px">${escapeHtml((c.message || '').split('\n')[0])}</p>
                    <div class="row-between item-meta" style="margin-top:6px">
                      <span>${escapeHtml(c.authorName || 'Developer')}</span>
                      <span>${c.changedFiles?.length || 0} file(s)</span>
                    </div>
                  </div>
                `,
                    )
                    .join('')
                : `
                <div class="empty-state">
                  ${icons.commit}
                  No commits recorded yet. Push a commit or trigger a test webhook.
                </div>
              `
            }
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">${icons.clickup} Recent ClickUp Tasks</h2>
            <span class="item-meta">${state.stats?.recentTasks?.length || 0} synced</span>
          </div>
          <div class="stack-sm">
            ${
              state.stats?.recentTasks?.length
                ? state.stats.recentTasks
                    .map(
                      (t) => `
                  <div class="list-item">
                    <div class="row-between" style="align-items:flex-start">
                      <div style="min-width:0;flex:1">
                        <div class="row" style="gap:6px">
                          <span class="badge badge-success mono">#${escapeHtml(t.clickUpId || '')}</span>
                          <span class="item-meta">${escapeHtml(t.repository?.fullName || 'Repo')}</span>
                        </div>
                        <p class="item-title" style="margin-top:6px">${escapeHtml(t.title)}</p>
                      </div>
                      <a href="${sanitizeExternalUrl(t.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">
                        Open ${icons.external}
                      </a>
                    </div>
                  </div>
                `,
                    )
                    .join('')
                : `
                <div class="empty-state">
                  ${icons.clickup}
                  No ClickUp tasks synced yet.
                </div>
              `
            }
          </div>
        </section>
      </div>
    </div>
  `;

  host.querySelectorAll<HTMLElement>('[data-go]').forEach((el) => {
    el.addEventListener('click', () => {
      const tab = el.dataset.go as TabId;
      if (tab) ctx.navigate(tab);
    });
  });

  host.querySelector('#btn-dashboard-import')?.addEventListener('click', () => {
    ctx.navigate('repositories');
    void openImportPanel(ctx);
  });

  host.querySelector<HTMLButtonElement>('#btn-quick-test')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    btn.disabled = true;
    btn.textContent = 'Sending…';
    try {
      await fetchJson('/webhooks/test', {
        method: 'POST',
        body: JSON.stringify({
          repositoryFullName: state.repositories?.[0]?.fullName,
        }),
      });
      await Promise.all([loadDashboard(), loadSuggestions()]);
      showToast('Test webhook processed. Check Recent Commits and Task Review.', 'success');
      ctx.rerender();
    } catch (err: any) {
      showToast(`Webhook test failed: ${err.message}`, 'error');
      btn.disabled = false;
      btn.innerHTML = `${icons.zap} Send Test Webhook`;
    }
  });
}

function kpiCard(label: string, value: number, icon: string, tone: string, targetTab: TabId): string {
  return `
    <button type="button" class="kpi-card" data-go="${targetTab}">
      <div class="kpi-top">
        <span class="kpi-label">${label}</span>
        <span class="${tone}">${icon}</span>
      </div>
      <div class="kpi-value ${tone}">${value}</div>
    </button>
  `;
}
