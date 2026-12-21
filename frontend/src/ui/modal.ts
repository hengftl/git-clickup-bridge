import { escapeHtml } from './format';
import { icons } from './icons';

export interface ModalOptions {
  title: string;
  bodyHtml: string;
  submitLabel?: string;
  submitVariant?: 'primary' | 'danger';
  cancelLabel?: string;
  onMount?: (modalEl: HTMLElement) => void;
  onSubmit?: (formData: FormData, modalEl: HTMLElement) => Promise<boolean | void> | boolean | void;
}

let activeBackdrop: HTMLElement | null = null;

export function closeModal() {
  if (activeBackdrop) {
    activeBackdrop.remove();
    activeBackdrop = null;
  }
}

export function openModal(opts: ModalOptions) {
  closeModal();

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  const btnCls = opts.submitVariant === 'danger' ? 'btn-danger' : 'btn-primary';
  backdrop.innerHTML = `
    <div class="modal">
      <div class="modal-header">
        <h3 class="modal-title">${escapeHtml(opts.title)}</h3>
        <button type="button" class="btn btn-ghost btn-icon-sm" data-modal-close aria-label="Close">
          ${icons.close}
        </button>
      </div>
      <form class="modal-form">
        <div class="modal-body">${opts.bodyHtml}</div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-modal-close>
            ${escapeHtml(opts.cancelLabel || 'Cancel')}
          </button>
          ${opts.submitLabel ? `<button type="submit" class="btn ${btnCls}" data-modal-submit>${escapeHtml(opts.submitLabel)}</button>` : ''}
        </div>
      </form>
    </div>
  `;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      document.removeEventListener('keydown', onKeyDown);
      closeModal();
    }
  };
  document.addEventListener('keydown', onKeyDown);

  const cleanupClose = () => {
    document.removeEventListener('keydown', onKeyDown);
    closeModal();
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) cleanupClose();
  });
  backdrop.querySelectorAll('[data-modal-close]').forEach((el) => {
    el.addEventListener('click', cleanupClose);
  });

  const form = backdrop.querySelector<HTMLFormElement>('.modal-form');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!opts.onSubmit) {
      cleanupClose();
      return;
    }
    const submitBtn = backdrop.querySelector<HTMLButtonElement>('[data-modal-submit]');
    const prevText = submitBtn?.textContent || '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving…';
    }
    try {
      const keepOpen = (await opts.onSubmit(new FormData(form), backdrop)) === false;
      if (!keepOpen) cleanupClose();
    } finally {
      if (submitBtn && document.body.contains(submitBtn)) {
        submitBtn.disabled = false;
        submitBtn.textContent = prevText;
      }
    }
  });

  document.body.appendChild(backdrop);
  activeBackdrop = backdrop;
  opts.onMount?.(backdrop);

  const firstInput = backdrop.querySelector<HTMLElement>('input:not([type="hidden"]), textarea, select');
  firstInput?.focus();
}

export function confirmDialog(opts: {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: boolean) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    openModal({
      title: opts.title,
      bodyHtml: `<p style="margin:0;color:var(--text-secondary);font-size:13px;line-height:1.6">${escapeHtml(opts.message)}</p>`,
      submitLabel: opts.confirmLabel || 'Confirm',
      submitVariant: opts.danger ? 'danger' : 'primary',
      onSubmit: () => {
        finish(true);
      },
    });

    // Resolve false if cancelled/closed
    const observer = new MutationObserver(() => {
      if (!activeBackdrop) {
        observer.disconnect();
        finish(false);
      }
    });
    observer.observe(document.body, { childList: true });
  });
}
