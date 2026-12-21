import { Injectable, Logger } from '@nestjs/common';
import { GitHubAccount, Role, User } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { encryptSecret } from '../../common/security/crypto.util';

export interface GitHubProfile {
  id: string;
  login: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
}

/** Scopes for plain sign-in: identity only. */
export const SIGN_IN_SCOPES = 'read:user user:email';
/**
 * Scopes for linking an account with repository access: list its repositories (including
 * private ones) and create the GCB webhook on the ones it administers.
 */
export const REPO_ACCESS_SCOPES = 'read:user user:email repo admin:repo_hook';

export class AccountLinkError extends Error {
  constructor(
    readonly code: 'account_in_use',
    message: string,
  ) {
    super(message);
  }
}

/** GitHub usernames (case-insensitive) that become ADMIN when they sign in. */
export function adminGithubLogins(): Set<string> {
  return new Set(
    (process.env.ADMIN_GITHUB_LOGINS || '')
      .split(',')
      .map((l) => l.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Sign-in with a GitHub OAuth App, and linking several GitHub accounts to one GCB user.
 * A plain sign-in only reads identity and stores no GitHub token. Linking with repository
 * access stores that account's token, encrypted, to list and connect its repositories.
 */
@Injectable()
export class GitHubOAuthService {
  private readonly logger = new Logger(GitHubOAuthService.name);

  constructor(private readonly prisma: PrismaService) {}

  isEnabled(): boolean {
    return Boolean(
      process.env.GITHUB_OAUTH_CLIENT_ID?.trim() && process.env.GITHUB_OAUTH_CLIENT_SECRET?.trim(),
    );
  }

  /**
   * Public URL of the dashboard (e.g. https://your-app.vercel.app). The OAuth callback goes
   * through the dashboard's own /api proxy so the session cookie belongs to its domain.
   */
  appUrl(request?: { headers?: Record<string, any>; protocol?: string }): string {
    const configured = process.env.APP_URL?.trim().replace(/\/+$/, '');
    if (configured) return configured;

    const headers = request?.headers || {};
    const proto = String(headers['x-forwarded-proto'] || request?.protocol || 'http').split(',')[0].trim();
    const host = String(headers['x-forwarded-host'] || headers.host || 'localhost:3000').split(',')[0].trim();
    return `${proto}://${host}`;
  }

  callbackUrl(appUrl: string): string {
    return `${appUrl}/api/auth/github/callback`;
  }

  /**
   * @param options.selectAccount show GitHub's account picker, so a second account can be
   *   chosen instead of the one already signed in on github.com
   * @param options.login suggest a specific GitHub account
   */
  authorizeUrl(
    state: string,
    redirectUri: string,
    options: { scope?: string; selectAccount?: boolean; login?: string } = {},
  ): string {
    const params = new URLSearchParams({
      client_id: process.env.GITHUB_OAUTH_CLIENT_ID!.trim(),
      redirect_uri: redirectUri,
      scope: options.scope || SIGN_IN_SCOPES,
      state,
      allow_signup: 'true',
    });
    if (options.selectAccount) params.set('prompt', 'select_account');
    if (options.login) params.set('login', options.login);
    return `https://github.com/login/oauth/authorize?${params}`;
  }

  async exchangeCode(code: string, redirectUri: string): Promise<{ accessToken: string; scopes: string }> {
    const res = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.GITHUB_OAUTH_CLIENT_ID!.trim(),
        client_secret: process.env.GITHUB_OAUTH_CLIENT_SECRET!.trim(),
        code,
        redirect_uri: redirectUri,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token) {
      throw new Error(`GitHub code exchange failed: ${data.error_description || data.error || `HTTP ${res.status}`}`);
    }
    return { accessToken: data.access_token, scopes: String(data.scope || '') };
  }

  async fetchProfile(accessToken: string): Promise<GitHubProfile> {
    const headers = {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'git-clickup-bridge',
      'X-GitHub-Api-Version': '2022-11-28',
    };

    const res = await fetch('https://api.github.com/user', { headers, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`GitHub profile request failed (HTTP ${res.status})`);
    const user: any = await res.json();

    let email: string | null = user.email || null;
    if (!email) {
      // The public profile often hides the email; the user:email scope lets us read the primary one
      try {
        const emailsRes = await fetch('https://api.github.com/user/emails', {
          headers,
          signal: AbortSignal.timeout(10_000),
        });
        if (emailsRes.ok) {
          const emails = (await emailsRes.json()) as any[];
          email = emails.find((e) => e.primary && e.verified)?.email || null;
        }
      } catch {
        // Email is optional
      }
    }

    return {
      id: String(user.id),
      login: user.login,
      name: user.name || null,
      email,
      avatarUrl: user.avatar_url || null,
    };
  }

  /**
   * Sign in with any linked GitHub account, or register a new user. New users are DEVELOPERs;
   * logins listed in ADMIN_GITHUB_LOGINS become ADMIN. Existing roles are only ever raised
   * here, never lowered, so an admin's manual role changes stick.
   */
  async signIn(profile: GitHubProfile): Promise<{ user: User; created: boolean }> {
    const isListedAdmin = adminGithubLogins().has(profile.login.toLowerCase());
    const now = new Date();

    let userId = (await this.prisma.gitHubAccount.findUnique({ where: { githubId: profile.id } }))?.userId;

    // Users registered before linked accounts existed only have the primary ID on the user row
    if (!userId) {
      const legacy = await this.prisma.user.findUnique({ where: { githubId: profile.id } });
      if (legacy) {
        userId = legacy.id;
        await this.saveAccount(legacy.id, profile);
      }
    }

    if (userId) {
      const existing = await this.prisma.user.findUnique({ where: { id: userId } });
      await this.saveAccount(userId, profile);
      const isPrimary = existing?.githubId === profile.id;
      const user = await this.prisma.user.update({
        where: { id: userId },
        data: {
          lastLoginAt: now,
          // The user's display identity follows their primary account only
          ...(isPrimary
            ? { githubLogin: profile.login, name: profile.name, email: profile.email, avatarUrl: profile.avatarUrl }
            : {}),
          ...(isListedAdmin && existing?.role !== Role.ADMIN ? { role: Role.ADMIN } : {}),
        },
      });
      return { user, created: false };
    }

    // A login can move to a new GitHub account after a rename; free it up first
    await this.prisma.user.updateMany({
      where: { githubLogin: profile.login, NOT: { githubId: profile.id } },
      data: { githubLogin: null },
    });

    const user = await this.prisma.user.create({
      data: {
        githubId: profile.id,
        githubLogin: profile.login,
        name: profile.name,
        email: profile.email,
        avatarUrl: profile.avatarUrl,
        lastLoginAt: now,
        role: isListedAdmin ? Role.ADMIN : Role.DEVELOPER,
      },
    });
    await this.saveAccount(user.id, profile);
    this.logger.log(`New user registered via GitHub: ${profile.login} (${user.role}).`);
    return { user, created: true };
  }

  /**
   * Link a GitHub account to a signed-in user, storing its repository-access token. Linking
   * an account the user already has refreshes its token. An account that belongs to another
   * GCB user can't be taken over.
   */
  async linkAccount(
    userId: string,
    profile: GitHubProfile,
    accessToken: string,
    scopes: string,
  ): Promise<{ account: GitHubAccount; created: boolean }> {
    const existing = await this.prisma.gitHubAccount.findUnique({ where: { githubId: profile.id } });
    const legacyOwner = existing
      ? null
      : await this.prisma.user.findUnique({ where: { githubId: profile.id }, select: { id: true } });
    const ownerId = existing?.userId ?? legacyOwner?.id;

    if (ownerId && ownerId !== userId) {
      throw new AccountLinkError(
        'account_in_use',
        `GitHub account ${profile.login} is already linked to another GCB user.`,
      );
    }

    const account = await this.saveAccount(userId, profile, {
      encryptedToken: encryptSecret(accessToken),
      tokenScopes: scopes,
    });
    return { account, created: !existing };
  }

  private saveAccount(
    userId: string,
    profile: GitHubProfile,
    token?: { encryptedToken: string; tokenScopes: string },
  ): Promise<GitHubAccount> {
    const identity = {
      login: profile.login,
      name: profile.name,
      email: profile.email,
      avatarUrl: profile.avatarUrl,
    };
    return this.prisma.gitHubAccount.upsert({
      where: { githubId: profile.id },
      create: { userId, githubId: profile.id, ...identity, ...(token || {}) },
      // A plain sign-in passes no token and must keep a stored one
      update: { ...identity, ...(token || {}) },
    });
  }

  /** Revoke a stored token on GitHub (best effort; used when an account is unlinked). */
  async revokeToken(accessToken: string): Promise<void> {
    if (!this.isEnabled()) return;
    const clientId = process.env.GITHUB_OAUTH_CLIENT_ID!.trim();
    const basic = Buffer.from(`${clientId}:${process.env.GITHUB_OAUTH_CLIENT_SECRET!.trim()}`).toString('base64');
    try {
      await fetch(`https://api.github.com/applications/${clientId}/token`, {
        method: 'DELETE',
        headers: {
          Authorization: `Basic ${basic}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'git-clickup-bridge',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ access_token: accessToken }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err: any) {
      this.logger.warn(`Could not revoke a GitHub token: ${err.message}`);
    }
  }
}
