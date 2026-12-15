import { Module } from '@nestjs/common';
import { ReviewController } from './review.controller';
import { SyncModule } from '../sync/sync.module';

@Module({
  imports: [SyncModule],
  controllers: [ReviewController],
})
export class ReviewModule {}
