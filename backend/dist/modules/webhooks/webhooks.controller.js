"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var WebhooksController_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebhooksController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const prisma_service_1 = require("../../database/prisma.service");
const crypto_util_1 = require("../../common/security/crypto.util");
const sync_dispatcher_service_1 = require("../sync/sync-dispatcher.service");
let WebhooksController = WebhooksController_1 = class WebhooksController {
    prisma;
    syncDispatcher;
    logger = new common_1.Logger(WebhooksController_1.name);
    constructor(prisma, syncDispatcher) {
        this.prisma = prisma;
        this.syncDispatcher = syncDispatcher;
    }
    async handleGithubWebhook(deliveryId, event, signature, payload, req) {
        if (!deliveryId) {
            throw new common_1.BadRequestException('Missing X-GitHub-Delivery header');
        }
        this.logger.log(`Received GitHub webhook: event="${event}", delivery="${deliveryId}"`);
        const existingDelivery = await this.prisma.webhookEvent.findUnique({
            where: { deliveryId },
        });
        if (existingDelivery) {
            this.logger.warn(`Duplicate webhook event ignored: ${deliveryId}`);
            return { status: 'duplicate_ignored', deliveryId };
        }
        const repoFullName = payload.repository?.full_name;
        let repo = repoFullName
            ? await this.prisma.repository.findUnique({
                where: { fullName: repoFullName },
                include: { config: true },
            })
            : null;
        if (repo?.webhookSecret) {
            const rawSecret = (0, crypto_util_1.decryptSecret)(repo.webhookSecret);
            const rawBody = req.rawBody || JSON.stringify(payload);
            const isValid = (0, crypto_util_1.verifyGithubSignature)(rawBody, signature, rawSecret);
            if (!isValid) {
                this.logger.error(`Invalid webhook signature for repo ${repoFullName}`);
                throw new common_1.UnauthorizedException('Invalid GitHub webhook HMAC signature');
            }
        }
        const webhookRecord = await this.prisma.webhookEvent.create({
            data: {
                deliveryId,
                event,
                repositoryId: repo?.id || null,
                payload: payload,
                processed: false,
            },
        });
        setImmediate(async () => {
            try {
                await this.processGithubEvent(event, payload, repo);
                await this.prisma.webhookEvent.update({
                    where: { id: webhookRecord.id },
                    data: { processed: true },
                });
            }
            catch (err) {
                this.logger.error(`Error processing webhook ${deliveryId}: ${err.message}`, err.stack);
                await this.prisma.webhookEvent.update({
                    where: { id: webhookRecord.id },
                    data: { error: err.message },
                });
            }
        });
        return { status: 'accepted', deliveryId };
    }
    async processGithubEvent(event, payload, repo) {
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
                await this.syncDispatcher.processCommit(commitRecord.id);
            }
        }
        else if (event === 'pull_request') {
            const pr = payload.pull_request;
            const action = payload.action;
            this.logger.log(`Processing pull_request event "${action}" for PR #${pr.number}: "${pr.title}"`);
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
};
exports.WebhooksController = WebhooksController;
__decorate([
    (0, common_1.Post)('github'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, swagger_1.ApiOperation)({ summary: 'Receive GitHub Webhook Events (Push, Pull Request)' }),
    (0, swagger_1.ApiResponse)({ status: 200, description: 'Webhook received and queued for processing.' }),
    __param(0, (0, common_1.Headers)('x-github-delivery')),
    __param(1, (0, common_1.Headers)('x-github-event')),
    __param(2, (0, common_1.Headers)('x-hub-signature-256')),
    __param(3, (0, common_1.Body)()),
    __param(4, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], WebhooksController.prototype, "handleGithubWebhook", null);
exports.WebhooksController = WebhooksController = WebhooksController_1 = __decorate([
    (0, swagger_1.ApiTags)('Webhooks'),
    (0, common_1.Controller)('webhooks'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        sync_dispatcher_service_1.SyncDispatcherService])
], WebhooksController);
//# sourceMappingURL=webhooks.controller.js.map