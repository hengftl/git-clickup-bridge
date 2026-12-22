import { state } from '../state';
import type { Repository } from '../types';
import { copyToClipboard, escapeHtml, relativeTime } from '../ui/format';
import { icons } from '../ui/icons';
import { openModal } from '../ui/modal';
import { showToast } from '../ui/toast';

/** Where GitHub should deliver: the server's own answer, else this dashboard's /api proxy. */
function webhookEndpoint(): string {
  return state.settings?.github?.webhookUrl || `${window.location.origin}/api/webhooks/github`;
}

/** A random 256-bit secret, in hex. */
export function generateWebhookSecret(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
}

function copyRow(label: string, value: string, id: string): string {
  return `
    <div class="field">
      <label class="field-label" for="${id}">${escapeHtml(label)}</label>
      <div class="row" style="flex-wrap:nowrap">
        <input id="${id}" class="input mono" value="${escapeHtml(value)}" readonly />
        <button type="button" class="btn btn-secondary btn-sm" data-copy-from="${id}" aria-label="Copy ${escapeHtml(label)}">${icons.copy} Copy</button>
      </div>
    </div>
  `;
}

function wireCopyButtons(modal: HTMLElement) {
  modal.querySelectorAll<HTMLElement>('[data-copy-from]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const source = modal.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${btn.dataset.copyFrom}`);
      const ok = await copyToClipboard(source?.value || '');
      showToast(ok ? 'Copied to clipboard.' : 'Could not copy.', ok ? 'success' : 'error');
    });
  });
}

/** Shown right after a manual registration: exactly what to enter on GitHub. */
export function openGitHubWebhookModal(fullName: string, secret: string) {
  openModal({
    title: 'Now add the webhook on GitHub',
    cancelLabel: 'Done',
    bodyHtml: `
      <p class="card-sub" style="margin:0 0 12px">
        ${escapeHtml(fullName)} is registered. An admin of the repository on GitHub must add a webhook with these values:
      </p>
      ${copyRow('Payload URL', webhookEndpoint(), 'hook-url')}
      ${
        secret
          ? `${copyRow('Secret', secret, 'hook-secret')}
             <div class="banner banner-warning" style="margin-bottom:12px"><span>Copy the secret now. GCB won't show it again.</span></div>`
          : `<p class="field-hint" style="margin:0 0 12px">Secret: the server's GITHUB_WEBHOOK_SECRET value. Ask whoever manages the server.</p>`
      }
      <ul class="card-sub" style="margin:0 0 12px;padding-left:18px;line-height:1.8">
        <li>Content type: <strong>application/json</strong></li>
        <li>SSL verification: <strong>enabled</strong></li>
        <li>Events: “Let me select individual events” → <strong>Pushes</strong> and <strong>Pull requests</strong></li>
      </ul>
      <a class="btn btn-github btn-sm" href="https://github.com/${escapeHtml(fullName)}/settings/hooks/new" target="_blank" rel="noopener">
        ${icons.external} Open GitHub webhook settings
      </a>
    `,
    onMount: wireCopyButtons,
  });
}

/** For developers who aren't an admin of the repository: a message to send to someone who is. */
export function openNeedsAdminModal(fullName: string) {
  const message = [
    `Hi! Could you connect ${fullName} to Git ClickUp Bridge? It needs a GitHub admin of the repository.`,
    '',
    `1. Open ${window.location.origin} and sign in with GitHub.`,
    '2. Go to Settings > My GitHub Accounts and click "Grant repo access".',
    `3. Go to Repositories > Add from GitHub and click "Add" next to ${fullName}.`,
    '',
    'The webhook is created automatically, so there is nothing to set up on GitHub.',
  ].join('\n');

  openModal({
    title: `${fullName} needs a GitHub admin`,
    cancelLabel: 'Close',
    bodyHtml: `
      <p class="card-sub" style="margin:0 0 12px">
        GitHub only lets repository admins create webhooks. Send this message to an admin of the repository:
      </p>
      <div class="field">
        <textarea id="needs-admin-message" class="input" rows="9" readonly aria-label="Message for the repository admin">${escapeHtml(message)}</textarea>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-copy-from="needs-admin-message">${icons.copy} Copy message</button>
      <p class="field-hint" style="margin:12px 0 0">
        Whoever adds the repository manages its rules in GCB. GCB admins can change them too.
      </p>
    `,
    onMount: wireCopyButtons,
  });
}

/** Delivery status line on a repository card. */
export function lastWebhookLabel(repo: Repository): string {
  return repo.lastWebhookAt ? `Last webhook received ${relativeTime(repo.lastWebhookAt)}` : 'No webhook received yet';
}
