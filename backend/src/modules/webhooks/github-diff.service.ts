import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { decryptSecret } from '../../common/security/crypto.util';

export interface CommitDiffStats {
  additions: number;
  deletions: number;
  changedFiles: string[];
  rawDiff?: string;
}

export interface BranchCommit {
  sha: string;
  message: string;
  authorName?: string;
  authorEmail?: string;
  /** GitHub username, when the commit email belongs to a GitHub account */
  authorLogin?: string;
  url?: string;
}

@Injectable()
export class GitHubDiffService {
  private readonly logger = new Logger(GitHubDiffService.name);
  private readonly maxDiffBytes = 24_000;

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Commits on a branch since a point in time, oldest first (first page, up to 100).
   * Returns null when GitHub can't be read (missing branch, no access, rate limit, network).
   */
  async listBranchCommits(
    repoFullName: string,
    branch: string,
    since: Date,
    githubAccountId?: string | null,
  ): Promise<BranchCommit[] | null> {
    const params = new URLSearchParams({
      sha: branch,
      since: since.toISOString(),
      per_page: '100',
    });

    try {
      const res = await fetch(`https://api.github.com/repos/${repoFullName}/commits?${params}`, {
        headers: await this.headersFor(githubAccountId),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        this.logger.warn(
          `GitHub commit list skipped for ${repoFullName}@${branch} (HTTP ${res.status}).`,
        );
        return null;
      }

      const data: any = await res.json();
      if (!Array.isArray(data)) return null;

      return data
        .filter((c) => typeof c?.sha === 'string')
        .map((c) => ({
          sha: c.sha,
          message: c.commit?.message || '',
          authorName: c.commit?.author?.name || c.author?.login,
          authorEmail: c.commit?.author?.email,
          authorLogin: c.author?.login,
          url: c.html_url,
        }))
        .reverse();
    } catch (err: any) {
      this.logger.warn(`GitHub commit list error for ${repoFullName}@${branch}: ${err.message}`);
      return null;
    }
  }

  /**
   * Token for reading a repository: the linked GitHub account that added it (so private
   * repositories of any linked account work), else the server-wide GITHUB_TOKEN.
   */
  async tokenFor(githubAccountId?: string | null): Promise<string | undefined> {
    if (githubAccountId) {
      try {
        const account = await this.prisma.gitHubAccount.findUnique({
          where: { id: githubAccountId },
          select: { encryptedToken: true },
        });
        if (account?.encryptedToken) return decryptSecret(account.encryptedToken);
      } catch (err: any) {
        this.logger.warn(`Linked account token unavailable (${err.message}); using GITHUB_TOKEN.`);
      }
    }
    return process.env.GITHUB_TOKEN?.trim() || undefined;
  }

  private async headersFor(githubAccountId?: string | null): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'git-clickup-bridge',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    const token = await this.tokenFor(githubAccountId);
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }

  async fetchCommitDiff(
    repoFullName: string,
    sha: string,
    githubAccountId?: string | null,
  ): Promise<CommitDiffStats | null> {
    if (!repoFullName || !sha || !/^[0-9a-f]{7,40}$/i.test(sha)) {
      return null;
    }

    const headers = await this.headersFor(githubAccountId);

    try {
      const url = `https://api.github.com/repos/${repoFullName}/commits/${sha}`;
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(10_000),
      });

      if (!res.ok) {
        this.logger.warn(
          `GitHub diff fetch skipped for ${repoFullName}@${sha.slice(0, 7)} (HTTP ${res.status}).`,
        );
        return null;
      }

      const data: any = await res.json();
      const files: any[] = Array.isArray(data.files) ? data.files : [];

      const changedFiles = files.map((f) => f.filename).filter(Boolean);
      const patchChunks: string[] = [];
      let totalLength = 0;

      for (const file of files) {
        if (!file.patch) continue;
        const chunk = `--- ${file.filename} (+${file.additions || 0}/-${file.deletions || 0})\n${file.patch}\n`;
        if (totalLength + chunk.length > this.maxDiffBytes) {
          patchChunks.push(chunk.slice(0, Math.max(0, this.maxDiffBytes - totalLength)));
          break;
        }
        patchChunks.push(chunk);
        totalLength += chunk.length;
      }

      return {
        additions: Number(data.stats?.additions) || 0,
        deletions: Number(data.stats?.deletions) || 0,
        changedFiles,
        rawDiff: patchChunks.length > 0 ? patchChunks.join('\n') : undefined,
      };
    } catch (err: any) {
      this.logger.warn(`GitHub diff fetch error for ${repoFullName}@${sha.slice(0, 7)}: ${err.message}`);
      return null;
    }
  }
}
