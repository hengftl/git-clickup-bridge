import { Module } from '@nestjs/common';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';
import { GitHubDiffService } from './github-diff.service';
import { SyncModule } from '../sync/sync.module';

@Module({
  imports: [SyncModule],
  controllers: [WebhooksController],
  providers: [WebhooksService, GitHubDiffService],
  exports: [WebhooksService, GitHubDiffService],
})
export class WebhooksModule {}
