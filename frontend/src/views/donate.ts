import { DONATE_CONFIG } from '../config/donate';
import { syncThemeColorMeta } from '../seo';
import { copyToClipboard, escapeHtml, sanitizeExternalUrl } from '../ui/format';
import { icons } from '../ui/icons';
import { showToast } from '../ui/toast';

function renderExternalAction(url: string, label: string, variantClass: string, iconHtml: string): string {
  const safe = sanitizeExternalUrl(url);
  if (safe !== '#') {
    return `
      <a href="${safe}" target="_blank" rel="noopener noreferrer" class="btn ${variantClass}">
        ${iconHtml} ${escapeHtml(label)} ${icons.external}
      </a>
    `;
  }
  return `
    <span class="btn btn-secondary donate-btn-disabled" aria-disabled="true" title="Link not configured yet">
      ${iconHtml} ${escapeHtml(label)} (Coming soon)
    </span>
  `;
}

function renderAccountRow(label: string, value: string): string {
  if (!value) return '';
  return `
    <div class="kv-row">
      <div style="min-width:0">
        <div class="item-meta">${escapeHtml(label)}</div>
        <div class="mono" style="font-size:13px;font-weight:700;word-break:break-all">${escapeHtml(value)}</div>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" data-copy-text="${escapeHtml(value)}" data-copy-label="${escapeHtml(label)}">
        ${icons.copy} Copy
      </button>
    </div>
  `;
}

function buildDonateContentHtml(): string {
  const cfg = DONATE_CONFIG;
  const sponsorsUrl = sanitizeExternalUrl(cfg.githubSponsorsUrl);
  const repoUrl = sanitizeExternalUrl(cfg.repoUrl);
  const hasBmcOrKofi = Boolean(cfg.buyMeACoffeeUrl || cfg.kofiUrl);
  const hasPaypalOrStripe = Boolean(cfg.paypalUrl || cfg.stripeUrl);
  const hasBankAccounts = Boolean(cfg.khqr.accountName || cfg.khqr.accountUsd || cfg.khqr.accountKhr);

  return `
    <div class="stack donate-wrap">
      <!-- Hero -->
      <section class="card donate-hero">
        <div class="donate-hero-top">
          <span class="badge donate-heart-badge">${icons.heart} 100% Free &amp; Open Source</span>
          <h2 class="donate-hero-title">Support Git-ClickUp Bridge</h2>
          <p class="donate-hero-sub">
            GCB is built and maintained independently under the MIT license so developers can spend more time
            shipping code and less time logging tasks manually. Your donation directly helps cover hosting,
            testing infrastructure, and ongoing open-source development.
          </p>
          <div class="row" style="margin-top:16px;gap:10px">
            ${
              sponsorsUrl !== '#'
                ? `<a href="${sponsorsUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-lg">
                    ${icons.heart} Sponsor on GitHub ${icons.external}
                  </a>`
                : ''
            }
            <a href="${repoUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-lg">
              ${icons.star} Star on GitHub ${icons.external}
            </a>
          </div>
        </div>
      </section>

      <!-- What your support funds -->
      <section class="donate-impact-grid" aria-label="What donations support">
        <div class="card donate-impact-card">
          <div class="donate-tier-amount">$5</div>
          <div class="item-title">Fuel a Coding Session</div>
          <p class="item-meta" style="margin:6px 0 0;line-height:1.5">
            Buy the maintainer a coffee and help keep bug fixes, dependency upgrades, and security patches shipping fast.
          </p>
        </div>
        <div class="card donate-impact-card">
          <div class="donate-tier-amount">$15</div>
          <div class="item-title">Keep Cloud Services Warm</div>
          <p class="item-meta" style="margin:6px 0 0;line-height:1.5">
            Helps cover demo backend uptime, PostgreSQL database hosting, webhook testing, and CI verification runs.
          </p>
        </div>
        <div class="card donate-impact-card">
          <div class="donate-tier-amount">$50+</div>
          <div class="item-title">Team &amp; Feature Sponsor</div>
          <p class="item-meta" style="margin:6px 0 0;line-height:1.5">
            Accelerates new integrations, deeper AI diff workflows, and priority improvements for teams using GCB daily.
          </p>
        </div>
      </section>

      <!-- Donation Methods -->
      <div class="grid-2">
        <!-- 1. GitHub Sponsors -->
        <section class="card donate-method-card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${icons.github} GitHub Sponsors</h3>
              <p class="card-sub">Monthly or one-time sponsorship directly on GitHub with 0% platform fee.</p>
            </div>
            <span class="badge badge-brand">Recommended</span>
          </div>
          <p class="donate-method-desc">
            Best option for individuals and engineering teams who want transparent receipts, a sponsor badge on
            GitHub, and recurring or one-time backing.
          </p>
          <div class="donate-method-actions">
            ${renderExternalAction(cfg.githubSponsorsUrl, 'Sponsor on GitHub', 'btn-github', icons.heart)}
          </div>
        </section>

        <!-- 2. Buy Me a Coffee / Ko-fi -->
        <section class="card donate-method-card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${icons.coffee} Buy Me a Coffee / Ko-fi</h3>
              <p class="card-sub">Quick, friendly one-time tips—no account required.</p>
            </div>
            <span class="badge">One-time</span>
          </div>
          <p class="donate-method-desc">
            Leave a quick note and buy a cup of coffee to say thanks when GCB saves your team hours of manual
            ClickUp updates.
          </p>
          <div class="donate-method-actions">
            ${
              hasBmcOrKofi
                ? [
                    cfg.buyMeACoffeeUrl
                      ? renderExternalAction(cfg.buyMeACoffeeUrl, 'Buy Me a Coffee', 'btn-primary', icons.coffee)
                      : '',
                    cfg.kofiUrl ? renderExternalAction(cfg.kofiUrl, 'Support on Ko-fi', 'btn-secondary', icons.heart) : '',
                  ].join('')
                : `${renderExternalAction('', 'Buy Me a Coffee', 'btn-secondary', icons.coffee)}
                   ${renderExternalAction('', 'Ko-fi', 'btn-secondary', icons.heart)}`
            }
          </div>
          ${
            !hasBmcOrKofi
              ? `<p class="field-hint" style="margin:10px 0 0">Set <code>VITE_DONATE_BMC_URL</code> or <code>VITE_DONATE_KOFI_URL</code> to enable these links.</p>`
              : ''
          }
        </section>

        <!-- 3. PayPal / Stripe -->
        <section class="card donate-method-card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${icons.creditCard} PayPal / Stripe</h3>
              <p class="card-sub">Instant card, Apple Pay, Google Pay, or PayPal checkout.</p>
            </div>
            <span class="badge">Card &amp; Wallet</span>
          </div>
          <p class="donate-method-desc">
            Convenient for international supporters and company expense cards that prefer direct PayPal or Stripe
            payment links.
          </p>
          <div class="donate-method-actions">
            ${
              hasPaypalOrStripe
                ? [
                    cfg.paypalUrl ? renderExternalAction(cfg.paypalUrl, 'Donate with PayPal', 'btn-primary', icons.creditCard) : '',
                    cfg.stripeUrl ? renderExternalAction(cfg.stripeUrl, 'Pay with Stripe', 'btn-secondary', icons.creditCard) : '',
                  ].join('')
                : `${renderExternalAction('', 'PayPal', 'btn-secondary', icons.creditCard)}
                   ${renderExternalAction('', 'Stripe', 'btn-secondary', icons.creditCard)}`
            }
          </div>
          ${
            !hasPaypalOrStripe
              ? `<p class="field-hint" style="margin:10px 0 0">Set <code>VITE_DONATE_PAYPAL_URL</code> or <code>VITE_DONATE_STRIPE_URL</code> to enable direct checkout.</p>`
              : ''
          }
        </section>

        <!-- 4. Bank / KHQR (ABA · Bakong) -->
        <section class="card donate-method-card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${icons.qrCode} ${escapeHtml(cfg.khqr.bankName)}</h3>
              <p class="card-sub">Zero-fee local transfer via KHQR / Bakong or ABA Mobile.</p>
            </div>
            <span class="badge badge-success">KHQR</span>
          </div>

          <div class="donate-khqr-layout">
            <div class="donate-qr-frame" id="donate-qr-frame">
              <img
                id="donate-khqr-img"
                src="${escapeHtml(cfg.khqr.imageUrl)}"
                alt="${escapeHtml(cfg.khqr.bankName)} QR code"
                class="donate-qr-img"
                loading="lazy"
              />
              <div id="donate-qr-placeholder" class="donate-qr-placeholder hidden">
                ${icons.qrCode}
                <strong>KHQR Image</strong>
                <span>Add <code>frontend/public/donate-khqr.png</code></span>
              </div>
            </div>

            <div class="stack-sm" style="flex:1;min-width:0">
              <p class="donate-method-desc" style="margin:0">${escapeHtml(cfg.khqr.note)}</p>
              ${
                hasBankAccounts
                  ? [
                      cfg.khqr.accountName
                        ? `<div class="kv-row"><div><div class="item-meta">Account Name</div><div style="font-size:13px;font-weight:700">${escapeHtml(cfg.khqr.accountName)}</div></div></div>`
                        : '',
                      renderAccountRow('Account (USD)', cfg.khqr.accountUsd),
                      renderAccountRow('Account (KHR)', cfg.khqr.accountKhr),
                    ].join('')
                  : `<p class="field-hint" style="margin:0">
                      Configure <code>VITE_DONATE_BANK_ACCOUNT_NAME</code> and <code>VITE_DONATE_BANK_ACCOUNT_USD</code>
                      (or drop <code>donate-khqr.png</code> in <code>frontend/public/</code>) to display your QR &amp; bank details.
                    </p>`
              }
            </div>
          </div>
        </section>
      </div>

      <!-- Non-monetary support -->
      <section class="card">
        <div class="card-header" style="margin-bottom:8px">
          <div>
            <h3 class="card-title">${icons.sparkles} Other Ways to Support</h3>
            <p class="card-sub">Not able to donate right now? You can still make a huge difference for free.</p>
          </div>
        </div>
        <div class="row" style="gap:10px;flex-wrap:wrap">
          <a href="${repoUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">
            ${icons.star} Star on GitHub ${icons.external}
          </a>
          <a href="${repoUrl}/issues" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">
            ${icons.github} Report Bugs &amp; Ideas ${icons.external}
          </a>
          <button type="button" id="btn-share-gcb" class="btn btn-secondary">
            ${icons.copy} Copy Project Link
          </button>
        </div>
      </section>
    </div>
  `;
}

function bindDonateEvents(root: HTMLElement) {
  const qrImg = root.querySelector<HTMLImageElement>('#donate-khqr-img');
  const qrPlaceholder = root.querySelector<HTMLElement>('#donate-qr-placeholder');
  if (qrImg && qrPlaceholder) {
    const showFallback = () => {
      qrImg.classList.add('hidden');
      qrPlaceholder.classList.remove('hidden');
    };
    qrImg.addEventListener('error', showFallback);
    if (qrImg.complete && qrImg.naturalWidth === 0) {
      showFallback();
    }
  }

  root.querySelectorAll<HTMLButtonElement>('[data-copy-text]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const value = btn.dataset.copyText || '';
      const label = btn.dataset.copyLabel || 'Value';
      if (!value) return;
      const ok = await copyToClipboard(value);
      showToast(ok ? `${label} copied to clipboard.` : 'Could not copy automatically.', ok ? 'success' : 'error');
    });
  });

  root.querySelector<HTMLButtonElement>('#btn-share-gcb')?.addEventListener('click', async () => {
    const shareUrl = `${window.location.origin}/`;
    const ok = await copyToClipboard(shareUrl);
    showToast(ok ? 'Project link copied — thank you for sharing!' : 'Could not copy link.', ok ? 'success' : 'info');
  });
}

export function renderDonateView(host: HTMLElement) {
  host.innerHTML = buildDonateContentHtml();
  bindDonateEvents(host);
}

export function renderPublicDonatePage(
  root: HTMLElement,
  opts: { isAuthenticated: boolean; onBack: () => void },
) {
  const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  syncThemeColorMeta(theme);

  root.innerHTML = `
    <div class="public-page">
      <header class="public-header">
        <div class="public-header-inner">
          <a href="/" id="btn-public-home" class="public-brand">
            ${icons.brand}
            <div>
              <div class="brand-title">Git-ClickUp Bridge</div>
              <div class="brand-sub">Code more. Manage less.</div>
            </div>
          </a>
          <div class="topbar-actions">
            <button type="button" id="btn-public-theme" class="btn btn-secondary btn-icon" title="${theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}" aria-label="Toggle theme">
              ${theme === 'dark' ? icons.sun : icons.moon}
            </button>
            <button type="button" id="btn-public-back" class="btn btn-primary">
              ${icons.arrowLeft} ${opts.isAuthenticated ? 'Back to Dashboard' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main class="public-main">
        ${buildDonateContentHtml()}
      </main>

      <footer class="public-footer">
        <span>Git-ClickUp Bridge · MIT Open Source</span>
        <span>·</span>
        <a href="${sanitizeExternalUrl(DONATE_CONFIG.repoUrl)}" target="_blank" rel="noopener noreferrer">GitHub Repository</a>
      </footer>
    </div>
  `;

  bindDonateEvents(root);

  root.querySelector<HTMLElement>('#btn-public-home')?.addEventListener('click', (e) => {
    e.preventDefault();
    opts.onBack();
  });
  root.querySelector<HTMLElement>('#btn-public-back')?.addEventListener('click', () => {
    opts.onBack();
  });
  root.querySelector<HTMLButtonElement>('#btn-public-theme')?.addEventListener('click', (e) => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    syncThemeColorMeta(next);
    try {
      localStorage.setItem('gcb_theme', next);
    } catch {
      // Ignore storage errors
    }
    const btn = e.currentTarget as HTMLButtonElement;
    btn.innerHTML = next === 'dark' ? icons.sun : icons.moon;
    btn.title = next === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  });
}
