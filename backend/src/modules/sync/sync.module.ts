import { Module } from '@nestjs/common';
import { SyncDispatcherService } from './sync-dispatcher.service';
import { ClickUpModule } from '../clickup/clickup.module';
import { AIModule } from '../ai/ai.module';
import { DecisionModule } from '../decision/decision.module';

@Module({
  imports: [ClickUpModule, AIModule, DecisionModule],
  providers: [SyncDispatcherService],
  exports: [SyncDispatcherService],
})
export class SyncModule {}
