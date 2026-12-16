import { ActionDecision, SuggestionStatus } from '@prisma/client';
import { SyncDispatcherService } from './sync-dispatcher.service';

describe('SyncDispatcherService', () => {
  const makeMocks = () => {
    const prisma: any = {
      taskSuggestion: {
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      clickUpTask: {
        findFirst: jest.fn(),
        upsert: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({}),
      },
      syncLog: {
        create: jest.fn().mockResolvedValue({}),
      },
    };
    const clickUpService: any = {
      createTask: jest.fn().mockResolvedValue({ id: 'cu_new_1', url: 'https://app.clickup.com/t/cu_new_1' }),
      addComment: jest.fn().mockResolvedValue({}),
      getTasksInList: jest.fn().mockResolvedValue([]),
    };
    const aiService: any = { analyze: jest.fn() };
    const decisionEngine: any = { evaluate: jest.fn() };

    const service = new SyncDispatcherService(prisma, clickUpService, aiService, decisionEngine);
    return { prisma, clickUpService, service };
  };

  it('should post an activity comment when action is ADD_ACTIVITY and a recent task exists', async () => {
    const { prisma, clickUpService, service } = makeMocks();
    prisma.taskSuggestion.findUnique.mockResolvedValue({
      id: 'sug-1',
      repositoryId: 'repo-1',
      action: ActionDecision.ADD_ACTIVITY,
      proposedTitle: 'Tweak docs typo',
      proposedDescription: 'Fixed minor typo',
      targetClickUpTaskId: null,
      commit: { sha: '1234567890', message: 'docs: typo', authorName: 'dev', repository: { id: 'repo-1' } },
      analysis: { suggestedPriority: 'LOW', affectedModules: [] },
    });
    prisma.clickUpTask.findFirst.mockResolvedValue({ clickUpId: 'cu_existing_9' });

    await service.executeClickUpSync('sug-1', 'list-1');

    expect(clickUpService.addComment).toHaveBeenCalledWith(
      'cu_existing_9',
      expect.stringContaining('Activity via Git-ClickUp Bridge'),
    );
    expect(prisma.taskSuggestion.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'sug-1' },
        data: expect.objectContaining({ status: SuggestionStatus.SYNCED, clickupTaskId: 'cu_existing_9' }),
      }),
    );
  });

  it('should fall back to creating a task when UPDATE_TASK has no targetClickUpTaskId', async () => {
    const { prisma, clickUpService, service } = makeMocks();
    prisma.taskSuggestion.findUnique.mockResolvedValue({
      id: 'sug-2',
      repositoryId: 'repo-1',
      action: ActionDecision.UPDATE_TASK,
      proposedTitle: 'Refactor auth middleware',
      proposedDescription: 'Detailed refactor',
      targetClickUpTaskId: null,
      commit: { sha: 'abcdef1234', message: 'refactor(auth): clean up', authorName: 'dev', repository: { id: 'repo-1' } },
      analysis: { suggestedPriority: 'NORMAL', affectedModules: ['auth'] },
    });

    await service.executeClickUpSync('sug-2', 'list-1');

    expect(clickUpService.createTask).toHaveBeenCalledWith(
      'list-1',
      expect.objectContaining({ name: 'Refactor auth middleware' }),
    );
    expect(prisma.taskSuggestion.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'sug-2' },
        data: expect.objectContaining({ status: SuggestionStatus.SYNCED, clickupTaskId: 'cu_new_1' }),
      }),
    );
  });
});
