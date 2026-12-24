import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { SyncDispatcherService } from '../sync/sync-dispatcher.service';
import { GitHubDiffService } from './github-diff.service';
import { isBranchMonitored } from '../decision/decision-engine.service';
import { isServerKeyShared } from '../ai/ai-keys.service';
import { Role, SuggestionStatus } from '@prisma/client';

/**
 * Delay before each automatic retry of a failed webhook (minutes). After the last one the
 * event stays failed until retried by hand (POST /api/webhooks/retry-pending).
 */
export const WEBHOOK_RETRY_DELAYS_MINUTES = [1, 5, 30, 120];

/** Waiting commits analyzed per sweep: a backlog shouldn't hit the new key's rate limit. */
const WAITING_COMMITS_PER_SWEEP = 5;

@Injectable()
export class WebhooksService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WebhooksService.name);
  private readonly inFlightIds = new Set<string>();
  private recoveryTimer: NodeJS.Timeout | null = null;
  private resumingWaiting = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly syncDispatcher: SyncDispatcherService,
    private readonly githubDiffService: GitHubDiffService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;

    // Recover any webhook events left unprocessed after a restart/redeploy
    setTimeout(() => {
      void this.recoverPendingWebhooks();
      void this.resumeWaitingCommits();
    }, 5_000).unref();

    // Periodically sweep for unprocessed events (every 60s)
    this.recoveryTimer = setInterval(() => {
      void this.recoverPendingWebhooks();
      void this.resumeWaitingCommits();
    }, 60_000);
    this.recoveryTimer.unref();
  }

  onModuleDestroy() {
    if (this.recoveryTimer) {
      clearInterval(this.recoveryTimer);
      this.recoveryTimer = null;
    }
  }

  enqueueProcessing(webhookRecordId: string) {
    if (this.inFlightIds.has(webhookRecordId)) return;
    setImmediate(() => {
      void this.processWebhookRecord(webhookRecordId);
    });
  }

  /**
   * Process unprocessed webhook events: new ones (never attempted, e.g. left over after a
   * restart) and failed ones whose backoff delay has passed. With `includeErrored`, every
   * unprocessed event is retried now, including ones that ran out of automatic retries.
   */
  async recoverPendingWebhooks(includeErrored = false): Promise<number> {
    try {
      const pending = await this.prisma.webhookEvent.findMany({
        where: includeErrored
          ? { processed: false }
          : {
              processed: false,
              OR: [{ error: null }, { nextAttemptAt: { lte: new Date() } }],
            },
        orderBy: { createdAt: 'asc' },
        take: 20,
      });

      if (pending.length === 0) return 0;

      this.logger.log(`Recovering ${pending.length} unprocessed webhook event(s)...`);
      for (const evt of pending) {
        await this.processWebhookRecord(evt.id);
      }
      return pending.length;
    } catch (err: any) {
      this.logger.warn(`Pending webhook recovery sweep skipped: ${err.message}`);
      return 0;
    }
  }

  /**
   * Analyze commits that arrived after a user's trial ended, once that user has saved a key (or
   * doesn't need one any more). Oldest first, a few per sweep.
   */
  async resumeWaitingCommits(): Promise<void> {
    if (this.resumingWaiting) return;
    this.resumingWaiting = true;
    try {
      const waiting = await this.prisma.commit.findMany({
        where: {
          awaitingKeyBranch: { not: null },
          suggestions: { none: {} },
          repository: {
            isActive: true,
            ...(isServerKeyShared()
              ? {}
              : {
                  OR: [
                    { addedById: null },
                    { addedBy: { role: Role.ADMIN } },
                    { addedBy: { aiKeys: { some: {} } } },
                  ],
                }),
          },
        },
        include: { repository: { include: { config: true } } },
        orderBy: { createdAt: 'asc' },
        take: WAITING_COMMITS_PER_SWEEP,
      });

      for (const commit of waiting) {
        const branch = commit.awaitingKeyBranch!;
        try {
          // Its pull request may have a task by now, maybe from this same backlog
          const prNumber = extractPullRequestNumber(commit.message) ?? pullRequestRecordNumber(commit.message);
          const hasTask =
            prNumber !== null && (await this.findPullRequestSuggestion(commit.repositoryId, prNumber));
          if (hasTask || !isBranchMonitored(commit.repository.config, branch)) {
            await this.prisma.commit.update({ where: { id: commit.id }, data: { awaitingKeyBranch: null } });
            continue;
          }
          await this.syncDispatcher.processCommit(commit.id, { filterBranch: branch });
        } catch (err: any) {
          // Tried again next sweep, unless it got a suggestion: a failed ClickUp sync shows up there
          this.logger.error(`Failed to process waiting commit ${commit.sha.slice(0, 7)}: ${err.message}`);
        }
      }
    } catch (err: any) {
      this.logger.warn(`Waiting commit sweep skipped: ${err.message}`);
    } finally {
      this.resumingWaiting = false;
    }
  }

  async processWebhookRecord(webhookRecordId: string): Promise<void> {
    if (this.inFlightIds.has(webhookRecordId)) return;
    this.inFlightIds.add(webhookRecordId);

    try {
      const record = await this.prisma.webhookEvent.findUnique({
        where: { id: webhookRecordId },
      });
      if (!record || record.processed) return;

      const payload: any = record.payload || {};
      const repoFullName = payload.repository?.full_name;

      const repo = record.repositoryId
        ? await this.prisma.repository.findUnique({
            where: { id: record.repositoryId },
            include: { config: true },
          })
        : repoFullName
          ? await this.prisma.repository.findUnique({
              where: { fullName: repoFullName },
              include: { config: true },
            })
          : null;

      await this.processGithubEvent(record.event, payload, repo);

      await this.prisma.webhookEvent.update({
        where: { id: record.id },
        data: { processed: true, error: null, nextAttemptAt: null },
      });
    } catch (err: any) {
      this.logger.error(`Error processing webhook record ${webhookRecordId}: ${err.message}`, err.stack);
      await this.recordFailure(webhookRecordId, err.message).catch((updateErr: any) =>
        this.logger.error(`Could not record failure for webhook ${webhookRecordId}: ${updateErr.message}`),
      );
    } finally {
      this.inFlightIds.delete(webhookRecordId);
    }
  }

  /** Count the failed attempt and schedule the next automatic retry, if any are left. */
  private async recordFailure(webhookRecordId: string, message: string): Promise<void> {
    const record = await this.prisma.webhookEvent.findUnique({
      where: { id: webhookRecordId },
      select: { attempts: true },
    });
    const attempts = (record?.attempts ?? 0) + 1;
    const delayMinutes = WEBHOOK_RETRY_DELAYS_MINUTES[attempts - 1];
    const nextAttemptAt =
      delayMinutes !== undefined ? new Date(Date.now() + delayMinutes * 60_000) : null;

    if (nextAttemptAt) {
      this.logger.warn(
        `Webhook ${webhookRecordId} failed (attempt ${attempts}). Retrying automatically in ${delayMinutes} min.`,
      );
    } else {
      this.logger.error(
        `Webhook ${webhookRecordId} failed ${attempts} times. No more automatic retries; use "retry pending" to try again.`,
      );
    }

    await this.prisma.webhookEvent.update({
      where: { id: webhookRecordId },
      data: { error: String(message).slice(0, 2000), attempts, nextAttemptAt },
    });
  }

  async processGithubEvent(event: string, payload: any, repo: any): Promise<void> {
    if (!repo || !repo.isActive) {
      this.logger.log(
        `Repository ${payload.repository?.full_name} not registered or inactive. Skipping commit sync.`,
      );
      return;
    }

    if (event === 'push') {
      await this.processPushEvent(payload, repo);
    } else if (event === 'pull_request') {
      await this.processPullRequestEvent(payload, repo);
    }
  }

  private async processPushEvent(payload: any, repo: any): Promise<void> {
    const ref: string = payload.ref || '';
    if (!ref.startsWith('refs/heads/')) {
      this.logger.log(`Ignoring push to non-branch ref "${ref}" on ${repo.fullName}.`);
      return;
    }
    if (payload.deleted) {
      this.logger.log(`Ignoring branch deletion "${ref}" on ${repo.fullName}.`);
      return;
    }

    const branch = ref.replace('refs/heads/', '');
    const commits: any[] = payload.commits || [];

    // Filter before any GitHub diff fetch or AI call, so unmonitored branches cost nothing
    if (!isBranchMonitored(repo.config, branch)) {
      this.logger.log(
        `Branch '${branch}' is not monitored for ${repo.fullName}. Skipping ${commits.length} commit(s).`,
      );
      return;
    }

    this.logger.log(
      `Processing push event on ${repo.fullName} branch ${branch} with ${commits.length} commits`,
    );

    const failures: string[] = [];
    for (const c of commits) {
      try {
        await this.ingestPushCommit(c, branch, repo);
      } catch (err: any) {
        // Keep going: one bad commit must not block the rest of the push.
        // Already-synced commits are skipped on retry, so re-running the webhook is safe.
        this.logger.error(`Failed to process commit ${String(c?.id).slice(0, 7)}: ${err.message}`);
        failures.push(`${String(c?.id).slice(0, 7)}: ${err.message}`);
      }
    }

    if (failures.length > 0) {
      throw new Error(`${failures.length} of ${commits.length} commit(s) failed: ${failures.join('; ')}`);
    }
  }

  /** Store one commit from a push (or the catch-up job) and run it through the pipeline. */
  async ingestPushCommit(c: any, branch: string, repo: any): Promise<void> {
    // A merge or squash commit for a PR that already has a task would duplicate that task
    const prNumber = extractPullRequestNumber(c.message);
    if (prNumber !== null && (await this.findPullRequestSuggestion(repo.id, prNumber))) {
      this.logger.log(
        `Commit ${String(c.id).slice(0, 7)} is the merge of PR #${prNumber}, which already has a task. Skipping.`,
      );
      return;
    }

    const payloadFiles: string[] = [...(c.added || []), ...(c.modified || []), ...(c.removed || [])];
    const enableDiffAnalysis = repo.config?.enableDiffAnalysis !== false;
    const diffStats = enableDiffAnalysis
      ? await this.githubDiffService.fetchCommitDiff(repo.fullName, c.id, repo.githubAccountId)
      : null;

    const commitRecord = await this.prisma.commit.upsert({
      where: { sha: c.id },
      create: {
        sha: c.id,
        message: c.message,
        authorName: c.author?.name || c.author?.username,
        authorEmail: c.author?.email,
        authorLogin: c.author?.username || c.author?.login || null,
        branch,
        url: c.url,
        repositoryId: repo.id,
        changedFiles:
          diffStats && diffStats.changedFiles.length > 0 ? diffStats.changedFiles : payloadFiles,
        additions: diffStats?.additions ?? 0,
        deletions: diffStats?.deletions ?? 0,
        rawDiff: diffStats?.rawDiff ?? null,
      },
      update: {
        message: c.message,
        branch,
        ...(diffStats
          ? {
              changedFiles:
                diffStats.changedFiles.length > 0 ? diffStats.changedFiles : payloadFiles,
              additions: diffStats.additions,
              deletions: diffStats.deletions,
              rawDiff: diffStats.rawDiff ?? null,
            }
          : {}),
      },
    });

    await this.syncDispatcher.processCommit(commitRecord.id, { filterBranch: branch });
  }

  private async processPullRequestEvent(payload: any, repo: any): Promise<void> {
    const pr = payload.pull_request;
    const action: string = payload.action;
    if (!pr || !pr.head?.sha) return;

    this.logger.log(`Processing pull_request event "${action}" for PR #${pr.number}: "${pr.title}"`);

    // Only a newly opened/reopened PR or a merged PR is worth a task.
    // `synchronize` (new pushes to the PR) would create a task per push, and a PR closed
    // without merging is abandoned work.
    const isMerged = action === 'closed' && pr.merged === true;
    if (!['opened', 'reopened'].includes(action) && !isMerged) {
      this.logger.log(`Ignoring pull_request action "${action}" for PR #${pr.number}.`);
      return;
    }

    // PRs are filtered by the branch they target (e.g. main), not their feature branch
    const baseBranch: string = pr.base?.ref || '';
    if (!isBranchMonitored(repo.config, baseBranch)) {
      this.logger.log(
        `PR #${pr.number} targets unmonitored branch '${baseBranch}' on ${repo.fullName}. Skipping.`,
      );
      return;
    }

    // One task per PR: if this PR already produced a suggestion, don't create another
    const existing = await this.findPullRequestSuggestion(repo.id, pr.number);
    if (existing) {
      if (existing.commitId && existing.status === SuggestionStatus.FAILED) {
        await this.syncDispatcher.processCommit(existing.commitId, { filterBranch: baseBranch });
      } else {
        this.logger.log(
          `PR #${pr.number} already has suggestion ${existing.id} (${existing.status}). Skipping.`,
        );
      }
      return;
    }

    const enableDiffAnalysis = repo.config?.enableDiffAnalysis !== false;
    const diffStats = enableDiffAnalysis
      ? await this.githubDiffService.fetchCommitDiff(repo.fullName, pr.head.sha, repo.githubAccountId)
      : null;
    const message = `${pullRequestMessagePrefix(pr.number)} ${pr.title}\n\n${pr.body || ''}`;

    const commitRecord = await this.prisma.commit.upsert({
      where: { sha: pr.head.sha },
      create: {
        sha: pr.head.sha,
        message,
        authorName: pr.user?.login,
        authorLogin: pr.user?.login || null,
        branch: pr.head?.ref || 'unknown',
        url: pr.html_url,
        repositoryId: repo.id,
        changedFiles: diffStats?.changedFiles ?? [],
        additions: pr.additions ?? diffStats?.additions ?? 0,
        deletions: pr.deletions ?? diffStats?.deletions ?? 0,
        rawDiff: diffStats?.rawDiff ?? null,
      },
      update: {
        message,
        ...(diffStats
          ? {
              changedFiles: diffStats.changedFiles,
              rawDiff: diffStats.rawDiff ?? null,
            }
          : {}),
      },
    });

    await this.syncDispatcher.processCommit(commitRecord.id, { filterBranch: baseBranch });
  }

  private findPullRequestSuggestion(repositoryId: string, prNumber: number) {
    return this.prisma.taskSuggestion.findFirst({
      where: {
        repositoryId,
        commit: { message: { startsWith: pullRequestMessagePrefix(prNumber) } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}

/** Commit message prefix used for PR records, e.g. "PR #12:". */
export function pullRequestMessagePrefix(prNumber: number): string {
  return `PR #${prNumber}:`;
}

/** The PR number of a commit stored for a pull request ("PR #12: ..."), or null. */
function pullRequestRecordNumber(message: string): number | null {
  const match = message.match(/^PR #(\d+):/);
  return match ? Number(match[1]) : null;
}

/**
 * The PR number from a GitHub merge commit ("Merge pull request #12 from ...")
 * or squash commit ("Add login page (#12)"), or null.
 */
export function extractPullRequestNumber(message: string | undefined): number | null {
  const firstLine = (message || '').split('\n')[0];
  const match =
    firstLine.match(/^Merge pull request #(\d+)\b/) || firstLine.match(/\(#(\d+)\)\s*$/);
  return match ? Number(match[1]) : null;
}
