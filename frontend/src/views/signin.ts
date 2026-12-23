import { API_BASE } from '../api';
import { state } from '../state';
import { escapeHtml } from '../ui/format';
import { icons } from '../ui/icons';

const SLOW_CONNECT_MS = 4000;

export interface SignInHandlers {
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

  if (!state.authConfig?.githubLoginEnabled) {
    return `
      <div class="banner banner-warning" style="text-align:left">
        GitHub sign-in isn't configured on the server yet. Ask an admin to set it up.
      </div>
    `;
  }

  return `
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

  root.querySelector<HTMLAnchorElement>('#link-signin-donate')?.addEventListener('click', (e) => {
    e.preventDefault();
    handlers.onOpenDonate();
  });
}
