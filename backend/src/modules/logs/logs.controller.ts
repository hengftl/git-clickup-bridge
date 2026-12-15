import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service';

@ApiTags('Logs')
@Controller('logs')
export class LogsController {
  constructor(private readonly prisma: PrismaService) {}

  @ApiOperation({ summary: 'Get synchronization logs' })
  @Get('sync')
  async getSyncLogs(@Query('limit') limit = 50) {
    return this.prisma.syncLog.findMany({
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        repository: true,
        suggestion: true,
      },
    });
  }

  @ApiOperation({ summary: 'Get webhook ingestion event logs' })
  @Get('webhooks')
  async getWebhookLogs(@Query('limit') limit = 50) {
    return this.prisma.webhookEvent.findMany({
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        repository: true,
      },
    });
  }

  @ApiOperation({ summary: 'Get audit logs' })
  @Get('audit')
  async getAuditLogs(@Query('limit') limit = 50) {
    return this.prisma.auditLog.findMany({
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        user: true,
      },
    });
  }
}
