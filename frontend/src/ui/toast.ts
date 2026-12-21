import { escapeHtml } from './format';

export type ToastKind = 'success' | 'error' | 'info';

let containerEl: HTMLElement | null = null;

function getContainer(): HTMLElement {
  if (containerEl && document.body.contains(containerEl)) return containerEl;
  containerEl = document.createElement('div');
  containerEl.className = 'toast-container';
  containerEl.setAttribute('aria-live', 'polite');
  document.body.appendChild(containerEl);
  return containerEl;
}

export function showToast(message: string, kind: ToastKind = 'info', durationMs = 4000) {
  const host = getContainer();
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.innerHTML = `<span style="flex:1">${escapeHtml(message)}</span>`;
  host.appendChild(el);

  const timer = window.setTimeout(() => el.remove(), durationMs);
  el.addEventListener('click', () => {
    window.clearTimeout(timer);
    el.remove();
  });
}
