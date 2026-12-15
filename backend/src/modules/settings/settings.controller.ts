import { Controller, Get, Patch, Body } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service';

@ApiTags('Settings')
@Controller('settings')
export class SettingsController {
  constructor(private readonly prisma: PrismaService) {}

  @ApiOperation({ summary: 'Get current system configuration settings' })
  @Get()
  async getSettings() {
    const hasClickUpEnv = Boolean(process.env.CLICKUP_API_TOKEN || process.env.clickup_api_token);
    const clickupIntegration = await this.prisma.integration.findUnique({
      where: { provider: 'clickup' },
    });

    const hasOpenAIKey = Boolean(process.env.OPENAI_API_KEY);

    return {
      ai: {
        provider: 'openai-compatible',
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        hasApiKey: hasOpenAIKey,
        baseURL: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
      },
      clickup: {
        isConfigured: hasClickUpEnv || Boolean(clickupIntegration?.isActive),
        source: hasClickUpEnv ? 'environment_variable' : clickupIntegration ? 'database' : 'not_configured',
      },
      system: {
        appVersion: '1.0.0',
        environment: process.env.NODE_ENV || 'development',
      },
    };
  }
}
