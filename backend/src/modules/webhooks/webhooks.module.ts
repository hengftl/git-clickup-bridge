import { Module } from '@nestjs/common';
import { WebhooksController } from './webhooks.controller';
import { SyncModule } from '../sync/sync.module';

@Module({
  imports: [SyncModule],
  controllers: [WebhooksController],
})
export class WebhooksModule {}
