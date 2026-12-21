import { ConflictException, NotFoundException } from '@nestjs/common';
import { ActionDecision, SuggestionStatus } from '@prisma/client';
import { ReviewController } from './review.controller';

describe('ReviewController.approveSuggestion', () => {
  const makeController = (status: SuggestionStatus, claimedCount: number) => {
    const prisma: any = {
      taskSuggestion: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'sug-1',
          status,
          repository: { config: { targetListId: 'list-1' } },
        }),
        updateMany: jest.fn().mockResolvedValue({ count: claimedCount }),
      },
    };
    const syncDispatcher: any = { executeClickUpSync: jest.fn().mockResolvedValue(undefined) };
    return { prisma, syncDispatcher, controller: new ReviewController(prisma, syncDispatcher) };
  };

  it('approves and syncs a pending suggestion', async () => {
    const { prisma, syncDispatcher, controller } = makeController(SuggestionStatus.PENDING_REVIEW, 1);
    await controller.approveSuggestion('sug-1', {} as any);
    expect(prisma.taskSuggestion.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'sug-1',
        status: { in: [SuggestionStatus.PENDING_REVIEW, SuggestionStatus.FAILED] },
      },
      data: { status: SuggestionStatus.APPROVED },
    });
    expect(syncDispatcher.executeClickUpSync).toHaveBeenCalledWith('sug-1', 'list-1');
  });

  it('passes the ClickUp failure reason on instead of a bare 500', async () => {
    const { syncDispatcher, controller } = makeController(SuggestionStatus.FAILED, 1);
    syncDispatcher.executeClickUpSync.mockRejectedValue(new Error('ClickUp API Error 401: Token invalid'));

    await expect(controller.approveSuggestion('sug-1', {} as any)).rejects.toMatchObject({
      status: 502,
      message: 'ClickUp sync failed: ClickUp API Error 401: Token invalid',
    });
  });

  it('approves an update to an existing task even when the repository has no list', async () => {
    const { prisma, syncDispatcher, controller } = makeController(SuggestionStatus.PENDING_REVIEW, 1);
    prisma.taskSuggestion.findUnique.mockResolvedValue({
      id: 'sug-1',
      status: SuggestionStatus.PENDING_REVIEW,
      action: ActionDecision.UPDATE_TASK,
      targetClickUpTaskId: '86b2x1y3z',
      repository: { config: { targetListId: null } },
    });

    await controller.approveSuggestion('sug-1', {} as any);
    expect(syncDispatcher.executeClickUpSync).toHaveBeenCalledWith('sug-1', '');
  });

  it('still requires a list to create a new task', async () => {
    const { prisma, controller } = makeController(SuggestionStatus.PENDING_REVIEW, 1);
    prisma.taskSuggestion.findUnique.mockResolvedValue({
      id: 'sug-1',
      status: SuggestionStatus.PENDING_REVIEW,
      action: ActionDecision.CREATE_TASK,
      repository: { config: { targetListId: null } },
    });

    await expect(controller.approveSuggestion('sug-1', {} as any)).rejects.toThrow(/List ID is required/);
  });

  it('refuses to approve an already synced suggestion (no duplicate task)', async () => {
    const { syncDispatcher, controller } = makeController(SuggestionStatus.SYNCED, 0);
    await expect(controller.approveSuggestion('sug-1', {} as any)).rejects.toBeInstanceOf(ConflictException);
    expect(syncDispatcher.executeClickUpSync).not.toHaveBeenCalled();
  });
});

describe('ReviewController.approvePendingForRepository', () => {
  const makeController = (repo: any, pending: any[]) => {
    const prisma: any = {
      repository: {
        findUnique: jest.fn().mockResolvedValue(repo),
      },
      taskSuggestion: {
        findMany: jest.fn().mockResolvedValue(pending),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const syncDispatcher: any = { executeClickUpSync: jest.fn().mockResolvedValue(undefined) };
    return { prisma, syncDispatcher, controller: new ReviewController(prisma, syncDispatcher) };
  };

  it('throws NotFoundException when repository does not exist', async () => {
    const { controller } = makeController(null, []);
    await expect(controller.approvePendingForRepository('missing-repo')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('approves and syncs all pending suggestions for a repository', async () => {
    const { prisma, syncDispatcher, controller } = makeController(
      { id: 'repo-1', config: { targetListId: 'list-1' } },
      [
        { id: 'sug-1', action: ActionDecision.CREATE_TASK, proposedTitle: 'Task 1' },
        { id: 'sug-2', action: ActionDecision.CREATE_TASK, proposedTitle: 'Task 2' },
      ],
    );

    const res = await controller.approvePendingForRepository('repo-1', {
      auth: { kind: 'user', githubLogin: 'alice' },
    });

    expect(res).toEqual({
      repositoryId: 'repo-1',
      total: 2,
      synced: 2,
      failed: 0,
      skipped: 0,
      errors: [],
    });
    expect(prisma.taskSuggestion.updateMany).toHaveBeenCalledTimes(2);
    expect(syncDispatcher.executeClickUpSync).toHaveBeenNthCalledWith(1, 'sug-1', 'list-1');
    expect(syncDispatcher.executeClickUpSync).toHaveBeenNthCalledWith(2, 'sug-2', 'list-1');
  });

  it('skips CREATE_TASK without a list ID while still syncing updates to existing tasks', async () => {
    const { syncDispatcher, controller } = makeController(
      { id: 'repo-1', config: { targetListId: null } },
      [
        { id: 'sug-create', action: ActionDecision.CREATE_TASK, proposedTitle: 'New Task' },
        {
          id: 'sug-update',
          action: ActionDecision.UPDATE_TASK,
          targetClickUpTaskId: 'cu_123',
          proposedTitle: 'Existing Task',
        },
      ],
    );

    const res = await controller.approvePendingForRepository('repo-1');

    expect(res).toEqual({
      repositoryId: 'repo-1',
      total: 2,
      synced: 1,
      failed: 0,
      skipped: 1,
      errors: [],
    });
    expect(syncDispatcher.executeClickUpSync).toHaveBeenCalledTimes(1);
    expect(syncDispatcher.executeClickUpSync).toHaveBeenCalledWith('sug-update', '');
  });

  it('continues syncing remaining suggestions when one fails and reports errors', async () => {
    const { syncDispatcher, controller } = makeController(
      { id: 'repo-1', config: { targetListId: 'list-1' } },
      [
        { id: 'sug-1', action: ActionDecision.CREATE_TASK, proposedTitle: 'First' },
        { id: 'sug-2', action: ActionDecision.CREATE_TASK, proposedTitle: 'Second' },
      ],
    );
    syncDispatcher.executeClickUpSync
      .mockRejectedValueOnce(new Error('ClickUp rate limit'))
      .mockResolvedValueOnce(undefined);

    const res = await controller.approvePendingForRepository('repo-1');

    expect(res).toEqual({
      repositoryId: 'repo-1',
      total: 2,
      synced: 1,
      failed: 1,
      skipped: 0,
      errors: [{ suggestionId: 'sug-1', title: 'First', error: 'ClickUp rate limit' }],
    });
  });
});
