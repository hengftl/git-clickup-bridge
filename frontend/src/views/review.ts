import { fetchJson } from '../api';
import {
  canManageRepo,
  canReview,
  isSignedInUser,
  loadDashboard,
  loadRepositories,
  loadReviewRepositories,
  loadSuggestions,
  state,
  syncRepoConfigInState,
} from '../state';
import type { BulkApproveResult, Repository, RepositoryConfig, Suggestion } from '../types';
import { escapeHtml, sanitizeExternalUrl } from '../ui/format';
import { icons } from '../ui/icons';
import { openModal } from '../ui/modal';
import { renderSkeleton } from '../ui/shell';
import { showToast } from '../ui/toast';
import type { ViewContext } from './dashboard';

const THRESHOLD_PRESETS = [0, 0.5, 0.7, 0.8, 0.9];

function thresholdOptionsFor(currentScore: number): number[] {
  const rounded = Number(currentScore.toFixed(2));
  const set = new Set<number>(THRESHOLD_PRESETS);
  if (!Number.isNaN(rounded) && rounded >= 0 && rounded <= 1) {
    set.add(rounded);
  }
  return Array.from(set).sort((a, b) => a - b);
}

function formatBulkResultToast(
  repoName: string,
  result: BulkApproveResult,
  switchedToAuto: boolean,
): { message: string; variant: 'success' | 'info' | 'error' } {
  const prefix = switchedToAuto ? `${repoName} set to Auto — ` : `${repoName}: `;

  if (result.failed > 0) {
    const parts = [`synced ${result.synced}`, `failed ${result.failed}`];
    if (result.skipped > 0) parts.push(`skipped ${result.skipped}`);
    return {
      message: `${prefix}${parts.join(', ')}.`,
      variant: result.synced > 0 ? 'info' : 'error',
    };
  }

  if (result.synced > 0 && result.skipped === 0) {
    return {
      message: `${prefix}approved & synced ${result.synced} pending task${result.synced === 1 ? '' : 's'} to ClickUp.`,
      variant: 'success',
    };
  }

  if (result.synced > 0 && result.skipped > 0) {
    return {
      message: `${prefix}synced ${result.synced} pending task${result.synced === 1 ? '' : 's'}; ${result.skipped} skipped (no ClickUp List ID).`,
      variant: 'info',
    };
  }

  if (result.skipped > 0) {
    return {
      message: switchedToAuto
        ? `${repoName} set to Auto. Set a ClickUp List ID in Repositories to sync ${result.skipped} pending task${result.skipped === 1 ? '' : 's'}.`
        : `Could not sync ${result.skipped} pending task${result.skipped === 1 ? '' : 's'} for ${repoName} — set a ClickUp List ID in Repositories first.`,
      variant: 'info',
    };
  }

  return {
    message: switchedToAuto
      ? `${repoName} set to Auto — future tasks will approve & sync automatically.`
      : `No pending tasks left to sync for ${repoName}.`,
    variant: 'success',
  };
}

function openRejectModal(suggestion: Suggestion, ctx: ViewContext) {
  openModal({
    title: 'Reject Task Suggestion',
    submitLabel: 'Reject Suggestion',
    submitVariant: 'danger',
    bodyHtml: `
      <p style="margin:0;font-size:12.5px;color:var(--text-secondary)">
        <strong>${escapeHtml(suggestion.proposedTitle)}</strong>
      </p>
      <div class="field">
        <label class="field-label" for="reject-reason">Reason (optional)</label>
        <input id="reject-reason" name="reason" class="input" value="Not relevant for ClickUp" />
      </div>
    `,
    onSubmit: async (fd) => {
      const reason = String(fd.get('reason') || '').trim() || 'Rejected by user';
      try {
        await fetchJson(`/review/suggestions/${suggestion.id}/reject`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
        await Promise.all([loadSuggestions(), loadDashboard()]);
        showToast('Suggestion rejected.', 'info');
        ctx.rerender();
      } catch (err: any) {
        showToast(`Reject failed: ${err.message}`, 'error');
        return false;
      }
    },
  });
}

function renderProjectSyncModesCard(
  repos: Repository[],
  pendingCountByRepo: Map<string, number>,
  reviewer: boolean,
): string {
  const autoCount = repos.filter((r) => (r.config?.operatingMode || 'AUTOMATIC') !== 'REVIEW').length;
  const manualCount = repos.length - autoCount;
  const q = state.reviewRepoSearch.trim().toLowerCase();
  const filtered = q ? repos.filter((r) => r.fullName.toLowerCase().includes(q)) : repos;

  const rowsHtml =
    filtered.length > 0
      ? `
        <div class="review-mode-list stack-sm">
          ${filtered
            .map((repo) => {
              const isAuto = (repo.config?.operatingMode || 'AUTOMATIC') !== 'REVIEW';
              const minScore = repo.config?.autoApproveMinScore ?? 0.8;
              const minPct = Math.round(minScore * 100);
              const hasList = Boolean(repo.config?.targetListId);
              const pendingCount = pendingCountByRepo.get(repo.id) || 0;
              const manageable = canManageRepo(repo);
              const disabledTitle = 'Only admins or the developer who added this project can change its sync mode';

              const modeHint = isAuto
                ? !hasList
                  ? 'Auto enabled — set a ClickUp List ID in Repositories to auto-create new tasks.'
                  : minScore === 0
                    ? 'Auto approve & sync — all non-ignored commits sync to ClickUp without review.'
                    : `Auto approve & sync — commits with ≥ ${minPct}% confidence sync immediately.`
                : 'Manual review — suggestions wait in Task Review Center for approval.';

              return `
                <div class="kv-row">
                  <div style="min-width:0;flex:1">
                    <div class="row" style="gap:6px">
                      <span class="mono item-title" style="word-break:break-all">${escapeHtml(repo.fullName)}</span>
                      ${!repo.isActive ? '<span class="badge">Paused</span>' : ''}
                      ${pendingCount > 0 ? `<span class="badge badge-warning">${pendingCount} pending</span>` : ''}
                      ${!hasList ? '<span class="badge badge-danger" title="Set a ClickUp List ID in Repositories to auto-create tasks">No ClickUp List</span>' : ''}
                    </div>
                    <div class="item-meta" style="margin-top:3px">${escapeHtml(modeHint)}</div>
                  </div>

                  <div class="row" style="gap:8px;flex-shrink:0">
                    ${
                      pendingCount > 0 && reviewer
                        ? `<button type="button" data-approve-repo-pending="${escapeHtml(repo.id)}" class="btn btn-success btn-sm" title="Approve and sync all pending suggestions for this project">
                            ${icons.check} Sync Pending (${pendingCount})
                          </button>`
                        : ''
                    }
                    ${
                      isAuto
                        ? `<select
                            data-repo-threshold="${escapeHtml(repo.id)}"
                            class="select select-sm"
                            aria-label="Auto-sync confidence threshold for ${escapeHtml(repo.fullName)}"
                            ${!manageable ? `disabled title="${disabledTitle}"` : 'title="Minimum AI confidence required for auto-sync"'}
                          >
                            ${thresholdOptionsFor(minScore)
                              .map((v) => {
                                const pct = Math.round(v * 100);
                                const selected = Math.abs(v - minScore) < 0.005 ? 'selected' : '';
                                const label = pct === 0 ? 'All (0%)' : `≥ ${pct}% conf`;
                                return `<option value="${v}" ${selected}>${label}</option>`;
                              })
                              .join('')}
                          </select>`
                        : ''
                    }
                    <div class="segmented" role="group" aria-label="Approve and sync mode for ${escapeHtml(repo.fullName)}">
                      <button
                        type="button"
                        data-repo-sync-mode="AUTOMATIC"
                        data-repo-id="${escapeHtml(repo.id)}"
                        class="${isAuto ? 'active' : ''}"
                        ${!manageable ? `disabled title="${disabledTitle}"` : ''}
                      >Auto</button>
                      <button
                        type="button"
                        data-repo-sync-mode="REVIEW"
                        data-repo-id="${escapeHtml(repo.id)}"
                        class="${!isAuto ? 'active' : ''}"
                        ${!manageable ? `disabled title="${disabledTitle}"` : ''}
                      >Manual</button>
                    </div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `
      : repos.length > 0
        ? `<p class="item-meta" style="margin:0">No projects match "${escapeHtml(state.reviewRepoSearch)}".</p>`
        : `
          <div class="row-between" style="padding:4px 0">
            <span class="item-meta">
              ${state.reviewScope === 'mine' ? "You haven't added any projects yet." : 'No projects connected yet.'}
            </span>
            <button type="button" data-go-repos class="btn btn-secondary btn-sm">
              ${icons.repo} Go to Repositories
            </button>
          </div>
        `;

  return `
    <section class="card card-compact">
      <div class="card-header" style="margin-bottom:${repos.length > 0 ? '12px' : '6px'}">
        <div>
          <h2 class="card-title">${icons.zap} Project Approve & Sync Mode</h2>
          <p class="card-sub">
            Set each project to <strong>Auto</strong> to approve & sync commits to ClickUp automatically, or <strong>Manual</strong> to review here first.
          </p>
        </div>
        ${
          repos.length > 0
            ? `
          <div class="row" style="gap:6px;flex-shrink:0">
            <span class="badge badge-brand">${autoCount} Auto</span>
            <span class="badge badge-warning">${manualCount} Manual</span>
          </div>
        `
            : ''
        }
      </div>

      ${
        repos.length > 4
          ? `
        <div class="search-wrap" style="max-width:300px;margin-bottom:10px">
          ${icons.search}
          <input id="review-repo-search" type="search" class="input" value="${escapeHtml(state.reviewRepoSearch)}" placeholder="Filter projects…" />
        </div>
      `
          : ''
      }

      ${rowsHtml}
    </section>
  `;
}

export function renderReviewView(host: HTMLElement, ctx: ViewContext) {
  if (!state.suggestions && state.loadingTabs.has('review')) {
    host.innerHTML = renderSkeleton(3);
    return;
  }

  const all = state.suggestions || [];
  const pending = all.filter((s) => s.status === 'PENDING_REVIEW');
  const processed = all.filter((s) => s.status !== 'PENDING_REVIEW');
  const repos = state.reviewRepos || [];
  const reviewer = canReview();

  const pendingCountByRepo = new Map<string, number>();
  for (const s of pending) {
    const repoId = s.repositoryId || s.repository?.id;
    if (repoId) {
      pendingCountByRepo.set(repoId, (pendingCountByRepo.get(repoId) || 0) + 1);
    }
  }

  const repoById = new Map<string, Repository>(repos.map((r) => [r.id, r]));

  host.innerHTML = `
    <div class="stack">
      <div class="row-between">
        <div>
          <p class="card-sub" style="margin:0">
            Review AI-synthesized ClickUp proposals, edit titles or descriptions inline, or switch projects between Auto and Manual sync.
            ${state.reviewScope === 'mine' ? ' Showing commits by your linked GitHub accounts and your repositories.' : ''}
          </p>
        </div>
        ${
          isSignedInUser()
            ? `
          <div class="segmented" role="group" aria-label="Review scope">
            <button type="button" data-review-scope="all" class="${state.reviewScope === 'all' ? 'active' : ''}">All</button>
            <button type="button" data-review-scope="mine" class="${state.reviewScope === 'mine' ? 'active' : ''}">Mine</button>
          </div>
        `
            : ''
        }
      </div>

      <!-- Per-Project Auto / Manual Approve & Sync -->
      ${renderProjectSyncModesCard(repos, pendingCountByRepo, reviewer)}

      <!-- Pending Queue -->
      <section class="stack-sm">
        <div class="row-between">
          <h2 class="card-title tone-warning">${icons.clock} Pending Review (${pending.length})</h2>
        </div>

        ${
          pending.length > 0
            ? pending
                .map((s) => {
                  const isEditing = state.editingSuggestionId === s.id;
                  const repoId = s.repositoryId || s.repository?.id;
                  const repoMode =
                    (repoId ? repoById.get(repoId)?.config?.operatingMode : undefined) ||
                    s.repository?.config?.operatingMode ||
                    'AUTOMATIC';
                  const isRepoManual = repoMode === 'REVIEW';
                  return `
                    <article class="review-card">
                      <div class="row-between" style="align-items:flex-start">
                        <div style="min-width:0;flex:1">
                          <div class="row" style="gap:6px">
                            <span class="badge badge-brand">${escapeHtml(s.action)}</span>
                            <span class="badge badge-info">${escapeHtml(s.analysis?.category || 'Feature')}</span>
                            <span class="badge mono">${Math.round((s.confidenceScore || 0) * 100)}% conf</span>
                            <span class="item-meta mono">${escapeHtml(s.repository?.fullName || 'Repo')}</span>
                            <span class="badge ${isRepoManual ? 'badge-warning' : 'badge-brand'}">${isRepoManual ? 'Manual' : 'Auto'}</span>
                            ${s.commit?.sha ? `<code class="mono">${escapeHtml(s.commit.sha.slice(0, 7))}</code>` : ''}
                          </div>
                          ${
                            isEditing
                              ? ''
                              : `<h3 style="margin:8px 0 0;font-size:15.5px;font-weight:700">${escapeHtml(s.proposedTitle)}</h3>`
                          }
                        </div>

                        ${
                          reviewer && !isEditing
                            ? `
                          <div class="row" style="gap:6px;flex-shrink:0">
                            <button type="button" data-edit-suggestion="${escapeHtml(s.id)}" class="btn btn-secondary btn-sm">
                              ${icons.edit} Edit
                            </button>
                            <button type="button" data-approve="${escapeHtml(s.id)}" class="btn btn-success btn-sm">
                              ${icons.check} Approve & Sync
                            </button>
                            <button type="button" data-reject="${escapeHtml(s.id)}" class="btn btn-danger-soft btn-sm">
                              ${icons.close} Reject
                            </button>
                          </div>
                        `
                            : ''
                        }
                      </div>

                      ${
                        isEditing
                          ? `
                        <form data-save-suggestion="${escapeHtml(s.id)}" class="stack-sm">
                          <div class="field">
                            <label class="field-label">Task Title</label>
                            <input name="proposedTitle" class="input" value="${escapeHtml(s.proposedTitle)}" required maxlength="200" />
                          </div>
                          <div class="field">
                            <label class="field-label">Task Description (Markdown)</label>
                            <textarea name="proposedDescription" class="textarea" rows="6">${escapeHtml(s.proposedDescription)}</textarea>
                          </div>
                          <div class="row">
                            <button type="submit" class="btn btn-primary btn-sm">${icons.check} Save Changes</button>
                            <button type="button" data-cancel-edit class="btn btn-secondary btn-sm">Cancel</button>
                          </div>
                        </form>
                      `
                          : `
                        <div class="review-reason">
                          <strong class="tone-warning">AI Reasoning:</strong> ${escapeHtml(s.decisionReason)}
                        </div>
                        <div class="review-body">${escapeHtml(s.proposedDescription)}</div>
                      `
                      }
                    </article>
                  `;
                })
                .join('')
            : `
            <div class="empty-state">
              ${icons.check}
              All caught up — no task suggestions awaiting review.
            </div>
          `
        }
      </section>

      <!-- Processed History -->
      <section class="stack-sm">
        <h2 class="card-title" style="color:var(--text-secondary)">${icons.logs} Processed Suggestions (${processed.length})</h2>
        ${
          processed.length > 0
            ? processed
                .slice(0, 15)
                .map((s) => {
                  const badgeCls =
                    s.status === 'SYNCED'
                      ? 'badge-success'
                      : s.status === 'REJECTED'
                        ? 'badge-danger'
                        : s.status === 'FAILED'
                          ? 'badge-warning'
                          : '';
                  return `
                    <div class="list-item">
                      <div class="row-between">
                        <div style="min-width:0;flex:1">
                          <div class="row" style="gap:8px">
                            <span class="badge ${badgeCls}">${escapeHtml(s.status)}</span>
                            <span class="item-title">${escapeHtml(s.proposedTitle)}</span>
                          </div>
                          <div class="item-meta" style="margin-top:4px">
                            ${escapeHtml(s.repository?.fullName || 'Repo')} · Commit <code class="mono">${escapeHtml(s.commit?.sha?.slice(0, 7) || 'N/A')}</code>
                            ${s.reviewedBy ? ` · by ${escapeHtml(s.reviewedBy)}` : ''}
                          </div>
                        </div>
                        <div style="flex-shrink:0">
                          ${
                            s.clickupTaskUrl
                              ? `<a href="${sanitizeExternalUrl(s.clickupTaskUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">ClickUp ${icons.external}</a>`
                              : s.status === 'FAILED' && reviewer
                                ? `<button type="button" data-approve="${escapeHtml(s.id)}" class="btn btn-secondary btn-sm">${icons.refresh} Retry</button>`
                                : ''
                          }
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join('')
            : '<div class="empty-state">No processed suggestions yet.</div>'
        }
      </section>
    </div>
  `;

  // Filter projects inside Task Review Center
  host.querySelector<HTMLInputElement>('#review-repo-search')?.addEventListener('input', (e) => {
    state.reviewRepoSearch = (e.target as HTMLInputElement).value;
    const caret = (e.target as HTMLInputElement).selectionStart;
    ctx.rerender();
    const nextInput = host.querySelector<HTMLInputElement>('#review-repo-search');
    if (nextInput) {
      nextInput.focus();
      if (caret !== null) nextInput.setSelectionRange(caret, caret);
    }
  });

  // Navigate to Repositories when none connected
  host.querySelector('[data-go-repos]')?.addEventListener('click', () => {
    ctx.navigate('repositories');
  });

  // Scope switch
  host.querySelectorAll<HTMLElement>('[data-review-scope]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.reviewScope = btn.dataset.reviewScope === 'mine' ? 'mine' : 'all';
      await Promise.all([loadSuggestions(), loadReviewRepositories()]);
      ctx.rerender();
    });
  });

  // Project Auto / Manual sync mode switch
  host.querySelectorAll<HTMLButtonElement>('[data-repo-sync-mode]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const repoId = btn.dataset.repoId;
      const nextMode = btn.dataset.repoSyncMode === 'REVIEW' ? 'REVIEW' : 'AUTOMATIC';
      if (!repoId) return;

      const repo = repoById.get(repoId);
      if (!repo) return;
      const currentMode = (repo.config?.operatingMode || 'AUTOMATIC') === 'REVIEW' ? 'REVIEW' : 'AUTOMATIC';
      if (currentMode === nextMode) return;

      const groupButtons = btn.parentElement?.querySelectorAll<HTMLButtonElement>('button') || [];
      groupButtons.forEach((b) => {
        b.disabled = true;
      });

      try {
        const updatedConfig = await fetchJson<RepositoryConfig>(`/repositories/${repoId}/config`, {
          method: 'PATCH',
          body: JSON.stringify({ operatingMode: nextMode }),
        });
        syncRepoConfigInState(repoId, updatedConfig);

        const repoPendingCount = pendingCountByRepo.get(repoId) || 0;
        if (nextMode === 'AUTOMATIC' && repoPendingCount > 0 && reviewer) {
          const result = await fetchJson<BulkApproveResult>(`/review/repositories/${repoId}/approve-pending`, {
            method: 'POST',
            body: JSON.stringify({}),
          });
          await Promise.all([
            loadSuggestions(),
            loadDashboard(),
            loadReviewRepositories(),
            state.repositories ? loadRepositories() : Promise.resolve(),
          ]);
          const toast = formatBulkResultToast(repo.fullName, result, true);
          showToast(toast.message, toast.variant);
        } else {
          await Promise.all([
            loadReviewRepositories(),
            loadSuggestions(),
            state.repositories ? loadRepositories() : Promise.resolve(),
          ]);
          if (nextMode === 'AUTOMATIC') {
            const hasList = Boolean(updatedConfig.targetListId);
            showToast(
              hasList
                ? `${repo.fullName} set to Auto — future tasks will approve & sync automatically.`
                : `${repo.fullName} set to Auto. Set a ClickUp List ID in Repositories to auto-create new tasks.`,
              hasList ? 'success' : 'info',
            );
          } else {
            showToast(
              `${repo.fullName} set to Manual — new suggestions will wait in Task Review Center for approval.`,
              'info',
            );
          }
        }
        ctx.rerender();
      } catch (err: any) {
        showToast(`Could not update sync mode: ${err.message}`, 'error');
        ctx.rerender();
      }
    });
  });

  // Auto-sync confidence threshold change
  host.querySelectorAll<HTMLSelectElement>('[data-repo-threshold]').forEach((select) => {
    select.addEventListener('change', async () => {
      const repoId = select.dataset.repoThreshold;
      if (!repoId) return;
      const repo = repoById.get(repoId);
      const nextScore = Number(select.value);
      if (Number.isNaN(nextScore)) return;

      select.disabled = true;
      try {
        const updatedConfig = await fetchJson<RepositoryConfig>(`/repositories/${repoId}/config`, {
          method: 'PATCH',
          body: JSON.stringify({ autoApproveMinScore: Math.max(0, Math.min(1, nextScore)) }),
        });
        syncRepoConfigInState(repoId, updatedConfig);
        const pct = Math.round(nextScore * 100);
        showToast(
          pct === 0
            ? `${repo?.fullName || 'Project'} will auto-sync all non-ignored commits without review.`
            : `${repo?.fullName || 'Project'} auto-sync confidence threshold set to ${pct}%.`,
          'success',
        );
        ctx.rerender();
      } catch (err: any) {
        showToast(`Could not update confidence threshold: ${err.message}`, 'error');
        ctx.rerender();
      }
    });
  });

  // Approve & Sync all pending for a repository
  host.querySelectorAll<HTMLButtonElement>('[data-approve-repo-pending]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const repoId = btn.dataset.approveRepoPending;
      if (!repoId) return;
      const repo = repoById.get(repoId);

      btn.disabled = true;
      btn.textContent = 'Syncing…';
      try {
        const result = await fetchJson<BulkApproveResult>(`/review/repositories/${repoId}/approve-pending`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        await Promise.all([loadSuggestions(), loadDashboard(), loadReviewRepositories()]);
        const toast = formatBulkResultToast(repo?.fullName || 'Project', result, false);
        showToast(toast.message, toast.variant);
        ctx.rerender();
      } catch (err: any) {
        showToast(`Bulk sync failed: ${err.message}`, 'error');
        ctx.rerender();
      }
    });
  });

  // Inline Edit
  host.querySelectorAll<HTMLElement>('[data-edit-suggestion]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.editingSuggestionId = btn.dataset.editSuggestion || null;
      ctx.rerender();
    });
  });

  host.querySelectorAll<HTMLElement>('[data-cancel-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.editingSuggestionId = null;
      ctx.rerender();
    });
  });

  host.querySelectorAll<HTMLFormElement>('[data-save-suggestion]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = form.dataset.saveSuggestion;
      if (!id) return;
      const fd = new FormData(form);
      try {
        await fetchJson(`/review/suggestions/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            proposedTitle: String(fd.get('proposedTitle') || '').trim(),
            proposedDescription: String(fd.get('proposedDescription') || ''),
          }),
        });
        state.editingSuggestionId = null;
        await loadSuggestions();
        showToast('Suggestion updated.', 'success');
        ctx.rerender();
      } catch (err: any) {
        showToast(`Could not update suggestion: ${err.message}`, 'error');
      }
    });
  });

  // Approve & Sync
  host.querySelectorAll<HTMLButtonElement>('[data-approve]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.approve;
      if (!id) return;
      btn.disabled = true;
      btn.textContent = 'Syncing…';
      try {
        await fetchJson(`/review/suggestions/${id}/approve`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        await Promise.all([loadSuggestions(), loadDashboard()]);
        showToast('Approved and synced to ClickUp.', 'success');
        ctx.rerender();
      } catch (err: any) {
        showToast(`Sync failed: ${err.message}`, 'error');
        ctx.rerender();
      }
    });
  });

  // Reject
  host.querySelectorAll<HTMLElement>('[data-reject]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = all.find((item) => item.id === btn.dataset.reject);
      if (s) openRejectModal(s, ctx);
    });
  });
}
