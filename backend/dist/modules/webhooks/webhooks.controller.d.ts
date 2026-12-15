import { PrismaService } from '../../database/prisma.service';
import { SyncDispatcherService } from '../sync/sync-dispatcher.service';
import { Request } from 'express';
export declare class WebhooksController {
    private readonly prisma;
    private readonly syncDispatcher;
    private readonly logger;
    constructor(prisma: PrismaService, syncDispatcher: SyncDispatcherService);
    handleGithubWebhook(deliveryId: string, event: string, signature: string, payload: any, req: Request): Promise<{
        status: string;
        deliveryId: string;
    }>;
    private processGithubEvent;
}
