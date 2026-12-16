import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { SyncDispatcherService } from '../sync/sync-dispatcher.service';
import { GitHubDiffService } from './github-diff.service';

@Injectable()
export class WebhooksService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WebhooksService.name);
  private readonly inFlightIds = new Set<string>();
  private recoveryTimer: NodeJS.Timeout | null = null;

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
    }, 5_000).unref();

    // Periodically sweep for unprocessed events (every 60s)
    this.recoveryTimer = setInterval(() => {
      void this.recoverPendingWebhooks();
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

  async recoverPendingWebhooks(includeErrored = false): Promise<number> {
    try {
      const pending = await this.prisma.webhookEvent.findMany({
        where: includeErrored
          ? { processed: false }
          : { processed: false, error: null },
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
        data: { processed: true, error: null },
      });
    } catch (err: any) {
      this.logger.error(`Error processing webhook record ${webhookRecordId}: ${err.message}`, err.stack);
      await this.prisma.webhookEvent.update({
        where: { id: webhookRecordId },
        data: { error: err.message },
      });
    } finally {
      this.inFlightIds.delete(webhookRecordId);
    }
  }

  async processGithubEvent(event: string, payload: any, repo: any): Promise<void> {
    if (!repo || !repo.isActive) {
      this.logger.log(
        `Repository ${payload.repository?.full_name} not registered or inactive. Skipping commit sync.`,
      );
      return;
    }

    const enableDiffAnalysis = repo.config?.enableDiffAnalysis !== false;

    if (event === 'push') {
      const ref = payload.ref || '';
      const branch = ref.replace('refs/heads/', '');
      const commits = payload.commits || [];

      this.logger.log(
        `Processing push event on ${repo.fullName} branch ${branch} with ${commits.length} commits`,
      );

      for (const c of commits) {
        const payloadFiles: string[] = [
          ...(c.added || []),
          ...(c.modified || []),
          ...(c.removed || []),
        ];

        const diffStats = enableDiffAnalysis
          ? await this.githubDiffService.fetchCommitDiff(repo.fullName, c.id)
          : null;

        const commitRecord = await this.prisma.commit.upsert({
          where: { sha: c.id },
          create: {
            sha: c.id,
            message: c.message,
            authorName: c.author?.name || c.author?.username,
            authorEmail: c.author?.email,
            branch,
            url: c.url,
            repositoryId: repo.id,
            changedFiles:
              diffStats && diffStats.changedFiles.length > 0
                ? diffStats.changedFiles
                : payloadFiles,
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

        await this.syncDispatcher.processCommit(commitRecord.id);
      }
    } else if (event === 'pull_request') {
      const pr = payload.pull_request;
      const action = payload.action;
      if (!pr) return;

      this.logger.log(`Processing pull_request event "${action}" for PR #${pr.number}: "${pr.title}"`);

      if (['opened', 'synchronize', 'closed'].includes(action) && pr.head?.sha) {
        const diffStats = enableDiffAnalysis
          ? await this.githubDiffService.fetchCommitDiff(repo.fullName, pr.head.sha)
          : null;

        const commitRecord = await this.prisma.commit.upsert({
          where: { sha: pr.head.sha },
          create: {
            sha: pr.head.sha,
            message: `PR #${pr.number}: ${pr.title}\n\n${pr.body || ''}`,
            authorName: pr.user?.login,
            branch: pr.head?.ref || 'unknown',
            url: pr.html_url,
            repositoryId: repo.id,
            changedFiles: diffStats?.changedFiles ?? [],
            additions: pr.additions ?? diffStats?.additions ?? 0,
            deletions: pr.deletions ?? diffStats?.deletions ?? 0,
            rawDiff: diffStats?.rawDiff ?? null,
          },
          update: {
            message: `PR #${pr.number}: ${pr.title}\n\n${pr.body || ''}`,
            ...(diffStats
              ? {
                  changedFiles: diffStats.changedFiles,
                  rawDiff: diffStats.rawDiff ?? null,
                }
              : {}),
          },
        });

        await this.syncDispatcher.processCommit(commitRecord.id);
      }
    }
  }
}
