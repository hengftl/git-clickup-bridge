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
  Optional,
  InternalServerErrorException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service';
import { verifyGithubSignature, decryptSecret } from '../../common/security/crypto.util';
import { Public } from '../../common/security/public.decorator';
import { WebhooksService } from './webhooks.service';
import { TEST_DELIVERY_PREFIX } from './webhook.constants';
import { GitHubCatchUpService } from './github-catchup.service';
import { TriggerTestWebhookDto } from './dto/webhook.dto';
import { Request } from 'express';

@ApiTags('Webhooks')
@Controller('webhooks')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly webhooksService: WebhooksService,
    @Optional() private readonly catchUpService?: GitHubCatchUpService,
  ) {}

  @Public()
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
    const repoFullName = payload?.repository?.full_name;
    const repo = repoFullName
      ? await this.prisma.repository.findUnique({
          where: { fullName: repoFullName },
          include: { config: true },
        })
      : null;

    // 3. Signature Verification (per-repo secret, falling back to global GITHUB_WEBHOOK_SECRET)
    const fallbackGlobalSecret = process.env.GITHUB_WEBHOOK_SECRET?.trim();
    let expectedSecret: string | undefined;
    try {
      expectedSecret = repo?.webhookSecret ? decryptSecret(repo.webhookSecret) : fallbackGlobalSecret;
    } catch (err: any) {
      this.logger.error(
        `Webhook secret for ${repoFullName} can't be decrypted: ${err.message} Register the repository again with its webhook secret.`,
      );
      throw new InternalServerErrorException(
        'The webhook secret saved for this repository cannot be decrypted (ENCRYPTION_KEY changed). Register the repository again with its webhook secret.',
      );
    }

    if (expectedSecret) {
      const rawBody = (req as any).rawBody || JSON.stringify(payload);
      const isValid = verifyGithubSignature(rawBody, signature, expectedSecret);
      if (!isValid) {
        this.logger.error(`Invalid webhook signature for repo ${repoFullName || 'unknown'}`);
        throw new UnauthorizedException('Invalid GitHub webhook HMAC signature');
      }
    } else if (process.env.NODE_ENV === 'production') {
      this.logger.error(
        `Rejected unsigned webhook for ${repoFullName || 'unknown'}: no repository or global GITHUB_WEBHOOK_SECRET configured in production.`,
      );
      throw new UnauthorizedException('Webhook secret is not configured.');
    }

    // 4. Record Webhook Event in Database (durable persistence)
    const webhookRecord = await this.prisma.webhookEvent.create({
      data: {
        deliveryId,
        event: event || 'unknown',
        repositoryId: repo?.id || null,
        payload,
        processed: false,
      },
    });

    // 5. Asynchronous Processing (durable via WebhookEvent recovery on restart)
    this.webhooksService.enqueueProcessing(webhookRecord.id);

    return { status: 'accepted', deliveryId };
  }

  @Post('test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trigger a simulated push webhook from the authenticated dashboard' })
  async triggerTestWebhook(@Body() body: TriggerTestWebhookDto) {
    const repo = body?.repositoryFullName
      ? await this.prisma.repository.findUnique({
          where: { fullName: body.repositoryFullName },
          include: { config: true },
        })
      : await this.prisma.repository.findFirst({
          where: { isActive: true },
          include: { config: true },
          orderBy: { createdAt: 'desc' },
        });

    if (!repo) {
      throw new BadRequestException(
        'No active repository found. Please register a repository before triggering a test webhook.',
      );
    }

    const deliveryId = `${TEST_DELIVERY_PREFIX}${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const randomSha =
      'c0ffee' + Math.floor(Math.random() * 900000000 + 100000000).toString(16).padStart(8, '0');

    const payload = {
      ref: `refs/heads/${repo.config?.branchFilters?.[0] || 'main'}`,
      repository: {
        full_name: repo.fullName,
        name: repo.name,
      },
      commits: [
        {
          id: randomSha,
          message:
            'feat(auth): implement oauth2 refresh token rotation and revocation endpoints',
          author: { name: 'GCB Test Runner', email: 'test@git-clickup-bridge.local' },
          url: `https://github.com/${repo.fullName}/commit/${randomSha}`,
          added: ['src/auth/refresh.service.ts'],
          modified: ['src/auth/auth.controller.ts'],
          removed: [],
        },
      ],
    };

    const webhookRecord = await this.prisma.webhookEvent.create({
      data: {
        deliveryId,
        event: 'push',
        repositoryId: repo.id,
        payload,
        processed: false,
      },
    });

    await this.webhooksService.processWebhookRecord(webhookRecord.id);

    return {
      status: 'processed',
      deliveryId,
      repository: repo.fullName,
      commitSha: randomSha,
    };
  }

  @Post('retry-pending')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retry unprocessed or failed webhook events' })
  async retryPendingWebhooks() {
    const retried = await this.webhooksService.recoverPendingWebhooks(true);
    return { status: 'ok', retriedCount: retried };
  }

  @Post('catch-up')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Fetch recent commits from GitHub and process any whose webhooks were missed',
  })
  async catchUp() {
    if (!this.catchUpService) {
      throw new BadRequestException('GitHub catch-up is not available.');
    }
    return this.catchUpService.runCatchUp();
  }
}
