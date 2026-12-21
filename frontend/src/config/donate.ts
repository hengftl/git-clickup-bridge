export interface DonateConfig {
  repoUrl: string;
  githubSponsorsUrl: string;
  buyMeACoffeeUrl: string;
  kofiUrl: string;
  paypalUrl: string;
  stripeUrl: string;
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
  buyMeACoffeeUrl: envStr('VITE_DONATE_BMC_URL', ''),
  kofiUrl: envStr('VITE_DONATE_KOFI_URL', ''),
  paypalUrl: envStr('VITE_DONATE_PAYPAL_URL', ''),
  stripeUrl: envStr('VITE_DONATE_STRIPE_URL', ''),
  khqr: {
    imageUrl: envStr('VITE_DONATE_KHQR_IMAGE', '/donate-khqr.png'),
    bankName: envStr('VITE_DONATE_BANK_NAME', 'ABA Bank · KHQR (Bakong)'),
    accountName: envStr('VITE_DONATE_BANK_ACCOUNT_NAME', ''),
    accountUsd: envStr('VITE_DONATE_BANK_ACCOUNT_USD', ''),
    accountKhr: envStr('VITE_DONATE_BANK_ACCOUNT_KHR', ''),
    note: envStr('VITE_DONATE_BANK_NOTE', 'Scan with ABA Mobile or any KHQR / Bakong-supported banking app.'),
  },
};
