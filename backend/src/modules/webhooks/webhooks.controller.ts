import {
  Controller,
  Post,
  Headers,
  Body,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UnauthorizedException,
  Logger,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service';
import { verifyGithubSignature, decryptSecret } from '../../common/security/crypto.util';
import { SyncDispatcherService } from '../sync/sync-dispatcher.service';
import { Request } from 'express';

@ApiTags('Webhooks')
@Controller('webhooks')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly syncDispatcher: SyncDispatcherService,
  ) {}

  @Post('github')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receive GitHub Webhook Events (Push, Pull Request)' })
  @ApiResponse({ status: 200, description: 'Webhook received and queued for processing.' })
  async handleGithubWebhook(
    @Headers('x-github-delivery') deliveryId: string,
    @Headers('x-github-event') event: string,
    @Headers('x-hub-signature-256') signature: string,
    @Body() payload: any,
    @Req() req: Request,
  ) {
    if (!deliveryId) {
      throw new BadRequestException('Missing X-GitHub-Delivery header');
    }

    this.logger.log(`Received GitHub webhook: event="${event}", delivery="${deliveryId}"`);

    // 1. Idempotency Check: Prevent duplicate webhook processing
    const existingDelivery = await this.prisma.webhookEvent.findUnique({
      where: { deliveryId },
    });
    if (existingDelivery) {
      this.logger.warn(`Duplicate webhook event ignored: ${deliveryId}`);
      return { status: 'duplicate_ignored', deliveryId };
    }

    // 2. Resolve Repository
    const repoFullName = payload.repository?.full_name;
    let repo = repoFullName
      ? await this.prisma.repository.findUnique({
          where: { fullName: repoFullName },
          include: { config: true },
        })
      : null;

    // 3. Signature Verification
    if (repo?.webhookSecret) {
      const rawSecret = decryptSecret(repo.webhookSecret);
      const rawBody = (req as any).rawBody || JSON.stringify(payload);
      const isValid = verifyGithubSignature(rawBody, signature, rawSecret);
      if (!isValid) {
        this.logger.error(`Invalid webhook signature for repo ${repoFullName}`);
        throw new UnauthorizedException('Invalid GitHub webhook HMAC signature');
      }
    }

    // 4. Record Webhook Event in Database
    const webhookRecord = await this.prisma.webhookEvent.create({
      data: {
        deliveryId,
        event,
        repositoryId: repo?.id || null,
        payload: payload,
        processed: false,
      },
    });

    // 5. Asynchronous Processing (Decoupled execution)
    setImmediate(async () => {
      try {
        await this.processGithubEvent(event, payload, repo);
        await this.prisma.webhookEvent.update({
          where: { id: webhookRecord.id },
          data: { processed: true },
        });
      } catch (err: any) {
        this.logger.error(`Error processing webhook ${deliveryId}: ${err.message}`, err.stack);
        await this.prisma.webhookEvent.update({
          where: { id: webhookRecord.id },
          data: { error: err.message },
        });
      }
    });

    return { status: 'accepted', deliveryId };
  }

  private async processGithubEvent(event: string, payload: any, repo: any) {
    if (!repo || !repo.isActive) {
      this.logger.log(`Repository ${payload.repository?.full_name} not registered or inactive. Skipping commit sync.`);
      return;
    }

    if (event === 'push') {
      const ref = payload.ref || '';
      const branch = ref.replace('refs/heads/', '');
      const commits = payload.commits || [];

      this.logger.log(`Processing push event on ${repo.fullName} branch ${branch} with ${commits.length} commits`);

      for (const c of commits) {
        // Upsert commit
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
            changedFiles: [...(c.added || []), ...(c.modified || []), ...(c.removed || [])],
            additions: 0,
            deletions: 0,
          },
          update: {
            message: c.message,
            branch,
          },
        });

        // Trigger AI analysis and decision pipeline
        await this.syncDispatcher.processCommit(commitRecord.id);
      }
    } else if (event === 'pull_request') {
      const pr = payload.pull_request;
      const action = payload.action;
      this.logger.log(`Processing pull_request event "${action}" for PR #${pr.number}: "${pr.title}"`);
      
      // If PR opened or synchronized or merged, handle head commit
      if (['opened', 'synchronize', 'closed'].includes(action) && pr.head?.sha) {
        const commitRecord = await this.prisma.commit.upsert({
          where: { sha: pr.head.sha },
          create: {
            sha: pr.head.sha,
            message: `PR #${pr.number}: ${pr.title}\n\n${pr.body || ''}`,
            authorName: pr.user?.login,
            branch: pr.head?.ref || 'unknown',
            url: pr.html_url,
            repositoryId: repo.id,
            changedFiles: [],
            additions: pr.additions || 0,
            deletions: pr.deletions || 0,
          },
          update: {
            message: `PR #${pr.number}: ${pr.title}\n\n${pr.body || ''}`,
          },
        });

        await this.syncDispatcher.processCommit(commitRecord.id);
      }
    }
  }
}
