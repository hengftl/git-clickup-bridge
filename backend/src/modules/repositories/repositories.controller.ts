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
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service';
import { encryptSecret } from '../../common/security/crypto.util';
import { CreateRepositoryDto, UpdateRepositoryConfigDto } from './dto/repository.dto';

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
  constructor(private readonly prisma: PrismaService) {}

  @ApiOperation({ summary: 'List all registered repositories' })
  @Get()
  async findAll() {
    const repos = await this.prisma.repository.findMany({
      include: {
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
    return repos.map(sanitizeRepository);
  }

  @ApiOperation({ summary: 'Get repository details by ID' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const repo = await this.prisma.repository.findUnique({
      where: { id },
      include: {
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

  @ApiOperation({ summary: 'Register a new GitHub repository' })
  @Post()
  async create(@Body() body: CreateRepositoryDto) {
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
  @Patch(':id/config')
  async updateConfig(@Param('id') id: string, @Body() body: UpdateRepositoryConfigDto) {
    const repo = await this.prisma.repository.findUnique({ where: { id } });
    if (!repo) throw new NotFoundException(`Repository ${id} not found`);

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
  @Patch(':id/toggle')
  async toggleActive(@Param('id') id: string) {
    const repo = await this.prisma.repository.findUnique({ where: { id } });
    if (!repo) throw new NotFoundException('Repository not found');

    const updated = await this.prisma.repository.update({
      where: { id },
      data: { isActive: !repo.isActive },
    });
    return sanitizeRepository(updated);
  }

  @ApiOperation({ summary: 'Delete a registered repository' })
  @Delete(':id')
  async remove(@Param('id') id: string) {
    const repo = await this.prisma.repository.findUnique({ where: { id } });
    if (!repo) throw new NotFoundException('Repository not found');

    const deleted = await this.prisma.repository.delete({ where: { id } });
    return sanitizeRepository(deleted);
  }
}
