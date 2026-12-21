import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './modules/health/health.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { AIModule } from './modules/ai/ai.module';
import { DecisionModule } from './modules/decision/decision.module';
import { ClickUpModule } from './modules/clickup/clickup.module';
import { SyncModule } from './modules/sync/sync.module';
import { RepositoriesModule } from './modules/repositories/repositories.module';
import { ReviewModule } from './modules/review/review.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { LogsModule } from './modules/logs/logs.module';
import { SettingsModule } from './modules/settings/settings.module';
import { AuthModule } from './modules/auth/auth.module';
import { ApiAuthGuard } from './common/security/api-auth.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    HealthModule,
    AIModule,
    DecisionModule,
    ClickUpModule,
    SyncModule,
    WebhooksModule,
    RepositoriesModule,
    ReviewModule,
    DashboardModule,
    LogsModule,
    SettingsModule,
    AuthModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ApiAuthGuard,
    },
  ],
})
export class AppModule {}
