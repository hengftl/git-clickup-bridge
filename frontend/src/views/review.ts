import { fetchJson } from '../api';
import { canReview, isSignedInUser, loadDashboard, loadSuggestions, state } from '../state';
import type { Suggestion } from '../types';
import { escapeHtml, sanitizeExternalUrl } from '../ui/format';
import { icons } from '../ui/icons';
import { openModal } from '../ui/modal';
import { renderSkeleton } from '../ui/shell';
import { showToast } from '../ui/toast';
import type { ViewContext } from './dashboard';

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

export function renderReviewView(host: HTMLElement, ctx: ViewContext) {
  if (!state.suggestions && state.loadingTabs.has('review')) {
    host.innerHTML = renderSkeleton(3);
    return;
  }

  const all = state.suggestions || [];
  const pending = all.filter((s) => s.status === 'PENDING_REVIEW');
  const processed = all.filter((s) => s.status !== 'PENDING_REVIEW');
  const reviewer = canReview();

  host.innerHTML = `
    <div class="stack">
      <div class="row-between">
        <div>
          <p class="card-sub" style="margin:0">
            Review AI-synthesized ClickUp proposals, edit titles or descriptions inline, and approve or reject.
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
                  return `
                    <article class="review-card">
                      <div class="row-between" style="align-items:flex-start">
                        <div style="min-width:0;flex:1">
                          <div class="row" style="gap:6px">
                            <span class="badge badge-brand">${escapeHtml(s.action)}</span>
                            <span class="badge badge-info">${escapeHtml(s.analysis?.category || 'Feature')}</span>
                            <span class="badge mono">${Math.round((s.confidenceScore || 0) * 100)}% conf</span>
                            <span class="item-meta mono">${escapeHtml(s.repository?.fullName || 'Repo')}</span>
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

  // Scope switch
  host.querySelectorAll<HTMLElement>('[data-review-scope]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.reviewScope = btn.dataset.reviewScope === 'mine' ? 'mine' : 'all';
      await loadSuggestions();
      ctx.rerender();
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
