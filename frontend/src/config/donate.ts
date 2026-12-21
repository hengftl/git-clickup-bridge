export interface DonateConfig {
  repoUrl: string;
  githubSponsorsUrl: string;
  buyMeACoffeeUrl: string;
  kofiUrl: string;
  paypalEmail: string;
  khqr: {
    imageUrl: string;
    bankName: string;
    accountName: string;
    accountUsd: string;
    accountKhr: string;
    note: string;
  };
}

function envStr(key: string, fallback = ''): string {
  const val = (import.meta.env as Record<string, string | undefined>)[key];
  return typeof val === 'string' && val.trim() ? val.trim() : fallback;
}

/**
 * Donation & sponsorship endpoints.
 * Override any field via Vercel / Docker build-time env vars (VITE_DONATE_*)
 * or edit the fallback defaults directly below.
 */
export const DONATE_CONFIG: DonateConfig = {
  repoUrl: 'https://github.com/hengftl/git-clickup-bridge',
  githubSponsorsUrl: envStr('VITE_DONATE_GITHUB_SPONSORS_URL', 'https://github.com/sponsors/hengftl'),
  buyMeACoffeeUrl: envStr('VITE_DONATE_BMC_URL', 'https://buymeacoffee.com/hengloem'),
  kofiUrl: envStr('VITE_DONATE_KOFI_URL', 'https://ko-fi.com/hengloem'),
  paypalEmail: envStr('VITE_DONATE_PAYPAL_EMAIL', 'hengloem.pnc@gmail.com'),
  khqr: {
    imageUrl: envStr('VITE_DONATE_KHQR_IMAGE', '/loem-heng-khqr.webp'),
    bankName: envStr('VITE_DONATE_BANK_NAME', 'KHQR · Bakong (USD)'),
    accountName: envStr('VITE_DONATE_BANK_ACCOUNT_NAME', 'Loem Heng'),
    accountUsd: envStr('VITE_DONATE_BANK_ACCOUNT_USD', '000 336 414'),
    accountKhr: envStr('VITE_DONATE_BANK_ACCOUNT_KHR', '003 380 856'),
    note: envStr('VITE_DONATE_BANK_NOTE', 'Scan with ABA Mobile, Bakong, or any KHQR-supported banking app (USD).'),
  },
};
