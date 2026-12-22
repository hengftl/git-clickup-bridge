import { fetchJson, linkAccountUrl } from '../api';
import {
  canManageRepo,
  canReview,
  isAdmin,
  isSignedInUser,
  loadLinkedAccounts,
  loadRepositories,
  loadSettings,
  state,
} from '../state';
import type { GitHubRepo, Repository } from '../types';
import { escapeHtml, exactTime, sanitizeExternalUrl } from '../ui/format';
import { icons } from '../ui/icons';
import { confirmDialog, openModal } from '../ui/modal';
import { renderSkeleton } from '../ui/shell';
import { showToast } from '../ui/toast';
import type { ViewContext } from './dashboard';
import {
  generateWebhookSecret,
  lastWebhookLabel,
  openGitHubWebhookModal,
  openNeedsAdminModal,
} from './webhook-setup';

async function fetchImportRepos(ctx: ViewContext) {
  if (!state.importAccountId) return;
  state.importLoading = true;
  state.importError = '';
  state.importRepos = null;
  ctx.rerender();
  try {
    state.importRepos = await fetchJson<GitHubRepo[]>(`/github/accounts/${state.importAccountId}/repos`);
  } catch (err: any) {
    state.importError = err.message;
  } finally {
    state.importLoading = false;
    ctx.rerender();
  }
}

/** Open the "Add from GitHub" panel on the Repositories tab. */
export async function openImportPanel(ctx: ViewContext) {
  state.showImport = true;
  await loadLinkedAccounts();
  const withAccess = state.linkedAccounts.filter((a) => a.hasRepoAccess);
  if (!withAccess.some((a) => a.id === state.importAccountId)) {
    state.importAccountId = withAccess[0]?.id || '';
  }
  ctx.rerender();
  if (state.importAccountId && !state.importRepos) {
    await fetchImportRepos(ctx);
  }
}

async function openAddRepoModal(ctx: ViewContext) {
  // The webhook URL, and whether a server-wide secret exists, come from settings
  if (!state.settings) await loadSettings().catch(() => undefined);
  const secretOptional = Boolean(state.settings?.github?.globalWebhookSecretConfigured);

  openModal({
    title: 'Register Repository Manually',
    submitLabel: 'Add Repository',
    bodyHtml: `
      <p class="card-sub" style="margin:0 0 12px">
        Only needed when nobody can use <strong>Add from GitHub</strong>, which creates the webhook for you.
      </p>
      <div class="field">
        <label class="field-label" for="add-repo-name">GitHub Repository (owner/repo)</label>
        <input id="add-repo-name" name="fullName" class="input mono" placeholder="acme/payment-service" required />
      </div>
      <div class="field">
        <label class="field-label" for="add-repo-list">Target ClickUp List ID (optional)</label>
        <input id="add-repo-list" name="targetListId" class="input mono" placeholder="e.g. 901234567890" />
        <span class="field-hint">Find List IDs anytime in ClickUp Setup → Browse Workspaces.</span>
      </div>
      <div class="field">
        <label class="field-label" for="add-repo-secret">Webhook Secret</label>
        <div class="row" style="flex-wrap:nowrap">
          <input id="add-repo-secret" name="webhookSecret" type="password" class="input mono" autocomplete="off" maxlength="256" placeholder="Same secret as the GitHub webhook" ${secretOptional ? '' : 'required'} />
          <button type="button" id="btn-generate-secret" class="btn btn-secondary btn-sm">Generate secret</button>
        </div>
        <span class="field-hint">${
          secretOptional
            ? 'Use a different secret for each repository. If blank, the server-wide secret is used.'
            : 'GCB uses it to check that events really come from GitHub.'
        } The next step shows what to enter on GitHub.</span>
      </div>
    `,
    onMount: (modal) => {
      modal.querySelector('#btn-generate-secret')?.addEventListener('click', () => {
        const input = modal.querySelector<HTMLInputElement>('#add-repo-secret');
        if (!input) return;
        input.type = 'text';
        input.value = generateWebhookSecret();
      });
    },
    onSubmit: async (fd) => {
      const fullName = String(fd.get('fullName') || '').trim();
      const targetListId = String(fd.get('targetListId') || '').trim();
      const webhookSecret = String(fd.get('webhookSecret') || '').trim();
      if (!fullName) return false;
      try {
        await fetchJson('/repositories', {
          method: 'POST',
          body: JSON.stringify({
            fullName,
            ...(targetListId ? { targetListId } : {}),
            ...(webhookSecret ? { webhookSecret } : {}),
          }),
        });
        await loadRepositories();
        state.reviewRepos = null;
        showToast(`Registered ${fullName}.`, 'success');
        ctx.rerender();
        openGitHubWebhookModal(fullName, webhookSecret);
        return false; // The next step replaced this modal; don't close it
      } catch (err: any) {
        showToast(`Failed to register repository: ${err.message}`, 'error');
        return false;
      }
    },
  });
}

function openConfigModal(repo: Repository, ctx: ViewContext) {
  const cfg = repo.config;
  const currentMode = cfg?.operatingMode === 'REVIEW' ? 'REVIEW' : 'AUTOMATIC';
  const currentScore = Math.round((cfg?.autoApproveMinScore ?? 0.8) * 100);
  const currentBranches = (cfg?.branchFilters || ['main', 'master', 'develop']).join(', ');
  const diffEnabled = cfg?.enableDiffAnalysis !== false;

  openModal({
    title: `Configure ${repo.fullName}`,
    submitLabel: 'Save Configuration',
    bodyHtml: `
      <div class="field">
        <label class="field-label">Approve & Sync Mode</label>
        <div class="segmented" style="width:100%">
          <button type="button" data-mode-pick="AUTOMATIC" class="${currentMode === 'AUTOMATIC' ? 'active' : ''}" style="flex:1">Auto</button>
          <button type="button" data-mode-pick="REVIEW" class="${currentMode === 'REVIEW' ? 'active' : ''}" style="flex:1">Manual Review</button>
        </div>
        <input type="hidden" name="operatingMode" value="${currentMode}" />
        <span class="field-hint">Auto approves & syncs commits immediately; Manual Review holds suggestions in Task Review Center.</span>
      </div>

      <div class="field">
        <label class="field-label" for="cfg-list-id">Target ClickUp List ID</label>
        <input id="cfg-list-id" name="targetListId" class="input mono" value="${escapeHtml(cfg?.targetListId || '')}" placeholder="e.g. 901234567890" />
        <span class="field-hint">Needed to create new ClickUp tasks. Copy it from ClickUp Setup.</span>
      </div>

      <div class="field">
        <div class="row-between">
          <label class="field-label" for="cfg-confidence">Auto-Approve Confidence Threshold</label>
          <strong id="cfg-confidence-val" class="mono" style="font-size:12px">${currentScore}%</strong>
        </div>
        <input id="cfg-confidence" name="autoApproveMinScore" type="range" min="0" max="100" step="5" value="${currentScore}" />
        <span class="field-hint">Set to 0% to auto-sync all non-ignored commits without review.</span>
      </div>

      <div class="field">
        <label class="field-label" for="cfg-branches">Tracked Branches (comma-separated)</label>
        <input id="cfg-branches" name="branchFilters" class="input mono" value="${escapeHtml(currentBranches)}" placeholder="main, master, develop" />
      </div>

      <label class="row" style="cursor:pointer;font-size:12.5px">
        <input type="checkbox" name="enableDiffAnalysis" ${diffEnabled ? 'checked' : ''} />
        <span>Analyze code diffs for deeper AI context</span>
      </label>

      <div class="field">
        <label class="field-label" for="cfg-instructions">Custom AI Instructions (optional)</label>
        <textarea id="cfg-instructions" name="customInstructions" class="textarea" placeholder="e.g. Prefix backend API tasks with [API] and keep descriptions concise.">${escapeHtml(cfg?.customInstructions || '')}</textarea>
      </div>
    `,
    onMount: (modalEl) => {
      const hidden = modalEl.querySelector<HTMLInputElement>('input[name="operatingMode"]');
      modalEl.querySelectorAll<HTMLButtonElement>('[data-mode-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.modePick || 'AUTOMATIC';
          if (hidden) hidden.value = mode;
          modalEl.querySelectorAll('[data-mode-pick]').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
        });
      });

      const range = modalEl.querySelector<HTMLInputElement>('#cfg-confidence');
      const valEl = modalEl.querySelector<HTMLElement>('#cfg-confidence-val');
      range?.addEventListener('input', () => {
        if (valEl) valEl.textContent = `${range.value}%`;
      });
    },
    onSubmit: async (fd) => {
      const operatingMode = fd.get('operatingMode') === 'REVIEW' ? 'REVIEW' : 'AUTOMATIC';
      const targetListId = String(fd.get('targetListId') || '').trim();
      const rawScore = fd.get('autoApproveMinScore');
      const scorePct = rawScore !== null && String(rawScore).trim() !== '' ? Number(rawScore) : 80;
      const branchFilters = String(fd.get('branchFilters') || '')
        .split(',')
        .map((b) => b.trim())
        .filter(Boolean);
      const enableDiffAnalysis = fd.get('enableDiffAnalysis') === 'on';
      const customInstructions = String(fd.get('customInstructions') || '').trim();

      try {
        await fetchJson(`/repositories/${repo.id}/config`, {
          method: 'PATCH',
          body: JSON.stringify({
            operatingMode,
            targetListId,
            autoApproveMinScore: Math.max(0, Math.min(1, scorePct / 100)),
            branchFilters: branchFilters.length ? branchFilters : ['main'],
            enableDiffAnalysis,
            customInstructions,
          }),
        });
        await loadRepositories();
        state.reviewRepos = null;
        showToast(`Updated rules for ${repo.fullName}.`, 'success');
        ctx.rerender();
      } catch (err: any) {
        showToast(`Could not save config: ${err.message}`, 'error');
        return false;
      }
    },
  });
}

function renderImportPanel(): string {
  const withAccess = state.linkedAccounts.filter((a) => a.hasRepoAccess);

  if (withAccess.length === 0) {
    return `
      <section class="card" style="border-color:var(--brand-border)">
        <div class="card-header">
          <h3 class="card-title">${icons.github} Add Repositories from GitHub</h3>
          <button type="button" id="btn-import-close" class="btn btn-ghost btn-sm">${icons.close} Close</button>
        </div>
        <p class="card-sub" style="margin-bottom:12px">None of your GitHub accounts has granted GCB repository access yet.</p>
        <div class="row">
          ${state.linkedAccounts
            .map(
              (a) =>
                `<a href="${linkAccountUrl(a.login)}" class="btn btn-primary btn-sm">Grant repo access for @${escapeHtml(a.login)}</a>`,
            )
            .join('')}
          <a href="${linkAccountUrl()}" class="btn btn-secondary btn-sm">Link another account</a>
        </div>
      </section>
    `;
  }

  const rows = (state.importRepos || [])
    .map((r) => {
      const action = r.registeredRepositoryId
        ? `<span class="badge badge-success">${icons.check} Added</span>`
        : r.canConnect
          ? `<button type="button" data-connect-repo="${escapeHtml(r.fullName)}" class="btn btn-primary btn-sm">Add</button>`
          : `<button type="button" data-needs-admin="${escapeHtml(r.fullName)}" class="btn btn-secondary btn-sm" title="Only repository admins can create webhooks">Needs admin: how to add</button>`;

      return `
        <div data-import-row="${escapeHtml(r.fullName.toLowerCase())}" class="list-item">
          <div class="row-between">
            <div style="min-width:0;flex:1">
              <div class="row" style="gap:6px">
                <a href="${sanitizeExternalUrl(r.htmlUrl)}" target="_blank" rel="noopener" class="mono item-title" style="text-decoration:none">${escapeHtml(r.fullName)}</a>
                ${r.private ? '<span class="badge">private</span>' : ''}
              </div>
              ${r.description ? `<p class="item-meta" style="margin:3px 0 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(r.description)}</p>` : ''}
            </div>
            <div style="flex-shrink:0">${action}</div>
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <section class="card" style="border-color:var(--brand-border)">
      <div class="card-header">
        <div>
          <h3 class="card-title">${icons.github} Add Repositories from GitHub</h3>
          <p class="card-sub">Automatically installs GCB's push & pull request webhook with a generated secret.</p>
        </div>
        <button type="button" id="btn-import-close" class="btn btn-ghost btn-sm">${icons.close} Close</button>
      </div>

      <div class="row" style="margin-bottom:12px">
        <select id="import-account" class="select" style="width:auto;min-width:160px">
          ${withAccess
            .map(
              (a) =>
                `<option value="${escapeHtml(a.id)}" ${a.id === state.importAccountId ? 'selected' : ''}>@${escapeHtml(a.login)}</option>`,
            )
            .join('')}
        </select>
        <div class="search-wrap">
          ${icons.search}
          <input id="import-filter" type="search" class="input" placeholder="Filter GitHub repos…" />
        </div>
        <input id="import-list-id" type="text" class="input mono" style="width:210px" placeholder="ClickUp List ID (optional)" />
      </div>

      ${state.importLoading ? '<p class="item-meta">Loading repositories from GitHub…</p>' : ''}
      ${state.importError ? `<div class="banner banner-danger">${escapeHtml(state.importError)}</div>` : ''}
      ${state.importRepos && state.importRepos.length === 0 ? '<p class="item-meta">No repositories found for this account.</p>' : ''}

      <div class="stack-sm" style="max-height:360px;overflow-y:auto">${rows}</div>
    </section>
  `;
}

export function renderRepositoriesView(host: HTMLElement, ctx: ViewContext) {
  if (!state.repositories && state.loadingTabs.has('repositories')) {
    host.innerHTML = renderSkeleton(4);
    return;
  }

  const allRepos = state.repositories || [];
  const q = state.repoSearch.trim().toLowerCase();
  const filtered = q ? allRepos.filter((r) => r.fullName.toLowerCase().includes(q)) : allRepos;

  host.innerHTML = `
    <div class="stack">
      <!-- Toolbar -->
      <div class="row-between">
        <div class="row" style="flex:1;min-width:220px">
          <div class="search-wrap" style="max-width:300px">
            ${icons.search}
            <input id="repo-search" type="search" class="input" value="${escapeHtml(state.repoSearch)}" placeholder="Search repositories…" />
          </div>
          ${
            isSignedInUser()
              ? `
            <div class="segmented" role="group" aria-label="Repository scope">
              <button type="button" data-repo-scope="all" class="${state.repoScope === 'all' ? 'active' : ''}">All</button>
              <button type="button" data-repo-scope="mine" class="${state.repoScope === 'mine' ? 'active' : ''}">Mine</button>
            </div>
          `
              : ''
          }
        </div>
        <div class="row">
          ${
            isSignedInUser() && canReview()
              ? `<button type="button" id="btn-import-open" class="btn btn-github">${icons.github} Add from GitHub</button>`
              : ''
          }
          ${
            isAdmin()
              ? `<button type="button" id="btn-add-repo" class="btn btn-primary">${icons.plus} Register Manually</button>`
              : ''
          }
        </div>
      </div>

      ${state.showImport ? renderImportPanel() : ''}

      ${
        filtered.length > 0
          ? `
        <div class="grid-2">
          ${filtered
            .map((r) => {
              const manageable = canManageRepo(r);
              const mode = r.config?.operatingMode || 'AUTOMATIC';
              const minConf = Math.round((r.config?.autoApproveMinScore ?? 0.8) * 100);
              return `
                <article class="card">
                  <div class="row-between" style="align-items:flex-start">
                    <div style="min-width:0;flex:1">
                      <div class="row" style="gap:6px">
                        <h3 class="mono item-title" style="word-break:break-all">${escapeHtml(r.fullName)}</h3>
                        <span class="badge ${r.isActive ? 'badge-success' : ''}">${r.isActive ? 'Active' : 'Paused'}</span>
                      </div>
                      <div class="row item-meta" style="margin-top:6px;gap:8px">
                        <span class="badge ${mode === 'AUTOMATIC' ? 'badge-brand' : 'badge-warning'}">${mode === 'AUTOMATIC' ? 'Auto Sync' : 'Manual Review'}</span>
                        <span>Min conf: <strong>${minConf}%</strong></span>
                        ${r.addedBy?.githubLogin ? `<span>by @${escapeHtml(r.addedBy.githubLogin)}</span>` : ''}
                      </div>
                    </div>
                    ${
                      manageable
                        ? `<button type="button" data-toggle-repo="${escapeHtml(r.id)}" class="btn btn-secondary btn-sm">${r.isActive ? 'Pause' : 'Resume'}</button>`
                        : ''
                    }
                  </div>

                  <div class="mini-stats">
                    <div class="mini-stat">
                      <span class="mini-stat-label">Commits</span>
                      <span class="mini-stat-val">${r._count?.commits || 0}</span>
                    </div>
                    <div class="mini-stat">
                      <span class="mini-stat-label">Suggestions</span>
                      <span class="mini-stat-val">${r._count?.taskSuggestions || 0}</span>
                    </div>
                    <div class="mini-stat">
                      <span class="mini-stat-label">ClickUp Tasks</span>
                      <span class="mini-stat-val tone-success">${r._count?.clickupTasks || 0}</span>
                    </div>
                  </div>

                  <p class="item-meta" style="margin:12px 0 0" title="${escapeHtml(exactTime(r.lastWebhookAt))}">${escapeHtml(lastWebhookLabel(r))}</p>

                  ${
                    !r.config?.targetListId
                      ? `
                    <div class="banner banner-warning" style="margin-top:12px;padding:9px 11px;font-size:11.5px">
                      <span>No ClickUp List ID set — suggestions wait in Review until a target list is configured.</span>
                    </div>
                  `
                      : ''
                  }

                  <div class="row-between" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
                    <span class="item-meta">List: <code class="mono">${escapeHtml(r.config?.targetListId || 'Not set')}</code></span>
                    ${
                      manageable
                        ? `
                      <div class="row" style="gap:6px">
                        <button type="button" data-edit-repo="${escapeHtml(r.id)}" class="btn btn-secondary btn-sm">
                          ${icons.sliders} Rules
                        </button>
                        <button type="button" data-delete-repo="${escapeHtml(r.id)}" data-repo-name="${escapeHtml(r.fullName)}" class="btn btn-danger-soft btn-icon-sm" title="Remove repository" aria-label="Remove repository">
                          ${icons.trash}
                        </button>
                      </div>
                    `
                        : ''
                    }
                  </div>
                </article>
              `;
            })
            .join('')}
        </div>
      `
          : `
        <div class="empty-state">
          ${icons.repo}
          <p style="margin:0 0 12px">${
            q
              ? `No repositories match "${escapeHtml(state.repoSearch)}".`
              : state.repoScope === 'mine'
                ? "You haven't added any repositories yet."
                : 'No repositories connected yet.'
          }</p>
          ${
            !q && isAdmin()
              ? `<button type="button" id="btn-add-repo-empty" class="btn btn-primary">${icons.plus} Register your first repository</button>`
              : ''
          }
        </div>
      `
      }
    </div>
  `;

  // Live filter without losing focus
  host.querySelector<HTMLInputElement>('#repo-search')?.addEventListener('input', (e) => {
    state.repoSearch = (e.target as HTMLInputElement).value;
    const caret = (e.target as HTMLInputElement).selectionStart;
    ctx.rerender();
    const nextInput = host.querySelector<HTMLInputElement>('#repo-search');
    if (nextInput) {
      nextInput.focus();
      if (caret !== null) nextInput.setSelectionRange(caret, caret);
    }
  });

  // Scope switch
  host.querySelectorAll<HTMLElement>('[data-repo-scope]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.repoScope = btn.dataset.repoScope === 'mine' ? 'mine' : 'all';
      await loadRepositories();
      ctx.rerender();
    });
  });

  // Add manual
  host.querySelector('#btn-add-repo')?.addEventListener('click', () => openAddRepoModal(ctx));
  host.querySelector('#btn-add-repo-empty')?.addEventListener('click', () => openAddRepoModal(ctx));

  // GitHub import
  host.querySelector('#btn-import-open')?.addEventListener('click', () => openImportPanel(ctx));

  host.querySelectorAll<HTMLElement>('[data-needs-admin]').forEach((btn) => {
    btn.addEventListener('click', () => openNeedsAdminModal(btn.dataset.needsAdmin || ''));
  });

  host.querySelector('#btn-import-close')?.addEventListener('click', () => {
    state.showImport = false;
    ctx.rerender();
  });

  host.querySelector<HTMLSelectElement>('#import-account')?.addEventListener('change', async (e) => {
    state.importAccountId = (e.target as HTMLSelectElement).value;
    await fetchImportRepos(ctx);
  });

  host.querySelector<HTMLInputElement>('#import-filter')?.addEventListener('input', (e) => {
    const filter = (e.target as HTMLInputElement).value.trim().toLowerCase();
    host.querySelectorAll<HTMLElement>('[data-import-row]').forEach((row) => {
      row.style.display = !filter || (row.dataset.importRow || '').includes(filter) ? '' : 'none';
    });
  });

  host.querySelectorAll<HTMLButtonElement>('[data-connect-repo]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const fullName = btn.dataset.connectRepo;
      if (!fullName || !state.importAccountId) return;
      const listId = host.querySelector<HTMLInputElement>('#import-list-id')?.value.trim();
      btn.disabled = true;
      btn.textContent = 'Adding…';
      try {
        const created: any = await fetchJson(`/github/accounts/${state.importAccountId}/repos`, {
          method: 'POST',
          body: JSON.stringify({ fullName, ...(listId ? { targetListId: listId } : {}) }),
        });
        const found = state.importRepos?.find((r) => r.fullName === fullName);
        if (found) found.registeredRepositoryId = created?.id || 'added';
        await Promise.all([loadRepositories(), loadLinkedAccounts()]);
        state.reviewRepos = null;
        showToast(`Connected ${fullName} with webhook installed.`, 'success');
        ctx.rerender();
      } catch (err: any) {
        btn.disabled = false;
        btn.textContent = 'Add';
        showToast(`Couldn't add ${fullName}: ${err.message}`, 'error');
      }
    });
  });

  // Toggle active
  host.querySelectorAll<HTMLElement>('[data-toggle-repo]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.toggleRepo;
      if (!id) return;
      try {
        await fetchJson(`/repositories/${id}/toggle`, { method: 'PATCH' });
        await loadRepositories();
        state.reviewRepos = null;
        ctx.rerender();
      } catch (err: any) {
        showToast(err.message, 'error');
      }
    });
  });

  // Configure rules modal
  host.querySelectorAll<HTMLElement>('[data-edit-repo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const repo = allRepos.find((r) => r.id === btn.dataset.editRepo);
      if (repo) openConfigModal(repo, ctx);
    });
  });

  // Remove repository
  host.querySelectorAll<HTMLElement>('[data-delete-repo]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.deleteRepo;
      const name = btn.dataset.repoName || 'this repository';
      if (!id) return;
      const confirmed = await confirmDialog({
        title: `Remove ${name}?`,
        message:
          'Its commits, suggestions, and sync history in GCB will be deleted, and the webhook GCB created on GitHub will be removed. Existing ClickUp tasks stay untouched.',
        confirmLabel: 'Remove Repository',
        danger: true,
      });
      if (!confirmed) return;
      try {
        await fetchJson(`/repositories/${id}`, { method: 'DELETE' });
        state.importRepos = null;
        await Promise.all([loadRepositories(), loadLinkedAccounts()]);
        state.reviewRepos = null;
        showToast(`Removed ${name}.`, 'info');
        ctx.rerender();
      } catch (err: any) {
        showToast(err.message, 'error');
      }
    });
  });
}
