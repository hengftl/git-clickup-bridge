import { SuggestionStatus } from '@prisma/client';
import { WebhooksService, extractPullRequestNumber } from './webhooks.service';

describe('WebhooksService event handling', () => {
  const repo = {
    id: 'repo-1',
    fullName: 'acme/app',
    isActive: true,
    config: { branchFilters: ['main'], enableDiffAnalysis: true },
  };

  const makeService = () => {
    const prisma: any = {
      commit: {
        upsert: jest.fn().mockImplementation(({ create }) => Promise.resolve({ id: `c-${create.sha}` })),
      },
      taskSuggestion: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const syncDispatcher: any = { processCommit: jest.fn().mockResolvedValue({}) };
    const githubDiffService: any = { fetchCommitDiff: jest.fn().mockResolvedValue(null) };
    const service = new WebhooksService(prisma, syncDispatcher, githubDiffService);
    return { prisma, syncDispatcher, githubDiffService, service };
  };

  const pr = (overrides: any = {}) => ({
    number: 12,
    title: 'Add login page',
    body: 'Adds login',
    merged: false,
    head: { sha: 'abc1234def', ref: 'feat/login' },
    base: { ref: 'main' },
    user: { login: 'dev' },
    html_url: 'https://github.com/acme/app/pull/12',
    ...overrides,
  });

  describe('push', () => {
    it('skips unmonitored branches before fetching diffs or calling the AI', async () => {
      const { service, githubDiffService, syncDispatcher, prisma } = makeService();
      await service.processGithubEvent(
        'push',
        { ref: 'refs/heads/feat/experiment', commits: [{ id: 'aaa1111', message: 'wip' }] },
        repo,
      );
      expect(githubDiffService.fetchCommitDiff).not.toHaveBeenCalled();
      expect(prisma.commit.upsert).not.toHaveBeenCalled();
      expect(syncDispatcher.processCommit).not.toHaveBeenCalled();
    });

    it('ignores tag pushes and branch deletions', async () => {
      const { service, syncDispatcher } = makeService();
      await service.processGithubEvent('push', { ref: 'refs/tags/v1.0', commits: [] }, repo);
      await service.processGithubEvent('push', { ref: 'refs/heads/main', deleted: true, commits: [] }, repo);
      expect(syncDispatcher.processCommit).not.toHaveBeenCalled();
    });

    it('keeps processing the remaining commits when one fails, then reports the failure', async () => {
      const { service, syncDispatcher } = makeService();
      syncDispatcher.processCommit
        .mockRejectedValueOnce(new Error('ClickUp 500'))
        .mockResolvedValueOnce({});

      await expect(
        service.processGithubEvent(
          'push',
          {
            ref: 'refs/heads/main',
            commits: [
              { id: 'aaa1111', message: 'feat: one' },
              { id: 'bbb2222', message: 'feat: two' },
            ],
          },
          repo,
        ),
      ).rejects.toThrow(/1 of 2 commit\(s\) failed/);
      expect(syncDispatcher.processCommit).toHaveBeenCalledTimes(2);
      expect(syncDispatcher.processCommit).toHaveBeenLastCalledWith('c-bbb2222', { filterBranch: 'main' });
    });

    it('skips the merge commit of a PR that already has a task', async () => {
      const { service, prisma, syncDispatcher } = makeService();
      prisma.taskSuggestion.findFirst.mockResolvedValue({ id: 'sug-pr', status: SuggestionStatus.SYNCED });

      await service.processGithubEvent(
        'push',
        {
          ref: 'refs/heads/main',
          commits: [{ id: 'ccc3333', message: 'Merge pull request #12 from acme/feat/login' }],
        },
        repo,
      );
      expect(prisma.taskSuggestion.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { repositoryId: 'repo-1', commit: { message: { startsWith: 'PR #12:' } } },
        }),
      );
      expect(syncDispatcher.processCommit).not.toHaveBeenCalled();
    });
  });

  describe('pull_request', () => {
    it('ignores a PR closed without merging', async () => {
      const { service, syncDispatcher } = makeService();
      await service.processGithubEvent('pull_request', { action: 'closed', pull_request: pr() }, repo);
      expect(syncDispatcher.processCommit).not.toHaveBeenCalled();
    });

    it('ignores synchronize events (new pushes to an open PR)', async () => {
      const { service, syncDispatcher } = makeService();
      await service.processGithubEvent('pull_request', { action: 'synchronize', pull_request: pr() }, repo);
      expect(syncDispatcher.processCommit).not.toHaveBeenCalled();
    });

    it('processes an opened PR, filtered by its base branch rather than its feature branch', async () => {
      const { service, syncDispatcher, prisma } = makeService();
      await service.processGithubEvent('pull_request', { action: 'opened', pull_request: pr() }, repo);
      expect(prisma.commit.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({ message: expect.stringMatching(/^PR #12: Add login page/) }),
        }),
      );
      expect(syncDispatcher.processCommit).toHaveBeenCalledWith('c-abc1234def', { filterBranch: 'main' });
    });

    it('skips a PR whose base branch is not monitored', async () => {
      const { service, syncDispatcher } = makeService();
      await service.processGithubEvent(
        'pull_request',
        { action: 'opened', pull_request: pr({ base: { ref: 'staging' } }) },
        repo,
      );
      expect(syncDispatcher.processCommit).not.toHaveBeenCalled();
    });

    it('does not create a second task when a PR that already has one is merged', async () => {
      const { service, prisma, syncDispatcher } = makeService();
      prisma.taskSuggestion.findFirst.mockResolvedValue({
        id: 'sug-pr',
        commitId: 'c-old',
        status: SuggestionStatus.SYNCED,
      });
      await service.processGithubEvent(
        'pull_request',
        { action: 'closed', pull_request: pr({ merged: true, head: { sha: 'fff9999', ref: 'feat/login' } }) },
        repo,
      );
      expect(prisma.commit.upsert).not.toHaveBeenCalled();
      expect(syncDispatcher.processCommit).not.toHaveBeenCalled();
    });

    it('retries the sync when the PR suggestion previously FAILED', async () => {
      const { service, prisma, syncDispatcher } = makeService();
      prisma.taskSuggestion.findFirst.mockResolvedValue({
        id: 'sug-pr',
        commitId: 'c-old',
        status: SuggestionStatus.FAILED,
      });
      await service.processGithubEvent(
        'pull_request',
        { action: 'closed', pull_request: pr({ merged: true }) },
        repo,
      );
      expect(syncDispatcher.processCommit).toHaveBeenCalledWith('c-old', { filterBranch: 'main' });
    });
  });

  it('extracts PR numbers from merge and squash commit messages', () => {
    expect(extractPullRequestNumber('Merge pull request #42 from acme/feat')).toBe(42);
    expect(extractPullRequestNumber('Add login page (#7)\n\n* details')).toBe(7);
    expect(extractPullRequestNumber('fix: handle #7 edge case')).toBeNull();
    expect(extractPullRequestNumber(undefined)).toBeNull();
  });
});
