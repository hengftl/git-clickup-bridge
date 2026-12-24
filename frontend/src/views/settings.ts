import { fetchJson, getStoredApiToken, linkAccountUrl, setStoredApiToken } from '../api';
import {
  canReview,
  isAdmin,
  isSignedInUser,
  loadAIKeys,
  loadLinkedAccounts,
  loadSettings,
  loadUsers,
  state,
  trialEnded,
} from '../state';
import type { AIKeyProvider } from '../types';
import { countCommits, escapeHtml, exactTime, sanitizeExternalUrl } from '../ui/format';
import { icons } from '../ui/icons';
import { confirmDialog } from '../ui/modal';
import { renderSkeleton } from '../ui/shell';
import { showToast } from '../ui/toast';
import type { ViewContext } from './dashboard';

const AI_KEY_PROVIDERS: Array<{ id: AIKeyProvider; name: string; hint: string; url: string }> = [
  {
    id: 'GEMINI',
    name: 'Google Gemini',
    hint: 'Has a free tier',
    url: 'https://aistudio.google.com/app/apikey',
  },
  {
    id: 'OPENAI',
    name: 'OpenAI',
    hint: 'Paid',
    url: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'CLAUDE',
    name: 'Claude',
    hint: 'Paid',
    url: 'https://platform.claude.com/settings/keys',
  },
  {
    id: 'QWEN',
    name: 'Qwen',
    hint: 'Alibaba Cloud Model Studio, Singapore or Beijing region',
    url: 'https://www.alibabacloud.com/help/en/model-studio/get-api-key',
  },
];

function renderAIKeysSection(): string {
  const keys = state.aiKeys;
  const trial = state.settings?.ai?.trial;
  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">${icons.sparkles} My AI Keys</h2>
          <p class="card-sub">${trial ? `Needed after your ${countCommits(trial.limit)} on the default AI. ` : ''}Your key analyzes commits in the repositories <strong>you added</strong>, including commits by teammates.</p>
        </div>
      </div>

      ${
        keys === null
          ? '<p class="item-meta">Your AI keys could not be loaded. Refresh to try again.</p>'
          : `<div class="stack-sm">${AI_KEY_PROVIDERS.map((p) => {
              const saved = keys.find((k) => k.provider === p.id);
              const status = !saved
                ? `${p.hint} · <a href="${p.url}" target="_blank" rel="noopener noreferrer">Get a key</a>`
                : saved.lastError
                  ? `<span class="tone-danger">${escapeHtml(saved.lastError)}</span>`
                  : saved.lastUsedAt
                    ? `Last used ${escapeHtml(exactTime(saved.lastUsedAt))}`
                    : 'Not used yet';
              return `
                <div class="kv-row">
                  <div style="min-width:0">
                    <div class="row" style="gap:6px">
                      <strong style="font-size:13px">${p.name}</strong>
                      ${saved ? `<span class="badge mono">•••• ${escapeHtml(saved.lastFour)}</span>` : ''}
                    </div>
                    <div class="item-meta">${status}</div>
                  </div>
                  ${
                    saved
                      ? `<button type="button" data-remove-ai-key="${p.id}" data-name="${p.name}" class="btn btn-danger-soft btn-sm">Remove</button>`
                      : ''
                  }
                  ${
                    canReview()
                      ? `<form data-ai-key-form="${p.id}" data-name="${p.name}" class="row" style="flex:1 0 100%;flex-wrap:nowrap">
                          <input
                            type="password"
                            class="input mono"
                            required
                            aria-label="${p.name} API key"
                            placeholder="${saved ? 'Paste a new key to replace it' : 'Paste your API key'}"
                            autocomplete="off"
                            spellcheck="false"
                          />
                          <button type="submit" class="btn btn-primary btn-sm">${saved ? 'Replace' : 'Save'}</button>
                        </form>`
                      : ''
                  }
                </div>
              `;
            }).join('')}</div>`
      }

      <p class="field-hint" style="margin:12px 0 0;line-height:1.5">
        Keys are stored encrypted and never shown again. With several keys, they are tried from top to bottom. If all of them fail, the free built-in engine is used.
      </p>
    </section>
  `;
}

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
  const keySource = state.settings?.ai?.keySource || 'none';
  const trial = state.settings?.ai?.trial;
  const ended = trialEnded();
  const providerHint =
    ended
      ? 'Paused for the repositories you add, until you save your own API key'
      : trial
        ? 'Default AI, for your first commits'
        : keySource === 'personal'
          ? 'Your own API key, for the repositories you add'
          : keySource === 'server'
            ? `The server's API key${isSignedInUser() ? ', for the repositories you add' : ''}`
            : `Free built-in engine${isSignedInUser() ? ', for the repositories you add' : ' (no API key set)'}`;

  host.innerHTML = `
    <div class="stack" style="max-width:780px">
      <!-- AI & Platform Status -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${icons.sparkles} AI & Platform Status</h2>
            <p class="card-sub">What analyzes your commits, and how this server is set up.</p>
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

          ${
            trial
              ? `<div class="kv-row">
                  <div>
                    <div class="item-title">Free Trial</div>
                    <div class="item-meta">${
                      ended
                        ? `Save your own API key below to continue.${
                            ended.waitingCommits > 0
                              ? ` ${countCommits(ended.waitingCommits)} waiting will then be analyzed.`
                              : ''
                          }`
                        : `After ${countCommits(trial.limit)}, you need your own API key to continue`
                    }</div>
                  </div>
                  <span class="badge ${ended ? 'badge-warning' : 'badge-success'}">${
                    ended ? 'Used up' : `${trial.limit - trial.used} of ${trial.limit} left`
                  }</span>
                </div>`
              : ''
          }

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
            <span class="badge ${!ended && state.settings?.ai?.hasApiKey ? 'badge-success' : 'badge-warning'}">
              ${ended ? 'Key Needed' : state.settings?.ai?.hasApiKey ? 'API Active' : 'Offline Heuristic'}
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

      ${isSignedInUser() ? renderAIKeysSection() : ''}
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

  // Save or replace my AI key
  host.querySelectorAll<HTMLFormElement>('[data-ai-key-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = form.querySelector('input');
      const button = form.querySelector('button');
      const apiKey = input?.value.trim();
      if (!apiKey || !button) return;
      button.disabled = true;
      try {
        await fetchJson(`/settings/ai-keys/${form.dataset.aiKeyForm}`, {
          method: 'PUT',
          body: JSON.stringify({ apiKey }),
        });
        const waiting = trialEnded()?.waitingCommits || 0;
        showToast(
          `${form.dataset.name} key saved.${waiting ? ` Analyzing ${countCommits(waiting)} that waited; this can take a few minutes.` : ''}`,
          'success',
        );
        await Promise.all([loadAIKeys(), loadSettings()]);
        ctx.rerender();
      } catch (err: any) {
        showToast(err.message, 'error');
        button.disabled = false;
      }
    });
  });

  // Remove my AI key
  host.querySelectorAll<HTMLElement>('[data-remove-ai-key]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const name = btn.dataset.name || '';
      const ok = await confirmDialog({
        title: `Remove your ${name} key?`,
        message: 'GCB will stop using it for the repositories you added. You can add a key again at any time.',
        confirmLabel: 'Remove Key',
        danger: true,
      });
      if (!ok) return;
      try {
        await fetchJson(`/settings/ai-keys/${btn.dataset.removeAiKey}`, { method: 'DELETE' });
        showToast(`${name} key removed.`, 'info');
        await Promise.all([loadAIKeys(), loadSettings()]);
        ctx.rerender();
      } catch (err: any) {
        showToast(err.message, 'error');
      }
    });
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
