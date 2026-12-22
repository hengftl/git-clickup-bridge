import { Controller, Get, Req } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service';
import { AIService } from '../ai/ai.service';
import { webhookUrl } from '../auth/github-accounts.service';
import { GitHubOAuthService } from '../auth/github-oauth.service';

@ApiTags('Settings')
@Controller('settings')
export class SettingsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiService: AIService,
    private readonly oauth: GitHubOAuthService,
  ) {}

  @ApiOperation({ summary: 'Get current system configuration settings' })
  @Get()
  async getSettings(@Req() req?: any) {
    const hasClickUpEnv = Boolean(process.env.CLICKUP_API_TOKEN || process.env.clickup_api_token);
    const clickupIntegration = await this.prisma.integration.findUnique({
      where: { provider: 'clickup' },
    });

    const aiInfo = this.aiService.getActiveProviderInfo();

    return {
      ai: {
        provider: aiInfo.provider,
        model: aiInfo.model,
        hasApiKey: aiInfo.hasApiKey,
        geminiConfigured: aiInfo.geminiConfigured,
        openaiConfigured: aiInfo.openaiConfigured,
        baseURL:
          aiInfo.provider === 'google-gemini'
            ? 'https://generativelanguage.googleapis.com/v1beta'
            : process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
      },
      clickup: {
        isConfigured: hasClickUpEnv || Boolean(clickupIntegration?.isActive),
        source: hasClickUpEnv
          ? 'environment_variable'
          : clickupIntegration
            ? 'database'
            : 'not_configured',
      },
      github: {
        webhookUrl: webhookUrl(this.oauth.appUrl(req)),
        diffFetchConfigured: Boolean(process.env.GITHUB_TOKEN?.trim()),
        globalWebhookSecretConfigured: Boolean(process.env.GITHUB_WEBHOOK_SECRET?.trim()),
      },
      security: {
        apiAuthEnabled: Boolean(process.env.API_AUTH_TOKEN?.trim()),
      },
      system: {
        appVersion: '1.1.0',
        environment: process.env.NODE_ENV || 'development',
      },
    };
  }
}
