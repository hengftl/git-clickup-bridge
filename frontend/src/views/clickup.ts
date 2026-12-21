import { fetchJson } from '../api';
import { isAdmin, loadSettings, state } from '../state';
import type { ClickUpFolder, ClickUpList, ClickUpSpace, ClickUpWorkspace } from '../types';
import { copyToClipboard, escapeHtml } from '../ui/format';
import { icons } from '../ui/icons';
import { showToast } from '../ui/toast';
import type { ViewContext } from './dashboard';

let clickUpLoading = false;
let clickUpError = '';
let statusHtml = '';

async function fetchWorkspaces(ctx: ViewContext) {
  clickUpLoading = true;
  clickUpError = '';
  ctx.rerender();
  try {
    state.clickUpWorkspaces = await fetchJson<ClickUpWorkspace[]>('/clickup/workspaces');
  } catch (err: any) {
    clickUpError = err.message;
  } finally {
    clickUpLoading = false;
    ctx.rerender();
  }
}

async function toggleWorkspace(wsId: string, ctx: ViewContext) {
  if (state.expandedWorkspaces.has(wsId)) {
    state.expandedWorkspaces.delete(wsId);
    ctx.rerender();
    return;
  }
  state.expandedWorkspaces.add(wsId);
  if (!state.clickUpSpaces[wsId]) {
    try {
      state.clickUpSpaces[wsId] = await fetchJson<ClickUpSpace[]>(`/clickup/workspaces/${wsId}/spaces`);
    } catch (err: any) {
      showToast(`Could not load spaces: ${err.message}`, 'error');
      state.expandedWorkspaces.delete(wsId);
    }
  }
  ctx.rerender();
}

async function toggleSpace(spaceId: string, ctx: ViewContext) {
  if (state.expandedSpaces.has(spaceId)) {
    state.expandedSpaces.delete(spaceId);
    ctx.rerender();
    return;
  }
  state.expandedSpaces.add(spaceId);
  if (!state.clickUpFolders[spaceId]) {
    try {
      const [folders, folderless] = await Promise.all([
        fetchJson<ClickUpFolder[]>(`/clickup/spaces/${spaceId}/folders`),
        fetchJson<ClickUpList[]>(`/clickup/spaces/${spaceId}/lists`),
      ]);
      // Load lists for folders that don't include them inline
      const enriched = await Promise.all(
        folders.map(async (f) => {
          if (Array.isArray(f.lists) && f.lists.length > 0) return f;
          try {
            const lists = await fetchJson<ClickUpList[]>(`/clickup/folders/${f.id}/lists`);
            return { ...f, lists };
          } catch {
            return { ...f, lists: [] };
          }
        }),
      );
      state.clickUpFolders[spaceId] = enriched;
      state.clickUpFolderlessLists[spaceId] = folderless;
    } catch (err: any) {
      showToast(`Could not load lists: ${err.message}`, 'error');
      state.expandedSpaces.delete(spaceId);
    }
  }
  ctx.rerender();
}

function renderListRow(list: ClickUpList): string {
  return `
    <div class="list-row">
      <div class="row" style="gap:8px;min-width:0">
        <span style="color:var(--brand)">${icons.list}</span>
        <span style="font-weight:600">${escapeHtml(list.name)}</span>
        <code class="mono">${escapeHtml(list.id)}</code>
      </div>
      <button type="button" data-copy-list="${escapeHtml(list.id)}" class="btn btn-secondary btn-sm">
        ${icons.copy} Copy ID
      </button>
    </div>
  `;
}

export function renderClickUpView(host: HTMLElement, ctx: ViewContext) {
  const configured = Boolean(state.settings?.clickup?.isConfigured);
  const source = state.settings?.clickup?.source || 'not_configured';

  host.innerHTML = `
    <div class="stack" style="max-width:780px">
      <!-- Connection Card -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${icons.clickup} ClickUp Authentication</h2>
            <p class="card-sub">
              Get your personal token in ClickUp under <strong>Settings → Apps → API Token</strong> (<code>pk_...</code>).
            </p>
          </div>
          <span class="badge ${configured ? 'badge-success' : 'badge-danger'}">
            ${configured ? 'Connected' : 'Not Configured'}
          </span>
        </div>

        ${
          source === 'environment_variable'
            ? `<div class="banner banner-success" style="margin-bottom:14px">Token is currently supplied via server environment variable (<code>CLICKUP_API_TOKEN</code>).</div>`
            : ''
        }

        ${
          isAdmin()
            ? `
          <form id="clickup-token-form" class="field">
            <label class="field-label" for="clickup-token-input">Personal API Token</label>
            <div class="row" style="flex-wrap:nowrap">
              <input id="clickup-token-input" type="password" class="input mono" placeholder="pk_00000000_..." autocomplete="off" />
              <button type="submit" id="btn-save-token" class="btn btn-primary">Save & Verify</button>
            </div>
          </form>
        `
            : `<p class="item-meta">Only administrators can update the ClickUp API token.</p>`
        }

        ${statusHtml ? `<div style="margin-top:10px;font-size:12.5px">${statusHtml}</div>` : ''}
      </section>

      <!-- Interactive Workspace -> Space -> List Explorer -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${icons.folder} Workspaces & Target Lists</h2>
            <p class="card-sub">Expand a workspace and space to find and copy any ClickUp List ID for your repositories.</p>
          </div>
          <button type="button" id="btn-load-workspaces" class="btn btn-secondary btn-sm" ${clickUpLoading ? 'disabled' : ''}>
            ${icons.refresh} ${clickUpLoading ? 'Loading…' : state.clickUpWorkspaces ? 'Refresh' : 'Browse Workspaces'}
          </button>
        </div>

        ${clickUpError ? `<div class="banner banner-danger" style="margin-bottom:12px">${escapeHtml(clickUpError)}</div>` : ''}

        <div class="stack-sm">
          ${
            !state.clickUpWorkspaces
              ? `
            <div class="empty-state">
              ${icons.folder}
              Click <strong>Browse Workspaces</strong> to inspect your ClickUp teams, spaces, folders, and list IDs.
            </div>
          `
              : state.clickUpWorkspaces.length === 0
                ? '<div class="empty-state">No ClickUp workspaces found for this token.</div>'
                : state.clickUpWorkspaces
                    .map((ws) => {
                      const open = state.expandedWorkspaces.has(ws.id);
                      const spaces = state.clickUpSpaces[ws.id];
                      return `
                        <div class="tree-item">
                          <button type="button" class="tree-trigger" data-ws="${escapeHtml(ws.id)}">
                            <span class="row" style="gap:8px">
                              ${open ? icons.chevronDown : icons.chevronRight}
                              <span>${escapeHtml(ws.name)}</span>
                            </span>
                            <code class="mono">Team ${escapeHtml(ws.id)}</code>
                          </button>
                          ${
                            open
                              ? `
                            <div class="tree-children">
                              ${
                                !spaces
                                  ? '<span class="item-meta">Loading spaces…</span>'
                                  : spaces.length === 0
                                    ? '<span class="item-meta">No spaces in this workspace.</span>'
                                    : spaces
                                        .map((sp) => {
                                          const spOpen = state.expandedSpaces.has(sp.id);
                                          const folders = state.clickUpFolders[sp.id] || [];
                                          const folderless = state.clickUpFolderlessLists[sp.id] || [];
                                          return `
                                            <div class="tree-item">
                                              <button type="button" class="tree-trigger" data-space="${escapeHtml(sp.id)}">
                                                <span class="row" style="gap:8px">
                                                  ${spOpen ? icons.chevronDown : icons.chevronRight}
                                                  <span>${escapeHtml(sp.name)}</span>
                                                </span>
                                                <span class="item-meta">Space</span>
                                              </button>
                                              ${
                                                spOpen
                                                  ? `
                                                <div class="tree-children">
                                                  ${folderless.map(renderListRow).join('')}
                                                  ${folders
                                                    .map(
                                                      (f) => `
                                                    <div class="stack-sm" style="gap:6px;margin-top:4px">
                                                      <div class="row item-meta" style="gap:6px;font-weight:700">
                                                        ${icons.folder} ${escapeHtml(f.name)}
                                                      </div>
                                                      ${
                                                        f.lists?.length
                                                          ? f.lists.map(renderListRow).join('')
                                                          : '<span class="item-meta" style="padding-left:20px">Empty folder</span>'
                                                      }
                                                    </div>
                                                  `,
                                                    )
                                                    .join('')}
                                                  ${
                                                    !folderless.length && !folders.length
                                                      ? '<span class="item-meta">No lists found in this space.</span>'
                                                      : ''
                                                  }
                                                </div>
                                              `
                                                  : ''
                                              }
                                            </div>
                                          `;
                                        })
                                        .join('')
                              }
                            </div>
                          `
                              : ''
                          }
                        </div>
                      `;
                    })
                    .join('')
          }
        </div>
      </section>
    </div>
  `;

  host.querySelector<HTMLFormElement>('#clickup-token-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = host.querySelector<HTMLInputElement>('#clickup-token-input');
    const btn = host.querySelector<HTMLButtonElement>('#btn-save-token');
    const token = input?.value.trim();
    if (!token) return;

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Verifying…';
    }
    try {
      await fetchJson('/clickup/token', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      const verify = await fetchJson<{ authenticated: boolean; user?: { username?: string; email?: string } }>(
        '/clickup/verify',
      );
      if (verify.authenticated) {
        statusHtml = `<span class="tone-success">✓ Connected as <strong>${escapeHtml(verify.user?.username || 'ClickUp User')}</strong>${verify.user?.email ? ` (${escapeHtml(verify.user.email)})` : ''}</span>`;
        await loadSettings();
        showToast('ClickUp token saved and verified.', 'success');
      } else {
        statusHtml = `<span class="tone-danger">✕ Token saved, but ClickUp rejected authentication.</span>`;
        showToast('ClickUp token verification failed.', 'error');
      }
      ctx.rerender();
    } catch (err: any) {
      statusHtml = `<span class="tone-danger">✕ ${escapeHtml(err.message)}</span>`;
      showToast(err.message, 'error');
      ctx.rerender();
    }
  });

  host.querySelector('#btn-load-workspaces')?.addEventListener('click', () => fetchWorkspaces(ctx));

  host.querySelectorAll<HTMLElement>('[data-ws]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.ws) toggleWorkspace(btn.dataset.ws, ctx);
    });
  });

  host.querySelectorAll<HTMLElement>('[data-space]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.space) toggleSpace(btn.dataset.space, ctx);
    });
  });

  host.querySelectorAll<HTMLElement>('[data-copy-list]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.copyList || '';
      const ok = await copyToClipboard(id);
      showToast(ok ? `Copied List ID ${id}` : 'Copy failed.', ok ? 'success' : 'error');
    });
  });
}
