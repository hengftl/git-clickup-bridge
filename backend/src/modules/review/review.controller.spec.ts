import { ConflictException } from '@nestjs/common';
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
