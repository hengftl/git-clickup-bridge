import { Injectable, Logger } from '@nestjs/common';
import { Role, User } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

export interface GitHubProfile {
  id: string;
  login: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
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
 * Sign-in with a GitHub OAuth App. Only the user's identity is read: the GitHub access token
 * is used for two profile requests and never stored.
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

  authorizeUrl(state: string, redirectUri: string): string {
    const params = new URLSearchParams({
      client_id: process.env.GITHUB_OAUTH_CLIENT_ID!.trim(),
      redirect_uri: redirectUri,
      scope: 'read:user user:email',
      state,
      allow_signup: 'true',
    });
    return `https://github.com/login/oauth/authorize?${params}`;
  }

  async exchangeCode(code: string, redirectUri: string): Promise<string> {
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
    return data.access_token;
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
   * Create or update the user for a GitHub profile. New users are DEVELOPERs; logins listed in
   * ADMIN_GITHUB_LOGINS become ADMIN. Existing roles are only ever raised here, never lowered,
   * so an admin's manual role changes stick.
   */
  async upsertUser(profile: GitHubProfile): Promise<{ user: User; created: boolean }> {
    const isListedAdmin = adminGithubLogins().has(profile.login.toLowerCase());
    const identity = {
      githubLogin: profile.login,
      name: profile.name,
      email: profile.email,
      avatarUrl: profile.avatarUrl,
      lastLoginAt: new Date(),
    };

    const existing = await this.prisma.user.findUnique({ where: { githubId: profile.id } });
    if (existing) {
      const user = await this.prisma.user.update({
        where: { id: existing.id },
        data: { ...identity, ...(isListedAdmin && existing.role !== Role.ADMIN ? { role: Role.ADMIN } : {}) },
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
        ...identity,
        githubId: profile.id,
        role: isListedAdmin ? Role.ADMIN : Role.DEVELOPER,
      },
    });
    this.logger.log(`New user registered via GitHub: ${profile.login} (${user.role}).`);
    return { user, created: true };
  }
}
