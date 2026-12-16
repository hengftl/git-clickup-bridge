import * as crypto from 'crypto';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { WebhooksController } from './webhooks.controller';

describe('WebhooksController', () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
  });

  const makeController = () => {
    const prisma: any = {
      webhookEvent: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'wh-1' }),
      },
      repository: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
    };
    const webhooksService: any = {
      enqueueProcessing: jest.fn(),
      processWebhookRecord: jest.fn(),
      recoverPendingWebhooks: jest.fn().mockResolvedValue(0),
    };
    return {
      prisma,
      webhooksService,
      controller: new WebhooksController(prisma, webhooksService),
    };
  };

  it('should reject webhooks missing X-GitHub-Delivery header', async () => {
    const { controller } = makeController();
    await expect(
      controller.handleGithubWebhook('', 'push', '', {}, {} as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('should ignore duplicate delivery IDs idempotently', async () => {
    const { prisma, webhooksService, controller } = makeController();
    prisma.webhookEvent.findUnique.mockResolvedValue({ id: 'wh-existing', deliveryId: 'del-1' });

    const res = await controller.handleGithubWebhook('del-1', 'push', '', {}, {} as any);
    expect(res).toEqual({ status: 'duplicate_ignored', deliveryId: 'del-1' });
    expect(webhooksService.enqueueProcessing).not.toHaveBeenCalled();
  });

  it('should verify HMAC using fallback GITHUB_WEBHOOK_SECRET', async () => {
    process.env.GITHUB_WEBHOOK_SECRET = 'global-secret-xyz';
    const { webhooksService, controller } = makeController();

    const payload = { repository: { full_name: 'acme/app' }, commits: [] };
    const rawBody = Buffer.from(JSON.stringify(payload));
    const validSig = 'sha256=' + crypto.createHmac('sha256', 'global-secret-xyz').update(rawBody).digest('hex');

    await expect(
      controller.handleGithubWebhook('del-bad', 'push', 'sha256=invalid', payload, { rawBody } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const ok = await controller.handleGithubWebhook('del-ok', 'push', validSig, payload, { rawBody } as any);
    expect(ok).toEqual({ status: 'accepted', deliveryId: 'del-ok' });
    expect(webhooksService.enqueueProcessing).toHaveBeenCalledWith('wh-1');
  });

  it('should reject unsigned webhooks in production when no secret is configured', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.GITHUB_WEBHOOK_SECRET;
    const { controller } = makeController();

    await expect(
      controller.handleGithubWebhook('del-prod', 'push', '', { repository: { full_name: 'acme/app' } }, {} as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
