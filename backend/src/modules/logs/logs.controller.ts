import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service';
import { Role } from '@prisma/client';
import { MinRole } from '../../common/security/roles';

const REPO_PUBLIC_SELECT = {
  id: true,
  fullName: true,
  name: true,
  owner: true,
  isActive: true,
};

function parseLimit(raw: string | number | undefined, fallback = 50): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(200, Math.floor(n));
}

@ApiTags('Logs')
@Controller('logs')
export class LogsController {
  constructor(private readonly prisma: PrismaService) {}

  @ApiOperation({ summary: 'Get synchronization logs' })
  @Get('sync')
  async getSyncLogs(@Query('limit') limit?: string) {
    return this.prisma.syncLog.findMany({
      take: parseLimit(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        repository: { select: REPO_PUBLIC_SELECT },
        suggestion: true,
      },
    });
  }

  @ApiOperation({ summary: 'Get webhook ingestion event logs' })
  @Get('webhooks')
  async getWebhookLogs(@Query('limit') limit?: string) {
    return this.prisma.webhookEvent.findMany({
      take: parseLimit(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        repository: { select: REPO_PUBLIC_SELECT },
      },
    });
  }

  @ApiOperation({ summary: 'Get audit logs' })
  @MinRole(Role.ADMIN) // Includes sign-in IP addresses
  @Get('audit')
  async getAuditLogs(@Query('limit') limit?: string) {
    return this.prisma.auditLog.findMany({
      take: parseLimit(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
          },
        },
      },
    });
  }
}
