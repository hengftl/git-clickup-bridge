import { Module } from '@nestjs/common';
import { SettingsController } from './settings.controller';
import { AIModule } from '../ai/ai.module';

@Module({
  imports: [AIModule],
  controllers: [SettingsController],
})
export class SettingsModule {}
