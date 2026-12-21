import { fetchJson, getStoredApiToken, linkAccountUrl, setStoredApiToken } from '../api';
import { isAdmin, isSignedInUser, loadLinkedAccounts, loadUsers, state } from '../state';
import { escapeHtml, exactTime, sanitizeExternalUrl } from '../ui/format';
import { icons } from '../ui/icons';
import { confirmDialog } from '../ui/modal';
import { renderSkeleton } from '../ui/shell';
import { showToast } from '../ui/toast';
import type { ViewContext } from './dashboard';

function renderLinkedAccountsSection(): string {
  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">${icons.github} My GitHub Accounts</h2>
          <p class="card-sub">Link work and personal GitHub accounts to import repos and filter commits under <strong>Mine</strong>.</p>
        </div>
        <a href="${linkAccountUrl()}" class="btn btn-github btn-sm">${icons.github} Link Account</a>
      </div>

      <div class="stack-sm">
        ${
          state.linkedAccounts.length > 0
            ? state.linkedAccounts
                .map(
                  (a) => `
              <div class="kv-row">
                <div class="row" style="min-width:0;gap:10px">
                  ${
                    a.avatarUrl
                      ? `<img src="${sanitizeExternalUrl(a.avatarUrl)}" alt="" class="avatar" loading="lazy" />`
                      : `<span class="avatar">${escapeHtml(a.login.charAt(0).toUpperCase())}</span>`
                  }
                  <div style="min-width:0">
                    <div class="row" style="gap:6px">
                      <strong style="font-size:13px">@${escapeHtml(a.login)}</strong>
                      ${a.isPrimary ? '<span class="badge badge-brand">Primary</span>' : ''}
                    </div>
                    <div class="item-meta ${a.hasRepoAccess ? 'tone-success' : ''}">
                      ${
                        a.hasRepoAccess
                          ? `✓ Repository access${a.repositoryCount ? ` · ${a.repositoryCount} repo${a.repositoryCount === 1 ? '' : 's'}` : ''}`
                          : 'Sign-in only (no repository access)'
                      }
                    </div>
                  </div>
                </div>
                <div class="row" style="gap:6px">
                  ${
                    a.hasRepoAccess
                      ? `<button type="button" data-remove-access="${escapeHtml(a.id)}" data-login="${escapeHtml(a.login)}" class="btn btn-secondary btn-sm">Revoke repo access</button>`
                      : `<a href="${linkAccountUrl(a.login)}" class="btn btn-primary btn-sm">Grant repo access</a>`
                  }
                  ${
                    a.isPrimary
                      ? ''
                      : `<button type="button" data-unlink-account="${escapeHtml(a.id)}" data-login="${escapeHtml(a.login)}" class="btn btn-danger-soft btn-sm">Unlink</button>`
                  }
                </div>
              </div>
            `,
                )
                .join('')
            : '<p class="item-meta">No GitHub accounts linked.</p>'
        }
      </div>

      <p class="field-hint" style="margin:12px 0 0;line-height:1.5">
        Tokens are stored encrypted and revoked immediately if you remove access.
      </p>
    </section>
  `;
}

function renderTeamSection(): string {
  const users = state.teamUsers || [];
  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">${icons.shield} Team Members</h2>
          <p class="card-sub">New GitHub sign-ins join as <strong>Developer</strong>. Admins manage repositories, ClickUp, and roles.</p>
        </div>
        <span class="badge">${users.length} user${users.length === 1 ? '' : 's'}</span>
      </div>

      <div class="stack-sm">
        ${
          users.length === 0
            ? '<p class="item-meta">No one has signed in with GitHub yet.</p>'
            : users
                .map(
                  (u) => `
              <div class="kv-row">
                <div class="row" style="gap:10px;min-width:0">
                  ${
                    u.avatarUrl
                      ? `<img src="${sanitizeExternalUrl(u.avatarUrl)}" alt="" class="avatar" loading="lazy" />`
                      : `<span class="avatar">${escapeHtml((u.githubLogin || u.name || '?').charAt(0).toUpperCase())}</span>`
                  }
                  <div style="min-width:0">
                    <div style="font-size:13px;font-weight:600">
                      ${escapeHtml(u.githubLogin || u.name || 'Unknown')}
                      ${u.id === state.me?.userId ? '<span class="item-meta">(you)</span>' : ''}
                    </div>
                    <div class="item-meta">
                      ${u.lastLoginAt ? `Last sign-in ${escapeHtml(exactTime(u.lastLoginAt))}` : 'Never signed in'}
                    </div>
                  </div>
                </div>
                <select
                  data-user-role="${escapeHtml(u.id)}"
                  class="select"
                  style="width:auto;min-width:128px"
                  ${u.id === state.me?.userId ? 'disabled title="You cannot change your own role"' : ''}
                >
                  ${(['VIEWER', 'DEVELOPER', 'ADMIN'] as const)
                    .map(
                      (r) =>
                        `<option value="${r}" ${u.role === r ? 'selected' : ''}>${r.charAt(0) + r.slice(1).toLowerCase()}</option>`,
                    )
                    .join('')}
                </select>
              </div>
            `,
                )
                .join('')
        }
      </div>
    </section>
  `;
}

export function renderSettingsView(host: HTMLElement, ctx: ViewContext) {
  if (!state.settings && state.loadingTabs.has('settings')) {
    host.innerHTML = renderSkeleton(3);
    return;
  }

  const aiProvider = state.settings?.ai?.provider || 'heuristic-fallback';
  const providerHint =
    aiProvider === 'google-gemini'
      ? 'Google Gemini API (GEMINI_API_KEY)'
      : aiProvider === 'openai-compatible'
        ? 'OpenAI-compatible endpoint (OPENAI_API_KEY)'
        : 'Built-in offline heuristic engine (no API key set)';

  host.innerHTML = `
    <div class="stack" style="max-width:780px">
      <!-- AI & Platform Status -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${icons.sparkles} AI & Platform Status</h2>
            <p class="card-sub">Runtime configuration detected from server environment.</p>
          </div>
          ${state.settings?.system?.appVersion ? `<span class="badge mono">v${escapeHtml(state.settings.system.appVersion)}</span>` : ''}
        </div>

        <div class="stack-sm">
          <div class="kv-row">
            <div>
              <div class="item-title">AI Provider</div>
              <div class="item-meta">${escapeHtml(providerHint)}</div>
            </div>
            <span class="badge badge-brand mono">${escapeHtml(aiProvider)}</span>
          </div>

          <div class="kv-row">
            <div>
              <div class="item-title">Active Model</div>
              <div class="item-meta">Used for commit summarization and task classification</div>
            </div>
            <code class="mono">${escapeHtml(state.settings?.ai?.model || 'deterministic-rules-v1')}</code>
          </div>

          <div class="kv-row">
            <div>
              <div class="item-title">AI Key Status</div>
              <div class="item-meta">Semantic reasoning vs. zero-cost heuristic fallback</div>
            </div>
            <span class="badge ${state.settings?.ai?.hasApiKey ? 'badge-success' : 'badge-warning'}">
              ${state.settings?.ai?.hasApiKey ? 'API Active' : 'Offline Heuristic'}
            </span>
          </div>

          <div class="kv-row">
            <div>
              <div class="item-title">GitHub Diff Access</div>
              <div class="item-meta">Optional GITHUB_TOKEN for private repo diffs</div>
            </div>
            <span class="badge ${state.settings?.github?.diffFetchConfigured ? 'badge-success' : ''}">
              ${state.settings?.github?.diffFetchConfigured ? 'Authenticated' : 'Public Only'}
            </span>
          </div>

          <div class="kv-row">
            <div>
              <div class="item-title">Secret Redaction Filter</div>
              <div class="item-meta">Strips API keys, JWTs, AWS secrets, and passwords before AI analysis</div>
            </div>
            <span class="badge badge-success">${icons.shield} Active</span>
          </div>
        </div>
      </section>

      ${isSignedInUser() ? renderLinkedAccountsSection() : ''}
      ${isAdmin() ? renderTeamSection() : ''}

      <!-- Admin API Token -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${icons.sliders} Local Admin API Token</h2>
            <p class="card-sub">Optional browser-stored <code>API_AUTH_TOKEN</code> for scripts or admin recovery.</p>
          </div>
        </div>
        <form id="settings-token-form" class="row" style="flex-wrap:nowrap">
          <input
            id="settings-api-token"
            type="password"
            class="input mono"
            value="${escapeHtml(getStoredApiToken())}"
            placeholder="Optional API_AUTH_TOKEN"
            autocomplete="off"
          />
          <button type="submit" class="btn btn-primary">Save Token</button>
        </form>
      </section>
    </div>
  `;

  // Save local admin token
  host.querySelector<HTMLFormElement>('#settings-token-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = host.querySelector<HTMLInputElement>('#settings-api-token');
    setStoredApiToken(input?.value.trim() || '');
    await ctx.reinit();
    showToast('API token updated.', 'success');
  });

  // Revoke GitHub repo access
  host.querySelectorAll<HTMLElement>('[data-remove-access]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.removeAccess;
      const login = btn.dataset.login || '';
      if (!id) return;
      const ok = await confirmDialog({
        title: `Revoke repository access for @${login}?`,
        message:
          'Existing webhooks remain active, but GCB will no longer be able to read diffs or import repositories using this account.',
        confirmLabel: 'Revoke Access',
        danger: true,
      });
      if (!ok) return;
      try {
        await fetchJson(`/github/accounts/${id}/token`, { method: 'DELETE' });
        state.importRepos = null;
        await loadLinkedAccounts();
        showToast(`Revoked repository access for @${login}.`, 'info');
        ctx.rerender();
      } catch (err: any) {
        showToast(err.message, 'error');
      }
    });
  });

  // Unlink GitHub account
  host.querySelectorAll<HTMLElement>('[data-unlink-account]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.unlinkAccount;
      const login = btn.dataset.login || '';
      if (!id) return;
      const ok = await confirmDialog({
        title: `Unlink @${login}?`,
        message: "You won't be able to sign in with this account, and its commits will no longer appear under Mine.",
        confirmLabel: 'Unlink Account',
        danger: true,
      });
      if (!ok) return;
      try {
        await fetchJson(`/github/accounts/${id}`, { method: 'DELETE' });
        state.importRepos = null;
        await loadLinkedAccounts();
        showToast(`Unlinked @${login}.`, 'info');
        ctx.rerender();
      } catch (err: any) {
        showToast(err.message, 'error');
      }
    });
  });

  // Change team role
  host.querySelectorAll<HTMLSelectElement>('[data-user-role]').forEach((select) => {
    select.addEventListener('change', async () => {
      const id = select.dataset.userRole;
      if (!id) return;
      try {
        await fetchJson(`/users/${id}/role`, {
          method: 'PATCH',
          body: JSON.stringify({ role: select.value }),
        });
        showToast('Role updated.', 'success');
      } catch (err: any) {
        showToast(err.message, 'error');
      } finally {
        await loadUsers();
        ctx.rerender();
      }
    });
  });
}
