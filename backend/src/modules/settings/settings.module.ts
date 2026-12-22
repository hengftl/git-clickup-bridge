import { Module } from '@nestjs/common';
import { SettingsController } from './settings.controller';
import { AIModule } from '../ai/ai.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AIModule, AuthModule],
  controllers: [SettingsController],
})
export class SettingsModule {}
