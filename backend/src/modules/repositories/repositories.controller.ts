import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  Query,
  Req,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthPrincipal, MinRole, hasRole } from '../../common/security/roles';
import { GitHubAccountsService } from '../auth/github-accounts.service';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service';
import { encryptSecret } from '../../common/security/crypto.util';
import { TEST_DELIVERY_PREFIX } from '../webhooks/webhook.constants';
import { CreateRepositoryDto, UpdateRepositoryConfigDto } from './dto/repository.dto';

const REPO_OWNERSHIP_INCLUDE = {
  addedBy: { select: { id: true, githubLogin: true, name: true, avatarUrl: true } },
  githubAccount: { select: { login: true } },
};

/** Admins manage every repository; developers manage the ones they added. */
function assertCanManage(repo: { addedById: string | null; fullName: string }, auth?: AuthPrincipal) {
  if (!auth || hasRole(auth.role, Role.ADMIN)) return;
  if (auth.userId && repo.addedById === auth.userId) return;
  throw new ForbiddenException(`Only admins or the developer who added ${repo.fullName} can change it.`);
}

function sanitizeRepository<T extends { webhookSecret?: string | null }>(repo: T) {
  const { webhookSecret, ...rest } = repo;
  return {
    ...rest,
    hasWebhookSecret: Boolean(webhookSecret),
  };
}

@ApiTags('Repositories')
@Controller('repositories')
export class RepositoriesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly githubAccounts: GitHubAccountsService,
  ) {}

  @ApiOperation({ summary: 'List all registered repositories (mine=true: the ones I added)' })
  @Get()
  async findAll(@Query('mine') mine?: string, @Req() req?: any) {
    const userId: string | undefined = req?.auth?.userId;
    const repos = await this.prisma.repository.findMany({
      where: mine === 'true' ? { addedById: userId ?? '__none__' } : undefined,
      include: {
        ...REPO_OWNERSHIP_INCLUDE,
        config: true,
        _count: {
          select: {
            commits: true,
            taskSuggestions: true,
            clickupTasks: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    const lastWebhooks = await this.lastWebhookTimes(repos.map((r) => r.id));
    return repos.map((r) => ({ ...sanitizeRepository(r), lastWebhookAt: lastWebhooks.get(r.id) ?? null }));
  }

  /** When GitHub last delivered to each repository. Dashboard test events don't count. */
  private async lastWebhookTimes(repositoryIds: string[]): Promise<Map<string, Date>> {
    if (repositoryIds.length === 0) return new Map();
    const rows = await this.prisma.webhookEvent.groupBy({
      by: ['repositoryId'],
      where: {
        repositoryId: { in: repositoryIds },
        NOT: { deliveryId: { startsWith: TEST_DELIVERY_PREFIX } },
      },
      _max: { createdAt: true },
    });
    const times = new Map<string, Date>();
    for (const row of rows) {
      if (row.repositoryId && row._max.createdAt) times.set(row.repositoryId, row._max.createdAt);
    }
    return times;
  }

  @ApiOperation({ summary: 'Get repository details by ID' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const repo = await this.prisma.repository.findUnique({
      where: { id },
      include: {
        ...REPO_OWNERSHIP_INCLUDE,
        config: true,
        commits: { take: 10, orderBy: { createdAt: 'desc' } },
        taskSuggestions: { take: 10, orderBy: { createdAt: 'desc' } },
        clickupTasks: { take: 10, orderBy: { createdAt: 'desc' } },
        syncLogs: { take: 10, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!repo) throw new NotFoundException(`Repository ${id} not found`);
    return sanitizeRepository(repo);
  }

  @ApiOperation({ summary: 'Register a GitHub repository by name and webhook secret (admin)' })
  @Post()
  async create(@Body() body: CreateRepositoryDto, @Req() req?: any) {
    const existing = await this.prisma.repository.findUnique({
      where: { fullName: body.fullName },
    });
    if (existing) {
      throw new ConflictException(`Repository "${body.fullName}" is already registered.`);
    }

    const parts = body.fullName.split('/');
    const owner = parts[0] || 'unknown';
    const name = parts[1] || body.fullName;

    const encryptedSecret = body.webhookSecret ? encryptSecret(body.webhookSecret) : null;

    const repo = await this.prisma.repository.create({
      data: {
        fullName: body.fullName,
        owner,
        name,
        webhookSecret: encryptedSecret,
        addedById: req?.auth?.userId ?? null,
        config: {
          create: {
            targetListId: body.targetListId || null,
            operatingMode: 'AUTOMATIC',
            autoApproveMinScore: 0.8,
            branchFilters: ['main', 'master', 'develop'],
          },
        },
      },
      include: { config: true },
    });

    return sanitizeRepository(repo);
  }

  @ApiOperation({ summary: 'Update repository integration config' })
  @MinRole(Role.DEVELOPER)
  @Patch(':id/config')
  async updateConfig(
    @Param('id') id: string,
    @Body() body: UpdateRepositoryConfigDto,
    @Req() req?: any,
  ) {
    const repo = await this.prisma.repository.findUnique({ where: { id } });
    if (!repo) throw new NotFoundException(`Repository ${id} not found`);
    assertCanManage(repo, req?.auth);

    return this.prisma.repositoryConfig.upsert({
      where: { repositoryId: id },
      update: body,
      create: {
        repositoryId: id,
        ...body,
      },
    });
  }

  @ApiOperation({ summary: 'Toggle repository active state' })
  @MinRole(Role.DEVELOPER)
  @Patch(':id/toggle')
  async toggleActive(@Param('id') id: string, @Req() req?: any) {
    const repo = await this.prisma.repository.findUnique({ where: { id } });
    if (!repo) throw new NotFoundException('Repository not found');
    assertCanManage(repo, req?.auth);

    const updated = await this.prisma.repository.update({
      where: { id },
      data: { isActive: !repo.isActive },
    });
    return sanitizeRepository(updated);
  }

  @ApiOperation({ summary: 'Delete a registered repository' })
  @MinRole(Role.DEVELOPER)
  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req?: any) {
    const repo = await this.prisma.repository.findUnique({ where: { id } });
    if (!repo) throw new NotFoundException('Repository not found');
    assertCanManage(repo, req?.auth);

    // Take down the webhook GCB created, so GitHub stops sending deliveries that would fail
    await this.githubAccounts.removeWebhookFor(repo);

    const deleted = await this.prisma.repository.delete({ where: { id } });
    return sanitizeRepository(deleted);
  }
}
