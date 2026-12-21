import type { TabId } from './types';

interface ViewSeoMeta {
  title: string;
  description: string;
}

const BRAND_NAME = 'Git-ClickUp Bridge';

const TAB_SEO: Record<TabId, ViewSeoMeta> = {
  dashboard: {
    title: `Dashboard — ${BRAND_NAME}`,
    description:
      'Monitor GitHub webhook deliveries, AI task analysis throughput, and ClickUp synchronization health in real time.',
  },
  repositories: {
    title: `Repositories — ${BRAND_NAME}`,
    description:
      'Connect GitHub repositories, configure branch filters, target ClickUp lists, and switch between Automatic and Review sync modes.',
  },
  review: {
    title: `Task Review Center — ${BRAND_NAME}`,
    description:
      'Review, edit, approve, or reject AI-generated ClickUp task proposals before syncing commits and pull requests.',
  },
  clickup: {
    title: `ClickUp Integration — ${BRAND_NAME}`,
    description:
      'Connect your ClickUp workspace, browse spaces and lists, and verify ClickUp API v2 credentials.',
  },
  logs: {
    title: `Activity & Sync Logs — ${BRAND_NAME}`,
    description:
      'Inspect GitHub webhook events, AI analysis decisions, ClickUp sync outcomes, and retry failed deliveries.',
  },
  settings: {
    title: `Settings — ${BRAND_NAME}`,
    description:
      'Manage linked GitHub accounts, AI provider configuration, security rules, and team roles in Git-ClickUp Bridge.',
  },
  donate: {
    title: `Donate & Support — ${BRAND_NAME}`,
    description:
      'Support the open-source Git-ClickUp Bridge project via GitHub Sponsors, Buy Me a Coffee, Ko-fi, PayPal, Stripe, or KHQR.',
  },
};

const SIGN_IN_SEO: ViewSeoMeta = {
  title: `${BRAND_NAME} — AI GitHub to ClickUp Task Automation`,
  description:
    'Turn GitHub commits, pull requests, and code diffs into structured ClickUp tasks automatically with AI analysis, secret redaction, and a Task Review Center.',
};

function setMetaContent(selector: string, content: string) {
  const el = document.querySelector<HTMLMetaElement>(selector);
  if (el) el.content = content;
}

export function updateDocumentSeo(view: TabId | 'signin', pendingCount = 0) {
  const meta = view === 'signin' ? SIGN_IN_SEO : TAB_SEO[view] || TAB_SEO.dashboard;
  const prefix = view === 'review' && pendingCount > 0 ? `(${pendingCount}) ` : '';
  document.title = `${prefix}${meta.title}`;
  setMetaContent('meta[name="description"]', meta.description);
}

export function syncThemeColorMeta(theme: 'dark' | 'light') {
  const color = theme === 'light' ? '#f6f8fc' : '#0b0f19';
  let tag = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  if (!tag) {
    tag = document.createElement('meta');
    tag.name = 'theme-color';
    document.head.appendChild(tag);
  }
  tag.content = color;
}
