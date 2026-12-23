import { API_BASE } from '../api';
import { state } from '../state';
import { escapeHtml } from '../ui/format';
import { icons } from '../ui/icons';

const SLOW_CONNECT_MS = 4000;

export interface SignInHandlers {
  /** Checks an admin API token and signs in with it. Resolves to an error message, or null on success. */
  onTokenUnlock: (token: string) => Promise<string | null>;
  onRetry: () => void;
  onOpenDonate: () => void;
}

function brandHeader(): string {
  return `
    <div class="auth-brand">
      <div class="auth-logo">${icons.brand}</div>
      <div>
        <h1 class="auth-title">Git-ClickUp Bridge</h1>
        <p class="card-sub" style="margin-top:4px">Turn GitHub commits into ClickUp tasks automatically.</p>
      </div>
    </div>
  `;
}

/** Shown while the first requests run, so a sleeping server doesn't mean a blank page. */
export function renderConnecting(root: HTMLElement) {
  root.innerHTML = `
    <main class="auth-page">
      <div class="auth-card">
        ${brandHeader()}
        <div class="auth-status" role="status">
          <span class="spinner" aria-hidden="true"></span>
          <span data-connect-text>Connecting…</span>
        </div>
      </div>
    </main>
  `;

  const text = root.querySelector<HTMLElement>('[data-connect-text]');
  window.setTimeout(() => {
    if (text?.isConnected) text.textContent = 'Waking up the server…';
  }, SLOW_CONNECT_MS);
}

function renderSignInOptions(): string {
  if (state.authStatus === 'unreachable') {
    return `
      <div class="banner banner-danger" role="alert" style="text-align:left">
        Can't reach the server. It may still be starting up, or your connection may be down.
      </div>
      <button type="button" id="btn-auth-retry" class="btn btn-lg btn-primary" style="width:100%">Try again</button>
    `;
  }

  const github = state.authConfig?.githubLoginEnabled
    ? `
      <div class="stack-sm">
        <a href="${API_BASE}/auth/github" data-github-auth class="btn btn-lg btn-github" style="width:100%">
          ${icons.github} <span data-github-label>Continue with GitHub</span>
        </a>
        <p class="field-hint" style="margin:4px 0 0;line-height:1.5">
          No extra password. New here? Your account is created the first time you sign in, as a <strong>Developer</strong>.
        </p>
        <p class="field-hint" style="margin:0">
          <a href="${API_BASE}/auth/github?intent=register" data-github-auth class="auth-link"><span data-github-label>Use a different GitHub account</span></a>
        </p>
      </div>
    `
    : `
      <div class="banner banner-warning" style="text-align:left">
        GitHub sign-in isn't configured on the server yet. An admin can unlock with the API token below.
      </div>
    `;

  return `
    ${github}
    <details style="text-align:left">
      <summary style="cursor:pointer;font-size:12px;color:var(--text-secondary);user-select:none">
        Use an admin API token instead
      </summary>
      <form id="signin-token-form" style="margin-top:10px">
        <label class="field-label" for="signin-api-token">Admin API token</label>
        <div class="row" style="margin-top:6px;flex-wrap:nowrap">
          <input id="signin-api-token" class="input" type="password" placeholder="API_AUTH_TOKEN" autocomplete="off" required aria-describedby="signin-token-error" />
          <button type="submit" class="btn btn-primary">Unlock</button>
        </div>
        <p id="signin-token-error" class="auth-field-error" role="alert"></p>
      </form>
    </details>
  `;
}

function setGithubLinksBusy(clicked: HTMLAnchorElement | null) {
  document.querySelectorAll<HTMLAnchorElement>('[data-github-auth]').forEach((link) => {
    const label = link.querySelector<HTMLElement>('[data-github-label]');
    if (clicked) {
      link.setAttribute('aria-disabled', 'true');
      if (label && link === clicked) {
        label.dataset.idleText = label.textContent || '';
        label.textContent = 'Redirecting to GitHub…';
      }
    } else {
      link.removeAttribute('aria-disabled');
      if (label?.dataset.idleText) label.textContent = label.dataset.idleText;
    }
  });
}

// Coming back from GitHub with the Back button can restore the page as it was left
window.addEventListener('pageshow', (e) => {
  if (e.persisted) setGithubLinksBusy(null);
});

export function renderSignIn(root: HTMLElement, handlers: SignInHandlers) {
  root.innerHTML = `
    <main class="auth-page">
      <div class="auth-card">
        ${brandHeader()}
        ${
          state.authErrorMessage
            ? `<div class="banner banner-danger" role="alert" style="text-align:left">${escapeHtml(state.authErrorMessage)}</div>`
            : ''
        }
        ${renderSignInOptions()}
        <div style="border-top:1px solid var(--border);padding-top:12px">
          <a href="/donate" id="link-signin-donate" class="signin-donate-link">
            ${icons.heart} Donate to support GCB
          </a>
        </div>
      </div>
    </main>
  `;

  root.querySelector('#btn-auth-retry')?.addEventListener('click', () => handlers.onRetry());

  root.querySelectorAll<HTMLAnchorElement>('[data-github-auth]').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (link.getAttribute('aria-disabled') === 'true') {
        e.preventDefault();
        return;
      }
      // Opening in a new tab leaves this page usable
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      setGithubLinksBusy(link);
    });
  });

  const form = root.querySelector<HTMLFormElement>('#signin-token-form');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = form.querySelector<HTMLInputElement>('#signin-api-token');
    const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    const errorEl = form.querySelector<HTMLElement>('#signin-token-error');
    if (!input || !button || !errorEl || button.disabled) return;

    errorEl.textContent = '';
    input.removeAttribute('aria-invalid');
    const token = input.value.trim();
    if (!token) {
      errorEl.textContent = 'Enter the admin API token.';
      input.focus();
      return;
    }

    button.disabled = true;
    button.textContent = 'Checking…';
    const error = await handlers.onTokenUnlock(token);
    if (!error) return;

    button.disabled = false;
    button.textContent = 'Unlock';
    errorEl.textContent = error;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    input.select();
  });

  root.querySelector<HTMLAnchorElement>('#link-signin-donate')?.addEventListener('click', (e) => {
    e.preventDefault();
    handlers.onOpenDonate();
  });
}
