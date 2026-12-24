import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DEFAULT_BRANCH_FILTERS } from '../decision/decision-engine.service';
import { GitHubDiffService } from './github-diff.service';
import { WebhooksService } from './webhooks.service';

export interface CatchUpResult {
  status: 'ok' | 'skipped';
  repositories: number;
  branchesChecked: number;
  newCommits: number;
  failedCommits: number;
}

/** Overlap between runs, so a commit pushed while the previous run was going isn't missed. */
const RUN_OVERLAP_MS = 15 * 60_000;

/**
 * Pull-based safety net for missed webhooks.
 *
 * GitHub doesn't retry a failed webhook delivery. On a host that sleeps (e.g. Render's free
 * tier), the delivery that wakes the server usually times out and is lost. This job asks
 * GitHub for recent commits on each monitored branch and feeds any we haven't seen into the
 * normal pipeline. Commit processing is idempotent, so overlapping with webhooks is safe.
 *
 * Covers exact branch names in each repository's branch filters. Glob filters (`release/*`)
 * and an empty filter list ("all branches") can't be listed cheaply and are skipped.
 */
@Injectable()
export class GitHubCatchUpService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GitHubCatchUpService.name);
  private timer: NodeJS.Timeout | null = null;
  private lastRunStartedAt: Date | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly githubDiffService: GitHubDiffService,
    private readonly webhooksService: WebhooksService,
  ) {}

  /**
   * On when GITHUB_TOKEN is set or GitHub sign-in is configured (linked accounts bring their own
   * tokens), unless GITHUB_CATCHUP_ENABLED says otherwise.
   */
  isEnabled(): boolean {
    const flag = process.env.GITHUB_CATCHUP_ENABLED?.trim().toLowerCase();
    if (flag === 'true') return true;
    if (flag === 'false') return false;
    return Boolean(process.env.GITHUB_TOKEN?.trim() || process.env.GITHUB_OAUTH_CLIENT_ID?.trim());
  }

  /**
   * A repository is checked when some token can read it. Without one GitHub allows only 60
   * requests an hour, so unauthenticated checks run only when explicitly enabled.
   */
  private canCheck(repo: { githubAccountId?: string | null }): boolean {
    if (process.env.GITHUB_TOKEN?.trim() || repo.githubAccountId) return true;
    return process.env.GITHUB_CATCHUP_ENABLED?.trim().toLowerCase() === 'true';
  }

  private intervalMinutes(): number {
    return Math.max(1, Number(process.env.GITHUB_CATCHUP_INTERVAL_MINUTES) || 10);
  }

  private lookbackHours(): number {
    return Math.max(1, Number(process.env.GITHUB_CATCHUP_LOOKBACK_HOURS) || 24);
  }

  private maxCommitsPerRun(): number {
    return Math.max(1, Number(process.env.GITHUB_CATCHUP_MAX_COMMITS) || 50);
  }

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;

    if (!this.isEnabled()) {
      this.logger.log(
        'GitHub catch-up is off. Set GITHUB_TOKEN (or GITHUB_CATCHUP_ENABLED=true) to recover commits whose webhooks were missed.',
      );
      return;
    }

    // Run soon after boot: a sleeping host usually wakes on the very delivery it then misses
    setTimeout(() => void this.runCatchUp(), 30_000).unref();

    this.timer = setInterval(() => void this.runCatchUp(), this.intervalMinutes() * 60_000);
    this.timer.unref();
    this.logger.log(`GitHub catch-up enabled: every ${this.intervalMinutes()} min.`);
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async runCatchUp(): Promise<CatchUpResult> {
    const result: CatchUpResult = {
      status: 'ok',
      repositories: 0,
      branchesChecked: 0,
      newCommits: 0,
      failedCommits: 0,
    };
    if (this.running) return { ...result, status: 'skipped' };
    this.running = true;

    const startedAt = new Date();
    const since = this.lastRunStartedAt
      ? new Date(this.lastRunStartedAt.getTime() - RUN_OVERLAP_MS)
      : new Date(startedAt.getTime() - this.lookbackHours() * 3_600_000);
    let budget = this.maxCommitsPerRun();

    try {
      const repos = await this.prisma.repository.findMany({
        where: { isActive: true },
        include: { config: true },
      });
      result.repositories = repos.length;

      for (const repo of repos) {
        if (!this.canCheck(repo)) continue;
        // Never reach back before the repository was registered
        const repoSince = repo.createdAt > since ? repo.createdAt : since;
        const branches = (repo.config?.branchFilters ?? DEFAULT_BRANCH_FILTERS).filter(
          (b) => b.trim() && !b.includes('*'),
        );

        for (const branch of branches) {
          if (budget <= 0) break;
          const commits = await this.githubDiffService.listBranchCommits(
            repo.fullName,
            branch,
            repoSince,
            ...(repo.githubAccountId ? [repo.githubAccountId] : []),
          );
          if (!commits) continue;
          result.branchesChecked++;
          if (commits.length === 0) continue;

          // "Known" = already has a suggestion. A commit row without one means processing
          // stopped partway, so it is picked up again, unless it is waiting for an AI key.
          const known = await this.prisma.commit.findMany({
            where: {
              sha: { in: commits.map((c) => c.sha) },
              OR: [{ suggestions: { some: {} } }, { awaitingKeyBranch: { not: null } }],
            },
            select: { sha: true },
          });
          const knownShas = new Set(known.map((k) => k.sha));

          for (const c of commits) {
            if (knownShas.has(c.sha)) continue;
            if (budget <= 0) break;
            budget--;

            try {
              await this.webhooksService.ingestPushCommit(
                {
                  id: c.sha,
                  message: c.message,
                  author: { name: c.authorName, email: c.authorEmail, username: c.authorLogin },
                  url: c.url,
                },
                branch,
                repo,
              );
              knownShas.add(c.sha);
              result.newCommits++;
            } catch (err: any) {
              result.failedCommits++;
              this.logger.error(
                `Catch-up failed for ${repo.fullName}@${c.sha.slice(0, 7)}: ${err.message}`,
              );
            }
          }
        }
      }

      if (budget <= 0) {
        this.logger.warn(
          `Catch-up hit its limit of ${this.maxCommitsPerRun()} commits; the rest will be picked up next run.`,
        );
      } else {
        // Only advance the window when everything in it was looked at
        this.lastRunStartedAt = startedAt;
      }

      if (result.newCommits > 0 || result.failedCommits > 0) {
        this.logger.log(
          `Catch-up recovered ${result.newCommits} missed commit(s)` +
            (result.failedCommits ? `, ${result.failedCommits} failed` : '') +
            '.',
        );
      }
      return result;
    } catch (err: any) {
      this.logger.warn(`GitHub catch-up run skipped: ${err.message}`);
      return { ...result, status: 'skipped' };
    } finally {
      this.running = false;
    }
  }
}
