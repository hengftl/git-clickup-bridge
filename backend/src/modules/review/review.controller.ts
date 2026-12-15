import { Controller, Get, Post, Patch, Param, Body, Query, NotFoundException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service';
import { SyncDispatcherService } from '../sync/sync-dispatcher.service';
import { SuggestionStatus } from '@prisma/client';

@ApiTags('Task Review')
@Controller('review')
export class ReviewController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly syncDispatcher: SyncDispatcherService,
  ) {}

  @ApiOperation({ summary: 'List task suggestions pending review or all' })
  @Get('suggestions')
  async getSuggestions(
    @Query('status') status?: SuggestionStatus,
    @Query('repoId') repoId?: string,
  ) {
    const where: any = {};
    if (status) where.status = status;
    if (repoId) where.repositoryId = repoId;

    return this.prisma.taskSuggestion.findMany({
      where,
      include: {
        repository: true,
        commit: true,
        analysis: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  @ApiOperation({ summary: 'Get suggestion details' })
  @Get('suggestions/:id')
  async getSuggestion(@Param('id') id: string) {
    const s = await this.prisma.taskSuggestion.findUnique({
      where: { id },
      include: {
        repository: { include: { config: true } },
        commit: true,
        analysis: true,
        syncLogs: true,
      },
    });
    if (!s) throw new NotFoundException('Suggestion not found');
    return s;
  }

  @ApiOperation({ summary: 'Edit proposed title or description before approval' })
  @Patch('suggestions/:id')
  async updateSuggestion(
    @Param('id') id: string,
    @Body() body: { proposedTitle?: string; proposedDescription?: string; targetClickUpTaskId?: string },
  ) {
    return this.prisma.taskSuggestion.update({
      where: { id },
      data: body,
    });
  }

  @ApiOperation({ summary: 'Approve suggestion and trigger ClickUp sync' })
  @Post('suggestions/:id/approve')
  async approveSuggestion(
    @Param('id') id: string,
    @Body('listId') listId?: string,
  ) {
    const suggestion = await this.prisma.taskSuggestion.findUnique({
      where: { id },
      include: { repository: { include: { config: true } } },
    });
    if (!suggestion) throw new NotFoundException('Suggestion not found');

    const targetListId = listId || suggestion.repository.config?.targetListId;
    if (!targetListId) {
      throw new Error('Target ClickUp List ID is required for synchronization.');
    }

    // Update status to APPROVED
    await this.prisma.taskSuggestion.update({
      where: { id },
      data: { status: SuggestionStatus.APPROVED },
    });

    // Execute sync
    await this.syncDispatcher.executeClickUpSync(suggestion.id, targetListId);

    return this.prisma.taskSuggestion.findUnique({
      where: { id },
      include: { syncLogs: true },
    });
  }

  @ApiOperation({ summary: 'Reject suggestion' })
  @Post('suggestions/:id/reject')
  async rejectSuggestion(@Param('id') id: string, @Body('reason') reason?: string) {
    return this.prisma.taskSuggestion.update({
      where: { id },
      data: {
        status: SuggestionStatus.REJECTED,
        reviewNotes: reason || 'Rejected by user',
      },
    });
  }
}
