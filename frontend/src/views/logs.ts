import { loadSyncLogs, loadWebhookLogs, state } from '../state';
import { escapeHtml, exactTime, relativeTime } from '../ui/format';
import { icons } from '../ui/icons';
import { renderSkeleton } from '../ui/shell';
import type { ViewContext } from './dashboard';

export function renderLogsView(host: HTMLElement, ctx: ViewContext) {
  const isSync = state.logsTab === 'sync';
  if ((isSync && !state.syncLogs) || (!isSync && !state.webhookLogs)) {
    if (state.loadingTabs.has('logs')) {
      host.innerHTML = renderSkeleton(2);
      return;
    }
  }

  const syncLogs = state.syncLogs || [];
  const filteredSync =
    state.logsFilter === 'ALL' ? syncLogs : syncLogs.filter((l) => l.status === state.logsFilter);
  const webhookLogs = state.webhookLogs || [];

  host.innerHTML = `
    <div class="stack">
      <div class="row-between">
        <div class="row">
          <div class="segmented" role="tablist">
            <button type="button" data-logs-tab="sync" class="${isSync ? 'active' : ''}">Sync Logs</button>
            <button type="button" data-logs-tab="webhooks" class="${!isSync ? 'active' : ''}">Webhook Events</button>
          </div>

          ${
            isSync
              ? `
            <div class="segmented" role="group" aria-label="Status filter">
              <button type="button" data-logs-filter="ALL" class="${state.logsFilter === 'ALL' ? 'active' : ''}">All</button>
              <button type="button" data-logs-filter="SUCCESS" class="${state.logsFilter === 'SUCCESS' ? 'active' : ''}">Success</button>
              <button type="button" data-logs-filter="FAILED" class="${state.logsFilter === 'FAILED' ? 'active' : ''}">Failed</button>
            </div>
          `
              : ''
          }
        </div>

        <button type="button" id="btn-refresh-logs" class="btn btn-secondary btn-sm">
          ${icons.refresh} Refresh
        </button>
      </div>

      ${
        isSync
          ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Repository</th>
                <th>Action</th>
                <th>Status</th>
                <th>ClickUp Task</th>
                <th>Duration</th>
              </tr>
            </thead>
            <tbody>
              ${
                filteredSync.length > 0
                  ? filteredSync
                      .map(
                        (l) => `
                    <tr>
                      <td class="mono item-meta" title="${escapeHtml(exactTime(l.createdAt))}">${relativeTime(l.createdAt)}</td>
                      <td style="font-weight:600">${escapeHtml(l.repository?.fullName || '—')}</td>
                      <td class="mono tone-brand">${escapeHtml(l.action || '—')}</td>
                      <td>
                        <span class="badge ${l.status === 'SUCCESS' ? 'badge-success' : 'badge-danger'}" title="${escapeHtml(l.errorMessage || '')}">
                          ${escapeHtml(l.status || '—')}
                        </span>
                      </td>
                      <td class="mono">${escapeHtml(l.clickUpTaskId || '—')}</td>
                      <td class="mono item-meta">${Number(l.durationMs) || 0}ms</td>
                    </tr>
                  `,
                      )
                      .join('')
                  : `
                  <tr>
                    <td colspan="6" style="text-align:center;padding:32px;color:var(--text-muted)">
                      No synchronization logs found.
                    </td>
                  </tr>
                `
              }
            </tbody>
          </table>
        </div>
      `
          : `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Repository</th>
                <th>Event</th>
                <th>Status</th>
                <th>Delivery ID</th>
              </tr>
            </thead>
            <tbody>
              ${
                webhookLogs.length > 0
                  ? webhookLogs
                      .map(
                        (w) => `
                    <tr>
                      <td class="mono item-meta" title="${escapeHtml(exactTime(w.createdAt))}">${relativeTime(w.createdAt)}</td>
                      <td style="font-weight:600">${escapeHtml(w.repository?.fullName || '—')}</td>
                      <td class="mono">${escapeHtml(w.eventType || '—')}</td>
                      <td>
                        <span class="badge ${w.status === 'FAILED' ? 'badge-danger' : 'badge-success'}" title="${escapeHtml(w.errorMessage || '')}">
                          ${escapeHtml(w.status || 'RECEIVED')}
                        </span>
                      </td>
                      <td class="mono item-meta">${escapeHtml((w.deliveryId || '—').slice(0, 14))}</td>
                    </tr>
                  `,
                      )
                      .join('')
                  : `
                  <tr>
                    <td colspan="5" style="text-align:center;padding:32px;color:var(--text-muted)">
                      No webhook deliveries recorded yet.
                    </td>
                  </tr>
                `
              }
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  `;

  host.querySelectorAll<HTMLElement>('[data-logs-tab]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.logsTab = btn.dataset.logsTab === 'webhooks' ? 'webhooks' : 'sync';
      if (state.logsTab === 'sync' && !state.syncLogs) await loadSyncLogs();
      if (state.logsTab === 'webhooks' && !state.webhookLogs) await loadWebhookLogs();
      ctx.rerender();
    });
  });

  host.querySelectorAll<HTMLElement>('[data-logs-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.dataset.logsFilter;
      state.logsFilter = f === 'SUCCESS' || f === 'FAILED' ? f : 'ALL';
      ctx.rerender();
    });
  });

  host.querySelector('#btn-refresh-logs')?.addEventListener('click', async () => {
    if (state.logsTab === 'sync') await loadSyncLogs();
    else await loadWebhookLogs();
    ctx.rerender();
  });
}
