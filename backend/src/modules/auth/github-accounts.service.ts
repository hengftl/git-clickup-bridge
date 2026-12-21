import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { GitHubAccount } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { decryptSecret, encryptSecret } from '../../common/security/crypto.util';
import { GitHubOAuthService } from './github-oauth.service';

export interface GitHubRepoSummary {
  githubRepoId: string;
  fullName: string;
  private: boolean;
  description: string | null;
  htmlUrl: string;
  pushedAt: string | null;
  defaultBranch: string;
  /** The account can create webhooks on it (admin permission) */
  canConnect: boolean;
  /** Already in GCB */
  registeredRepositoryId: string | null;
}

const GITHUB_API = 'https://api.github.com';
const MAX_REPO_PAGES = 3; // 300 repositories, most recently pushed first

export class GitHubApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Where GitHub should deliver webhooks: WEBHOOK_BASE_URL, else Render's own public URL
 * (RENDER_EXTERNAL_URL, set automatically on Render), else the dashboard URL (its /api proxy).
 */
export function webhookUrl(fallbackBaseUrl: string): string {
  const base = (
    process.env.WEBHOOK_BASE_URL?.trim() ||
    process.env.RENDER_EXTERNAL_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    fallbackBaseUrl
  ).replace(/\/+$/, '');
  return `${base}/api/webhooks/github`;
}

/**
 * GitHub accounts linked to a GCB user, and the repositories they can connect to GCB.
 */
@Injectable()
export class GitHubAccountsService {
  private readonly logger = new Logger(GitHubAccountsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly oauth: GitHubOAuthService,
  ) {}

  async listForUser(userId: string) {
    const [user, accounts] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { githubId: true } }),
      this.prisma.gitHubAccount.findMany({
        where: { userId },
        include: { _count: { select: { repositories: true } } },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    return accounts.map((a) => ({
      id: a.id,
      login: a.login,
      name: a.name,
      avatarUrl: a.avatarUrl,
      isPrimary: a.githubId === user?.githubId,
      hasRepoAccess: Boolean(a.encryptedToken),
      repositoryCount: a._count.repositories,
      linkedAt: a.createdAt,
    }));
  }

  /** The account, if it belongs to the user. */
  async getOwnAccount(userId: string, accountId: string): Promise<GitHubAccount> {
    const account = await this.prisma.gitHubAccount.findUnique({ where: { id: accountId } });
    if (!account || account.userId !== userId) {
      throw new NotFoundException('GitHub account not found among your linked accounts.');
    }
    return account;
  }

  /**
   * Unlink an account. The primary account (the one the user registered with) stays: it is
   * how GCB recognizes the user. Its repository access can still be removed.
   */
  async unlink(userId: string, accountId: string) {
    const account = await this.getOwnAccount(userId, accountId);
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { githubId: true } });
    if (user?.githubId === account.githubId) {
      throw new BadRequestException(
        `${account.login} is your primary account and can't be unlinked. You can remove its repository access instead.`,
      );
    }
    await this.revokeStoredToken(account);
    await this.prisma.gitHubAccount.delete({ where: { id: account.id } });
    return { status: 'unlinked', login: account.login };
  }

  /** Forget (and revoke) an account's repository-access token, keeping the account linked. */
  async removeRepoAccess(userId: string, accountId: string) {
    const account = await this.getOwnAccount(userId, accountId);
    await this.revokeStoredToken(account);
    await this.prisma.gitHubAccount.update({
      where: { id: account.id },
      data: { encryptedToken: null, tokenScopes: null },
    });
    return { status: 'repo_access_removed', login: account.login };
  }

  private async revokeStoredToken(account: GitHubAccount) {
    const token = this.tryDecrypt(account);
    if (token) await this.oauth.revokeToken(token);
  }

  private tryDecrypt(account: Pick<GitHubAccount, 'encryptedToken' | 'login'>): string | null {
    if (!account.encryptedToken) return null;
    try {
      return decryptSecret(account.encryptedToken);
    } catch {
      this.logger.warn(`Stored token for ${account.login} can't be decrypted (ENCRYPTION_KEY changed?).`);
      return null;
    }
  }

  private requireToken(account: GitHubAccount): string {
    const token = this.tryDecrypt(account);
    if (!token) {
      throw new BadRequestException(
        `GCB has no repository access for ${account.login}. Click "Grant repo access" for this account first.`,
      );
    }
    return token;
  }

  /** Repositories the account can see, most recently pushed first, marked if already in GCB. */
  async listRepositories(userId: string, accountId: string): Promise<GitHubRepoSummary[]> {
    const account = await this.getOwnAccount(userId, accountId);
    const token = this.requireToken(account);

    const repos: any[] = [];
    for (let page = 1; page <= MAX_REPO_PAGES; page++) {
      const params = new URLSearchParams({
        per_page: '100',
        page: String(page),
        sort: 'pushed',
        affiliation: 'owner,collaborator,organization_member',
      });
      const batch = await this.github<any[]>(token, 'GET', `/user/repos?${params}`);
      repos.push(...batch);
      if (batch.length < 100) break;
    }

    const registered = await this.prisma.repository.findMany({
      where: {
        OR: [
          { githubRepoId: { in: repos.map((r) => String(r.id)) } },
          { fullName: { in: repos.map((r) => r.full_name) } },
        ],
      },
      select: { id: true, githubRepoId: true, fullName: true },
    });
    const byGithubId = new Map(registered.filter((r) => r.githubRepoId).map((r) => [r.githubRepoId!, r.id]));
    const byName = new Map(registered.map((r) => [r.fullName.toLowerCase(), r.id]));

    return repos.map((r) => ({
      githubRepoId: String(r.id),
      fullName: r.full_name,
      private: Boolean(r.private),
      description: r.description || null,
      htmlUrl: r.html_url,
      pushedAt: r.pushed_at || null,
      defaultBranch: r.default_branch || 'main',
      canConnect: Boolean(r.permissions?.admin),
      registeredRepositoryId: byGithubId.get(String(r.id)) || byName.get(String(r.full_name).toLowerCase()) || null,
    }));
  }

  /**
   * Add a repository to GCB from a linked account: create (or update) the GCB webhook on GitHub
   * with a fresh secret, then register the repository with the user as its manager.
   */
  async connectRepository(
    userId: string,
    accountId: string,
    fullName: string,
    options: { targetListId?: string; fallbackBaseUrl: string },
  ) {
    const account = await this.getOwnAccount(userId, accountId);
    const token = this.requireToken(account);

    let repo: any;
    try {
      repo = await this.github<any>(token, 'GET', `/repos/${fullName}`);
    } catch (err) {
      if (err instanceof GitHubApiError && (err.status === 404 || err.status === 403)) {
        throw new NotFoundException(`${account.login} can't access ${fullName} on GitHub.`);
      }
      throw err;
    }
    if (!repo.permissions?.admin) {
      throw new ForbiddenException(
        `${account.login} isn't an admin of ${repo.full_name}, so GCB can't add its webhook. Ask a repository admin to add it.`,
      );
    }

    const githubRepoId = String(repo.id);
    const existing = await this.prisma.repository.findFirst({
      where: { OR: [{ githubRepoId }, { fullName: repo.full_name }] },
      include: { addedBy: { select: { githubLogin: true } } },
    });
    if (existing) {
      const by = existing.addedBy?.githubLogin ? ` by ${existing.addedBy.githubLogin}` : '';
      throw new ConflictException(`${repo.full_name} is already in GCB (added${by}).`);
    }

    const secret = crypto.randomBytes(32).toString('hex');
    const url = webhookUrl(options.fallbackBaseUrl);
    const hookId = await this.upsertWebhook(token, repo.full_name, url, secret);

    try {
      const created = await this.prisma.repository.create({
        data: {
          fullName: repo.full_name,
          owner: repo.owner?.login || repo.full_name.split('/')[0],
          name: repo.name,
          githubRepoId,
          githubWebhookId: String(hookId),
          webhookSecret: encryptSecret(secret),
          addedById: userId,
          githubAccountId: account.id,
          config: {
            create: {
              targetListId: options.targetListId || null,
              operatingMode: 'AUTOMATIC',
              autoApproveMinScore: 0.8,
              branchFilters: Array.from(new Set([repo.default_branch || 'main', 'main', 'master', 'develop'])),
            },
          },
        },
        include: { config: true },
      });
      await this.prisma.auditLog.create({
        data: {
          userId,
          action: 'REPOSITORY_CONNECTED',
          entityType: 'Repository',
          entityId: created.id,
          details: { fullName: repo.full_name, githubAccount: account.login, webhookUrl: url },
        },
      });
      const { webhookSecret: _omit, ...safe } = created;
      return { ...safe, hasWebhookSecret: true, webhookUrl: url };
    } catch (err) {
      // Don't leave a webhook behind that GCB can't verify
      await this.deleteWebhook(token, repo.full_name, hookId);
      throw err;
    }
  }

  /** Remove the webhook GCB created, when a connected repository is deleted (best effort). */
  async removeWebhookFor(repository: {
    fullName: string;
    githubWebhookId: string | null;
    githubAccountId: string | null;
  }) {
    if (!repository.githubWebhookId || !repository.githubAccountId) return;
    const account = await this.prisma.gitHubAccount.findUnique({ where: { id: repository.githubAccountId } });
    const token = account ? this.tryDecrypt(account) : null;
    if (token) await this.deleteWebhook(token, repository.fullName, repository.githubWebhookId);
  }

  private async upsertWebhook(token: string, fullName: string, url: string, secret: string): Promise<number> {
    const config = { url, content_type: 'json', secret, insecure_ssl: '0' };
    const events = ['push', 'pull_request'];
    try {
      const hook = await this.github<any>(token, 'POST', `/repos/${fullName}/hooks`, {
        name: 'web',
        active: true,
        events,
        config,
      });
      return hook.id;
    } catch (err) {
      // 422 "Hook already exists": take over that webhook with the new secret
      if (!(err instanceof GitHubApiError) || err.status !== 422) throw err;
      const hooks = await this.github<any[]>(token, 'GET', `/repos/${fullName}/hooks?per_page=100`);
      const match = hooks.find((h) => h.config?.url === url);
      if (!match) throw err;
      await this.github(token, 'PATCH', `/repos/${fullName}/hooks/${match.id}`, { active: true, events, config });
      return match.id;
    }
  }

  private async deleteWebhook(token: string, fullName: string, hookId: string | number) {
    try {
      await this.github(token, 'DELETE', `/repos/${fullName}/hooks/${hookId}`);
    } catch (err: any) {
      this.logger.warn(`Could not delete webhook ${hookId} on ${fullName}: ${err.message}`);
    }
  }

  private async github<T = unknown>(token: string, method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${GITHUB_API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'git-clickup-bridge',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 204) return undefined as T;
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) {
        throw new GitHubApiError(401, 'GitHub rejected the stored token. Grant repo access for this account again.');
      }
      const detail = data?.errors?.[0]?.message || data?.message || `HTTP ${res.status}`;
      throw new GitHubApiError(res.status, `GitHub API ${method} ${path.split('?')[0]} failed: ${detail}`);
    }
    return data as T;
  }
}
