import { API_BASE, setStoredApiToken } from '../api';
import { state } from '../state';
import { escapeHtml } from '../ui/format';
import { icons } from '../ui/icons';

export function renderSignIn(
  root: HTMLElement,
  onTokenUnlock: () => Promise<void>,
  onOpenDonate?: () => void,
) {
  const githubEnabled = state.authConfig?.githubLoginEnabled;

  root.innerHTML = `
    <div class="auth-page">
      <div class="auth-card">
        <div style="display:flex;flex-direction:column;align-items:center;gap:10px">
          <div style="width:52px;height:52px">${icons.brand.replace('class="brand-mark"', 'style="width:52px;height:52px"')}</div>
          <div>
            <h1 style="margin:0;font-size:19px;font-weight:800;letter-spacing:-0.02em">Git-ClickUp Bridge</h1>
            <p class="card-sub" style="margin-top:4px">Sign in to manage commits, tasks, and review queues.</p>
          </div>
        </div>

        ${
          state.authErrorMessage
            ? `<div class="banner banner-danger" style="text-align:left">${escapeHtml(state.authErrorMessage)}</div>`
            : ''
        }

        ${
          githubEnabled
            ? `
          <div class="stack-sm">
            <a href="${API_BASE}/auth/github" class="btn btn-lg btn-github" style="width:100%">
              ${icons.github} Sign in with GitHub
            </a>
            <div class="divider-text">New to GCB?</div>
            <a href="${API_BASE}/auth/github?intent=register" class="btn btn-lg btn-primary" style="width:100%">
              ${icons.github} Create an account with GitHub
            </a>
            <p class="field-hint" style="margin:4px 0 0;line-height:1.5">
              Uses your GitHub identity—no extra password. New members join as <strong>Developer</strong> and can link multiple GitHub accounts later.
            </p>
            <p class="field-hint" style="margin:0">
              No GitHub account? <a href="https://github.com/signup" target="_blank" rel="noopener" style="color:var(--brand-text);text-decoration:underline">Sign up on GitHub</a>.
            </p>
          </div>
        `
            : `
          <div class="banner banner-warning" style="text-align:left">
            GitHub sign-in isn't configured on the server yet. An admin can unlock with the API token below.
          </div>
        `
        }

        <details style="text-align:left">
          <summary style="cursor:pointer;font-size:12px;color:var(--text-secondary);user-select:none">
            Use an admin API token instead
          </summary>
          <form id="signin-token-form" class="row" style="margin-top:10px;flex-wrap:nowrap">
            <input id="banner-api-token" class="input" type="password" placeholder="API_AUTH_TOKEN" autocomplete="off" />
            <button type="submit" class="btn btn-primary">Unlock</button>
          </form>
        </details>

        <div style="border-top:1px solid var(--border);padding-top:12px">
          <a href="/donate" id="link-signin-donate" class="signin-donate-link">
            ${icons.heart} Support this open-source project · Donate
          </a>
        </div>
      </div>
    </div>
  `;

  root.querySelector<HTMLFormElement>('#signin-token-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = root.querySelector<HTMLInputElement>('#banner-api-token');
    setStoredApiToken(input?.value.trim() || '');
    await onTokenUnlock();
  });

  root.querySelector<HTMLAnchorElement>('#link-signin-donate')?.addEventListener('click', (e) => {
    if (!onOpenDonate) return;
    e.preventDefault();
    onOpenDonate();
  });
}
