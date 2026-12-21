import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  NotFoundException,
  BadRequestException,
  ConflictException,
  BadGatewayException,
  ForbiddenException,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service';
import { SyncDispatcherService } from '../sync/sync-dispatcher.service';
import { ActionDecision, Role, SuggestionStatus } from '@prisma/client';
import { MinRole, hasRole } from '../../common/security/roles';

/** Who reviewed: the GitHub login, or "api-token" for scripts. */
function reviewerName(req: any): string | undefined {
  const auth = req?.auth;
  if (!auth) return undefined;
  return auth.githubLogin || auth.kind;
}
import {
  ApproveSuggestionDto,
  RejectSuggestionDto,
  UpdateSuggestionDto,
} from './dto/review.dto';

const REPO_PUBLIC_SELECT = {
  id: true,
  fullName: true,
  name: true,
  owner: true,
  addedById: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
};

const REPO_CONFIG_SUMMARY_SELECT = {
  operatingMode: true,
  targetListId: true,
  autoApproveMinScore: true,
};

@ApiTags('Task Review')
@Controller('review')
export class ReviewController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly syncDispatcher: SyncDispatcherService,
  ) {}

  @ApiOperation({
    summary:
      'List task suggestions (mine=true: only commits by my linked GitHub accounts or in repositories I added)',
  })
  @Get('suggestions')
  async getSuggestions(
    @Query('status') status?: SuggestionStatus,
    @Query('repoId') repoId?: string,
    @Query('mine') mine?: string,
    @Req() req?: any,
  ) {
    const where: any = {};
    if (status) where.status = status;
    if (repoId) where.repositoryId = repoId;
    if (mine === 'true') where.OR = await this.mineFilter(req?.auth?.userId);

    return this.prisma.taskSuggestion.findMany({
      where,
      include: {
        repository: {
          select: {
            ...REPO_PUBLIC_SELECT,
            config: { select: REPO_CONFIG_SUMMARY_SELECT },
          },
        },
        commit: true,
        analysis: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  /** "Mine": authored by any of my linked GitHub accounts (login or email), or in my repositories. */
  private async mineFilter(userId?: string): Promise<any[]> {
    if (!userId) return [{ id: '__none__' }];
    const accounts = await this.prisma.gitHubAccount.findMany({
      where: { userId },
      select: { login: true, email: true },
    });
    const logins = accounts.map((a) => a.login);
    const emails = accounts.map((a) => a.email).filter((e): e is string => Boolean(e));
    return [
      { repository: { addedById: userId } },
      ...logins.map((login) => ({ commit: { authorLogin: { equals: login, mode: 'insensitive' } } })),
      ...(emails.length ? [{ commit: { authorEmail: { in: emails, mode: 'insensitive' } } }] : []),
    ];
  }

  @ApiOperation({ summary: 'Get suggestion details' })
  @Get('suggestions/:id')
  async getSuggestion(@Param('id') id: string) {
    const s = await this.prisma.taskSuggestion.findUnique({
      where: { id },
      include: {
        repository: { select: { ...REPO_PUBLIC_SELECT, config: true } },
        commit: true,
        analysis: true,
        syncLogs: true,
      },
    });
    if (!s) throw new NotFoundException('Suggestion not found');
    return s;
  }

  @ApiOperation({ summary: 'Edit proposed title or description before approval' })
  @MinRole(Role.DEVELOPER)
  @Patch('suggestions/:id')
  async updateSuggestion(@Param('id') id: string, @Body() body: UpdateSuggestionDto) {
    const existing = await this.prisma.taskSuggestion.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Suggestion not found');

    return this.prisma.taskSuggestion.update({
      where: { id },
      data: body,
    });
  }

  @ApiOperation({ summary: 'Approve suggestion and trigger ClickUp sync' })
  @MinRole(Role.DEVELOPER)
  @Post('suggestions/:id/approve')
  async approveSuggestion(
    @Param('id') id: string,
    @Body() body: ApproveSuggestionDto,
    @Req() req?: any,
  ) {
    // Sending a task to a different list than the repository's is an admin decision
    if (body?.listId && req?.auth && !hasRole(req.auth.role, Role.ADMIN)) {
      throw new ForbiddenException('Only admins can choose a different ClickUp list when approving.');
    }

    const suggestion = await this.prisma.taskSuggestion.findUnique({
      where: { id },
      include: { repository: { include: { config: true } } },
    });
    if (!suggestion) throw new NotFoundException('Suggestion not found');

    // A list is only needed to create a task; an update or comment goes to an existing one
    const updatesExistingTask =
      Boolean(suggestion.targetClickUpTaskId) &&
      (suggestion.action === ActionDecision.UPDATE_TASK || suggestion.action === ActionDecision.ADD_ACTIVITY);
    const targetListId = body?.listId || suggestion.repository.config?.targetListId || '';
    if (!targetListId && !updatesExistingTask) {
      throw new BadRequestException('Target ClickUp List ID is required for synchronization.');
    }

    // Atomically claim the suggestion: only PENDING_REVIEW (or a FAILED retry) can be approved.
    // This stops a double-click or a re-approve of a SYNCED suggestion from creating a second task.
    const claimed = await this.prisma.taskSuggestion.updateMany({
      where: {
        id,
        status: { in: [SuggestionStatus.PENDING_REVIEW, SuggestionStatus.FAILED] },
      },
      data: { status: SuggestionStatus.APPROVED, reviewedBy: reviewerName(req) },
    });
    if (claimed.count === 0) {
      throw new ConflictException(
        `Suggestion cannot be approved from status ${suggestion.status}. Only pending or failed suggestions can be approved.`,
      );
    }

    // Execute sync. On failure the suggestion is marked FAILED (and can be approved again);
    // pass the reason on instead of a bare "Internal server error".
    try {
      await this.syncDispatcher.executeClickUpSync(suggestion.id, targetListId);
    } catch (err: any) {
      throw new BadGatewayException(`ClickUp sync failed: ${err?.message || 'unknown error'}`);
    }

    return this.prisma.taskSuggestion.findUnique({
      where: { id },
      include: { syncLogs: true },
    });
  }

  @ApiOperation({ summary: 'Approve and sync all pending suggestions for a repository' })
  @MinRole(Role.DEVELOPER)
  @Post('repositories/:repoId/approve-pending')
  async approvePendingForRepository(@Param('repoId') repoId: string, @Req() req?: any) {
    const repo = await this.prisma.repository.findUnique({
      where: { id: repoId },
      include: { config: true },
    });
    if (!repo) throw new NotFoundException(`Repository ${repoId} not found`);

    const pending = await this.prisma.taskSuggestion.findMany({
      where: {
        repositoryId: repoId,
        status: SuggestionStatus.PENDING_REVIEW,
        action: { not: ActionDecision.IGNORE },
      },
      orderBy: { createdAt: 'asc' },
    });

    const configuredListId = repo.config?.targetListId || '';
    const reviewer = reviewerName(req);

    let synced = 0;
    let failed = 0;
    let skipped = 0;
    const errors: Array<{ suggestionId: string; title: string; error: string }> = [];

    for (const suggestion of pending) {
      const updatesExistingTask =
        Boolean(suggestion.targetClickUpTaskId) &&
        (suggestion.action === ActionDecision.UPDATE_TASK || suggestion.action === ActionDecision.ADD_ACTIVITY);

      if (!configuredListId && !updatesExistingTask) {
        skipped += 1;
        continue;
      }

      const claimed = await this.prisma.taskSuggestion.updateMany({
        where: {
          id: suggestion.id,
          status: SuggestionStatus.PENDING_REVIEW,
        },
        data: { status: SuggestionStatus.APPROVED, reviewedBy: reviewer },
      });
      if (claimed.count === 0) continue;

      try {
        await this.syncDispatcher.executeClickUpSync(suggestion.id, configuredListId);
        synced += 1;
      } catch (err: any) {
        failed += 1;
        errors.push({
          suggestionId: suggestion.id,
          title: suggestion.proposedTitle,
          error: err?.message || 'unknown error',
        });
      }
    }

    return {
      repositoryId: repoId,
      total: pending.length,
      synced,
      failed,
      skipped,
      errors,
    };
  }

  @ApiOperation({ summary: 'Reject suggestion' })
  @MinRole(Role.DEVELOPER)
  @Post('suggestions/:id/reject')
  async rejectSuggestion(
    @Param('id') id: string,
    @Body() body: RejectSuggestionDto,
    @Req() req?: any,
  ) {
    const existing = await this.prisma.taskSuggestion.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Suggestion not found');

    return this.prisma.taskSuggestion.update({
      where: { id },
      data: {
        status: SuggestionStatus.REJECTED,
        reviewNotes: body?.reason || 'Rejected by user',
        reviewedBy: reviewerName(req),
      },
    });
  }
}
