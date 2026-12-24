import { GitHubCatchUpService } from './github-catchup.service';

describe('GitHubCatchUpService', () => {
  const registeredAt = new Date('2026-01-01T00:00:00Z');
  const repo = {
    id: 'repo-1',
    fullName: 'acme/app',
    isActive: true,
    createdAt: registeredAt,
    config: { branchFilters: ['main', 'release/*'] },
  };

  const makeService = (opts: { commits?: any[] | null; knownShas?: string[] } = {}) => {
    const prisma: any = {
      repository: { findMany: jest.fn().mockResolvedValue([repo]) },
      commit: {
        findMany: jest
          .fn()
          .mockResolvedValue((opts.knownShas || []).map((sha) => ({ sha }))),
      },
    };
    const githubDiffService: any = {
      listBranchCommits: jest.fn().mockResolvedValue(opts.commits === undefined ? [] : opts.commits),
    };
    const webhooksService: any = { ingestPushCommit: jest.fn().mockResolvedValue(undefined) };
    const service = new GitHubCatchUpService(prisma, githubDiffService, webhooksService);
    return { prisma, githubDiffService, webhooksService, service };
  };

  const ghCommit = (sha: string) => ({
    sha,
    message: `feat: ${sha}`,
    authorName: 'dev',
    authorEmail: 'dev@example.com',
    url: `https://github.com/acme/app/commit/${sha}`,
  });

  const origEnv = { ...process.env };
  beforeEach(() => {
    process.env.GITHUB_TOKEN = 'server-token';
  });
  afterEach(() => {
    process.env = { ...origEnv };
  });

  it('skips repositories no token can read, unless catch-up is explicitly enabled', async () => {
    delete process.env.GITHUB_TOKEN;
    delete process.env.GITHUB_CATCHUP_ENABLED;
    const { service, githubDiffService } = makeService();
    await service.runCatchUp();
    expect(githubDiffService.listBranchCommits).not.toHaveBeenCalled();
  });

  it("reads a repository with the token of the linked account that added it", async () => {
    delete process.env.GITHUB_TOKEN;
    const { service, githubDiffService, prisma } = makeService();
    prisma.repository.findMany.mockResolvedValue([{ ...repo, githubAccountId: 'acc-1' }]);
    await service.runCatchUp();
    expect(githubDiffService.listBranchCommits).toHaveBeenCalledWith('acme/app', 'main', expect.any(Date), 'acc-1');
  });

  it('processes only commits that have no suggestion yet, on exact-name branches', async () => {
    const { service, githubDiffService, webhooksService, prisma } = makeService({
      commits: [ghCommit('aaa1111'), ghCommit('bbb2222')],
      knownShas: ['aaa1111'],
    });

    const result = await service.runCatchUp();

    // Glob filters ("release/*") can't be listed, so only "main" is checked
    expect(githubDiffService.listBranchCommits).toHaveBeenCalledTimes(1);
    expect(githubDiffService.listBranchCommits).toHaveBeenCalledWith('acme/app', 'main', expect.any(Date));
    expect(prisma.commit.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          sha: { in: ['aaa1111', 'bbb2222'] },
          OR: [{ suggestions: { some: {} } }, { awaitingKeyBranch: { not: null } }],
        },
      }),
    );
    expect(webhooksService.ingestPushCommit).toHaveBeenCalledTimes(1);
    expect(webhooksService.ingestPushCommit).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'bbb2222', message: 'feat: bbb2222' }),
      'main',
      repo,
    );
    expect(result).toEqual(expect.objectContaining({ status: 'ok', newCommits: 1, branchesChecked: 1 }));
  });

  it('never looks back before the repository was registered', async () => {
    const { service, githubDiffService } = makeService();
    process.env.GITHUB_CATCHUP_LOOKBACK_HOURS = String(24 * 365 * 10); // far before registration

    await service.runCatchUp();

    const since: Date = githubDiffService.listBranchCommits.mock.calls[0][2];
    expect(since.getTime()).toBe(registeredAt.getTime());
  });

  it('stops at the per-run commit limit', async () => {
    process.env.GITHUB_CATCHUP_MAX_COMMITS = '2';
    const { service, webhooksService } = makeService({
      commits: [ghCommit('a1'), ghCommit('b2'), ghCommit('c3')],
    });

    const result = await service.runCatchUp();

    expect(webhooksService.ingestPushCommit).toHaveBeenCalledTimes(2);
    expect(result.newCommits).toBe(2);
  });

  it('keeps going when one commit fails, and skips branches GitHub cannot list', async () => {
    const { service, webhooksService, githubDiffService } = makeService({
      commits: [ghCommit('a1'), ghCommit('b2')],
    });
    webhooksService.ingestPushCommit.mockRejectedValueOnce(new Error('AI down'));

    const result = await service.runCatchUp();
    expect(result).toEqual(expect.objectContaining({ newCommits: 1, failedCommits: 1 }));

    githubDiffService.listBranchCommits.mockResolvedValue(null);
    const second = await service.runCatchUp();
    expect(second).toEqual(expect.objectContaining({ branchesChecked: 0, newCommits: 0 }));
  });

  it('is on by default only when GITHUB_TOKEN is set, and can be forced either way', () => {
    const { service } = makeService();
    delete process.env.GITHUB_CATCHUP_ENABLED;
    delete process.env.GITHUB_TOKEN;
    expect(service.isEnabled()).toBe(false);

    process.env.GITHUB_TOKEN = 'ghp_test';
    expect(service.isEnabled()).toBe(true);

    process.env.GITHUB_CATCHUP_ENABLED = 'false';
    expect(service.isEnabled()).toBe(false);

    delete process.env.GITHUB_TOKEN;
    process.env.GITHUB_CATCHUP_ENABLED = 'true';
    expect(service.isEnabled()).toBe(true);
  });
});
