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
    return { prisma, clickUpService, aiService, decisionEngine, service };
  };

  const commitRow = (overrides: any = {}) => ({
    id: 'c-1',
    sha: 'abcdef1234567',
    message: 'feat: add login',
    branch: 'main',
    changedFiles: [],
    additions: 1,
    deletions: 0,
    repository: {
      id: 'repo-1',
      fullName: 'acme/app',
      config: { targetListId: 'list-1', branchFilters: ['main'] },
    },
    ...overrides,
  });

  describe('processCommit idempotency', () => {
    it('does not analyze a commit that already has a suggestion', async () => {
      const { prisma, aiService, clickUpService, service } = makeMocks();
      prisma.commit = { findUnique: jest.fn().mockResolvedValue(commitRow()) };
      prisma.taskSuggestion.findFirst = jest
        .fn()
        .mockResolvedValue({ id: 'sug-old', status: SuggestionStatus.SYNCED, action: ActionDecision.CREATE_TASK });

      const res = await service.processCommit('c-1');

      expect(res).toEqual(expect.objectContaining({ id: 'sug-old' }));
      expect(aiService.analyze).not.toHaveBeenCalled();
      expect(clickUpService.createTask).not.toHaveBeenCalled();
    });

    it('retries the ClickUp sync of a FAILED suggestion instead of re-analyzing', async () => {
      const { prisma, aiService, service } = makeMocks();
      prisma.commit = { findUnique: jest.fn().mockResolvedValue(commitRow()) };
      prisma.taskSuggestion.findFirst = jest
        .fn()
        .mockResolvedValue({ id: 'sug-failed', status: SuggestionStatus.FAILED, action: ActionDecision.CREATE_TASK });
      const syncSpy = jest.spyOn(service, 'executeClickUpSync').mockResolvedValue(undefined);

      await service.processCommit('c-1');

      expect(aiService.analyze).not.toHaveBeenCalled();
      expect(syncSpy).toHaveBeenCalledWith('sug-failed', 'list-1', expect.objectContaining({ id: 'c-1' }));
    });

    it('skips unmonitored branches before calling ClickUp or the AI', async () => {
      const { prisma, aiService, clickUpService, service } = makeMocks();
      prisma.commit = { findUnique: jest.fn().mockResolvedValue(commitRow({ branch: 'feat/x' })) };
      prisma.taskSuggestion.findFirst = jest.fn().mockResolvedValue(null);

      const res = await service.processCommit('c-1');

      expect(res).toBeNull();
      expect(aiService.analyze).not.toHaveBeenCalled();
      expect(clickUpService.getTasksInList).not.toHaveBeenCalled();
    });

    it('uses filterBranch (a PR base branch) instead of the commit branch', async () => {
      const { prisma, aiService, decisionEngine, service } = makeMocks();
      prisma.commit = { findUnique: jest.fn().mockResolvedValue(commitRow({ branch: 'feat/login' })) };
      prisma.taskSuggestion.findFirst = jest.fn().mockResolvedValue(null);
      prisma.taskSuggestion.create = jest.fn().mockResolvedValue({ id: 'sug-new' });
      prisma.aIAnalysisResult = { create: jest.fn().mockResolvedValue({ id: 'an-1' }) };
      aiService.analyze.mockResolvedValue({ affectedModules: [], confidenceScore: 0.9 });
      decisionEngine.evaluate.mockReturnValue({ status: SuggestionStatus.PENDING_REVIEW });

      await service.processCommit('c-1', { filterBranch: 'main' });

      expect(aiService.analyze).toHaveBeenCalled();
      expect(decisionEngine.evaluate).toHaveBeenCalledWith(expect.anything(), expect.anything(), 'main');
    });
  });

  it('marks a commit as waiting, and suggests nothing, when the AI needs a key first', async () => {
    const { prisma, aiService, service } = makeMocks();
    prisma.commit = {
      findUnique: jest.fn().mockResolvedValue(commitRow({ branch: 'feat/login' })),
      update: jest.fn().mockResolvedValue({}),
    };
    prisma.taskSuggestion.findFirst = jest.fn().mockResolvedValue(null);
    prisma.taskSuggestion.create = jest.fn();
    aiService.analyze.mockResolvedValue(null);

    expect(await service.processCommit('c-1', { filterBranch: 'main' })).toBeNull();
    expect(prisma.commit.update).toHaveBeenCalledWith({
      where: { id: 'c-1' },
      data: { awaitingKeyBranch: 'main' },
    });
    expect(prisma.taskSuggestion.create).not.toHaveBeenCalled();
  });

  describe('commits that reference a ClickUp task', () => {
    const linkedTask = {
      id: '86b2x1y3z',
      name: 'Rotate refresh tokens',
      url: 'https://app.clickup.com/t/86b2x1y3z',
      listId: 'list-9',
    };

    const setup = (message: string, config: any = { targetListId: 'list-1', branchFilters: ['main'] }) => {
      const ctx = makeMocks();
      ctx.prisma.commit = {
        findUnique: jest.fn().mockResolvedValue(
          commitRow({ message, repository: { id: 'repo-1', fullName: 'acme/app', config } }),
        ),
      };
      ctx.prisma.taskSuggestion.findFirst = jest.fn().mockResolvedValue(null);
      ctx.prisma.taskSuggestion.create = jest
        .fn()
        .mockImplementation(({ data }) => Promise.resolve({ id: 'sug-linked', ...data }));
      ctx.clickUpService.getTask = jest.fn();
      const syncSpy = jest.spyOn(ctx.service, 'executeClickUpSync').mockResolvedValue(undefined);
      return { ...ctx, syncSpy };
    };

    it('updates the referenced task directly, without calling the AI', async () => {
      const { service, aiService, clickUpService, prisma, syncSpy } = setup('fix(auth): rotate tokens CU-86b2x1y3z');
      clickUpService.getTask.mockResolvedValue(linkedTask);

      await service.processCommit('c-1');

      expect(aiService.analyze).not.toHaveBeenCalled();
      expect(clickUpService.getTask).toHaveBeenCalledWith('86b2x1y3z');
      const data = prisma.taskSuggestion.create.mock.calls[0][0].data;
      expect(data).toEqual(
        expect.objectContaining({
          action: ActionDecision.UPDATE_TASK,
          status: SuggestionStatus.APPROVED,
          targetClickUpTaskId: '86b2x1y3z',
          proposedTitle: 'Rotate refresh tokens',
          confidenceScore: 1,
        }),
      );
      expect(syncSpy).toHaveBeenCalledWith('sug-linked', 'list-1', expect.objectContaining({ id: 'c-1' }));
    });

    it('works without a target list (updating needs none)', async () => {
      const { service, clickUpService, syncSpy } = setup('CU-86b2x1y3z wip', { branchFilters: ['main'] });
      clickUpService.getTask.mockResolvedValue(linkedTask);

      await service.processCommit('c-1');

      expect(syncSpy).toHaveBeenCalledWith('sug-linked', 'list-9', expect.anything());
    });

    it('waits for review in REVIEW mode', async () => {
      const { service, clickUpService, prisma, syncSpy } = setup('CU-86b2x1y3z wip', {
        targetListId: 'list-1',
        branchFilters: ['main'],
        operatingMode: 'REVIEW',
      });
      clickUpService.getTask.mockResolvedValue(linkedTask);

      await service.processCommit('c-1');

      expect(prisma.taskSuggestion.create.mock.calls[0][0].data.status).toBe(SuggestionStatus.PENDING_REVIEW);
      expect(syncSpy).not.toHaveBeenCalled();
    });

    it('uses the first reference that exists, skipping inaccessible ones', async () => {
      const { service, clickUpService, prisma } = setup('CU-gone12345 then CU-86b2x1y3z');
      clickUpService.getTask.mockResolvedValueOnce(null).mockResolvedValueOnce(linkedTask);

      await service.processCommit('c-1');

      expect(clickUpService.getTask).toHaveBeenCalledTimes(2);
      expect(prisma.taskSuggestion.create.mock.calls[0][0].data.targetClickUpTaskId).toBe('86b2x1y3z');
    });

    it('falls back to AI analysis when no referenced task is accessible', async () => {
      const { service, clickUpService, aiService, decisionEngine, prisma } = setup('CU-gone12345 typo');
      clickUpService.getTask.mockResolvedValue(null);
      prisma.aIAnalysisResult = { create: jest.fn().mockResolvedValue({ id: 'an-1' }) };
      aiService.analyze.mockResolvedValue({ affectedModules: [], confidenceScore: 0.9 });
      decisionEngine.evaluate.mockReturnValue({ status: SuggestionStatus.PENDING_REVIEW });

      await service.processCommit('c-1');

      expect(aiService.analyze).toHaveBeenCalled();
    });

    it('fails (so the webhook is retried) when ClickUp itself is down', async () => {
      const { service, clickUpService, aiService } = setup('CU-86b2x1y3z wip');
      clickUpService.getTask.mockRejectedValue(new Error('ClickUp API Error 503: unavailable'));

      await expect(service.processCommit('c-1')).rejects.toThrow(/503/);
      expect(aiService.analyze).not.toHaveBeenCalled();
    });
  });

  describe('executeClickUpSync safety', () => {
    it('does nothing for a suggestion that is already SYNCED', async () => {
      const { prisma, clickUpService, service } = makeMocks();
      prisma.taskSuggestion.findUnique.mockResolvedValue({
        id: 'sug-3',
        status: SuggestionStatus.SYNCED,
        action: ActionDecision.CREATE_TASK,
      });

      await service.executeClickUpSync('sug-3', 'list-1');

      expect(clickUpService.createTask).not.toHaveBeenCalled();
      expect(clickUpService.addComment).not.toHaveBeenCalled();
    });

    it('sends the description as markdown and keeps the task SYNCED if the follow-up comment fails', async () => {
      const { prisma, clickUpService, service } = makeMocks();
      prisma.taskSuggestion.findUnique.mockResolvedValue({
        id: 'sug-4',
        repositoryId: 'repo-1',
        status: SuggestionStatus.APPROVED,
        action: ActionDecision.CREATE_TASK,
        proposedTitle: 'Add login',
        proposedDescription: '## Objective\nLogin',
        commit: { sha: 'abcdef1234', message: 'feat: login', authorName: 'dev', repository: { id: 'repo-1' } },
        analysis: { suggestedPriority: 'NORMAL', affectedModules: [] },
      });
      clickUpService.addComment.mockRejectedValue(new Error('ClickUp 500'));

      await expect(service.executeClickUpSync('sug-4', 'list-1')).resolves.toBeUndefined();

      const payload = clickUpService.createTask.mock.calls[0][1];
      expect(payload.markdown_content).toContain('## Objective');
      expect(payload.description).toBeUndefined();
      const statuses = prisma.taskSuggestion.update.mock.calls.map((c: any) => c[0].data.status);
      expect(statuses).toContain(SuggestionStatus.SYNCED);
      expect(statuses).not.toContain(SuggestionStatus.FAILED);
    });
  });

  it('should post an activity comment on the target task when action is ADD_ACTIVITY', async () => {
    const { prisma, clickUpService, service } = makeMocks();
    prisma.taskSuggestion.findUnique.mockResolvedValue({
      id: 'sug-1',
      repositoryId: 'repo-1',
      action: ActionDecision.ADD_ACTIVITY,
      proposedTitle: 'Tweak docs typo',
      proposedDescription: 'Fixed minor typo',
      targetClickUpTaskId: 'cu_existing_9',
      commit: { sha: '1234567890', message: 'docs: typo', authorName: 'dev', repository: { id: 'repo-1' } },
      analysis: { suggestedPriority: 'LOW', affectedModules: [] },
    });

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

  it('should create a new task, not comment on the latest repo task, when ADD_ACTIVITY has no target', async () => {
    const { prisma, clickUpService, service } = makeMocks();
    prisma.taskSuggestion.findUnique.mockResolvedValue({
      id: 'sug-5',
      repositoryId: 'repo-1',
      status: SuggestionStatus.APPROVED,
      action: ActionDecision.ADD_ACTIVITY,
      proposedTitle: 'Tweak docs typo',
      proposedDescription: 'Fixed minor typo',
      targetClickUpTaskId: null,
      commit: { sha: '1234567890', message: 'docs: typo', authorName: 'dev', repository: { id: 'repo-1' } },
      analysis: { suggestedPriority: 'LOW', affectedModules: [] },
    });

    await service.executeClickUpSync('sug-5', 'list-1');

    expect(prisma.clickUpTask.findFirst).not.toHaveBeenCalled();
    expect(clickUpService.createTask).toHaveBeenCalledWith(
      'list-1',
      expect.objectContaining({ name: 'Tweak docs typo' }),
    );
  });

  it('should drop a target task ID the AI made up (not in the ClickUp list)', async () => {
    const { prisma, aiService, decisionEngine, clickUpService, service } = makeMocks();
    prisma.commit = { findUnique: jest.fn().mockResolvedValue(commitRow()) };
    prisma.taskSuggestion.findFirst = jest.fn().mockResolvedValue(null);
    prisma.taskSuggestion.create = jest.fn().mockResolvedValue({ id: 'sug-new' });
    prisma.aIAnalysisResult = { create: jest.fn().mockResolvedValue({ id: 'an-1' }) };
    clickUpService.getTasksInList.mockResolvedValue([{ id: 'cu_real', title: 'Real task' }]);
    decisionEngine.evaluate.mockReturnValue({ status: SuggestionStatus.PENDING_REVIEW });

    for (const [suggested, expected] of [
      ['cu_invented', undefined],
      ['cu_real', 'cu_real'],
    ]) {
      aiService.analyze.mockResolvedValue({
        affectedModules: [],
        confidenceScore: 0.9,
        recommendedAction: 'UPDATE_TASK',
        targetExistingTaskId: suggested,
      });
      await service.processCommit('c-1');
      const calls = decisionEngine.evaluate.mock.calls;
      const aiOutput = calls[calls.length - 1][0];
      expect(aiOutput.targetExistingTaskId).toBe(expected);
    }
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
