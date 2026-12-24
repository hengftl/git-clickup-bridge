import { AIService } from './ai.service';
import { HeuristicProvider } from './providers/heuristic.provider';
import { AIAnalysisInput, AIAnalysisOutput } from './interfaces/ai-provider.interface';

describe('AIService & HeuristicProvider', () => {
  const sampleInput: AIAnalysisInput = {
    commitSha: 'abcdef1234567890',
    commitMessage: 'feat(api): add health endpoint',
    branchName: 'main',
    changedFiles: ['src/health/health.controller.ts'],
    additions: 25,
    deletions: 0,
  };

  const mockOutput: AIAnalysisOutput = {
    taskTitle: 'Add health check endpoint',
    taskDescription: 'Implements /api/health',
    developmentObjective: 'Monitor service readiness',
    implementationSummary: 'Added HealthController',
    technicalDetails: 'health.controller.ts',
    affectedModules: ['health'],
    category: 'Feature',
    suggestedPriority: 'NORMAL',
    confidenceScore: 0.9,
    reasoning: 'New endpoint',
    recommendedAction: 'CREATE_TASK',
  };

  const repo = { addedById: 'u1', githubWebhookId: '99' };
  const geminiKey = {
    provider: 'GEMINI',
    credential: { apiKey: 'fake-gemini', model: 'gemini-2.5-flash' },
    userKey: { id: 'k1', encryptedKey: 'enc1' },
  };
  const openaiKey = {
    provider: 'OPENAI',
    credential: { apiKey: 'fake-openai', model: 'gpt-4o-mini' },
    userKey: { id: 'k2', encryptedKey: 'enc2' },
  };

  const setup = (resolved: any) => {
    const gemini: any = { analyzeCommit: jest.fn().mockResolvedValue(mockOutput) };
    const openai: any = { analyzeCommit: jest.fn().mockResolvedValue(mockOutput) };
    const heuristic = new HeuristicProvider();
    const heuristicSpy = jest.spyOn(heuristic, 'analyzeCommit');
    const aiKeys: any = {
      resolveForRepository: jest.fn().mockResolvedValue(resolved),
      resolveForUser: jest.fn().mockResolvedValue(resolved),
      serverKeys: jest.fn().mockReturnValue({ source: 'none', keys: [] }),
      recordResult: jest.fn().mockResolvedValue(undefined),
      clientFor: jest.fn((provider: string) => (provider === 'GEMINI' ? gemini : openai)),
      takeTrialCommit: jest.fn().mockResolvedValue(true),
      countWaitingCommits: jest.fn().mockResolvedValue(2),
    };
    return { gemini, openai, heuristicSpy, aiKeys, service: new AIService(heuristic, aiKeys) };
  };

  it('should fall back from Gemini -> OpenAI -> Heuristic without calling OpenAI twice', async () => {
    const { gemini, openai, heuristicSpy, aiKeys, service } = setup({
      source: 'personal',
      keys: [geminiKey, openaiKey],
    });
    const quota = new Error('Gemini quota exceeded');
    const down = new Error('OpenAI 500');
    gemini.analyzeCommit.mockRejectedValue(quota);
    openai.analyzeCommit.mockRejectedValue(down);

    const result = await service.analyze(sampleInput, repo);

    expect(gemini.analyzeCommit).toHaveBeenCalledTimes(1);
    expect(openai.analyzeCommit).toHaveBeenCalledTimes(1);
    expect(heuristicSpy).toHaveBeenCalledTimes(1);
    expect(aiKeys.recordResult.mock.calls).toEqual([
      [geminiKey.userKey, quota],
      [openaiKey.userKey, down],
    ]);
    expect(result.recommendedAction).toBe('CREATE_TASK');
    expect(result.category).toBe('Feature');
  });

  it("should call the provider with the repository's key and record the success", async () => {
    const { gemini, openai, heuristicSpy, aiKeys, service } = setup({ source: 'personal', keys: [geminiKey] });

    expect(await service.analyze(sampleInput, repo)).toBe(mockOutput);
    expect(aiKeys.resolveForRepository).toHaveBeenCalledWith(repo);
    expect(gemini.analyzeCommit).toHaveBeenCalledWith(sampleInput, geminiKey.credential);
    expect(aiKeys.recordResult).toHaveBeenCalledWith(geminiKey.userKey);
    expect(openai.analyzeCommit).not.toHaveBeenCalled();
    expect(heuristicSpy).not.toHaveBeenCalled();
  });

  it('should use only the built-in engine when there is no key', async () => {
    const { gemini, openai, heuristicSpy, service } = setup({ source: 'none', keys: [] });
    await service.analyze(sampleInput, repo);
    expect(gemini.analyzeCommit).not.toHaveBeenCalled();
    expect(openai.analyzeCommit).not.toHaveBeenCalled();
    expect(heuristicSpy).toHaveBeenCalledTimes(1);
  });

  describe('trial', () => {
    const trial = { source: 'trial', keys: [geminiKey], trial: { userId: 'u1', used: 3 } };

    it('analyzes with the default AI while trial commits are left', async () => {
      const { gemini, aiKeys, service } = setup(trial);
      expect(await service.analyze(sampleInput, repo)).toBe(mockOutput);
      expect(aiKeys.takeTrialCommit).toHaveBeenCalledWith('u1');
      expect(gemini.analyzeCommit).toHaveBeenCalledTimes(1);
    });

    it('analyzes nothing, not even with the built-in engine, once it is used up', async () => {
      const { gemini, heuristicSpy, aiKeys, service } = setup(trial);
      aiKeys.takeTrialCommit.mockResolvedValue(false);
      expect(await service.analyze(sampleInput, repo)).toBeNull();
      expect(gemini.analyzeCommit).not.toHaveBeenCalled();
      expect(heuristicSpy).not.toHaveBeenCalled();
    });

    it('does not use up trial commits of someone with a key', async () => {
      const { aiKeys, service } = setup({ source: 'personal', keys: [geminiKey] });
      await service.analyze(sampleInput, repo);
      expect(aiKeys.takeTrialCommit).not.toHaveBeenCalled();
    });

    it('reports how much is left and what waits', async () => {
      const { service } = setup(trial);
      const info = await service.getActiveProviderInfo({ kind: 'user', role: 'DEVELOPER', userId: 'u1' });
      expect(info).toEqual(
        expect.objectContaining({ keySource: 'trial', trial: { used: 3, limit: 3, waitingCommits: 2 } }),
      );
    });
  });

  it("should report the signed-in user's provider, or the server's for the API token", async () => {
    const { service, aiKeys } = setup({ source: 'personal', keys: [geminiKey] });

    expect(await service.getActiveProviderInfo({ kind: 'user', role: 'DEVELOPER', userId: 'u1' })).toEqual({
      provider: 'google-gemini',
      model: 'gemini-2.5-flash',
      hasApiKey: true,
      keySource: 'personal',
    });
    expect((await service.getActiveProviderInfo({ kind: 'api-token', role: 'ADMIN' })).provider).toBe(
      'heuristic-fallback',
    );
    expect(aiKeys.serverKeys).toHaveBeenCalledTimes(1);
  });

  it('should not misclassify commits with empty changedFiles as Documentation', async () => {
    const heuristic = new HeuristicProvider();
    const result = await heuristic.analyzeCommit({
      ...sampleInput,
      commitMessage: 'PR #12: Implement Stripe webhooks',
      changedFiles: [],
    });

    expect(result.category).toBe('Feature');
    expect(result.recommendedAction).toBe('CREATE_TASK');
  });

  describe('heuristic keyword matching and confidence', () => {
    const heuristic = new HeuristicProvider();
    const run = (commitMessage: string, extra: Partial<AIAnalysisInput> = {}) =>
      heuristic.analyzeCommit({ ...sampleInput, commitMessage, ...extra });

    it('does not treat "docker" as documentation or "prefix" as a bug fix', async () => {
      expect((await run('Add docker compose healthcheck')).category).toBe('Feature');
      expect((await run('Add URL prefix option to router')).category).toBe('Feature');
    });

    it('uses the conventional-commit type when present', async () => {
      expect((await run('fix(auth): reject expired tokens')).category).toBe('Bug Fix');
      expect((await run('docs: explain setup')).category).toBe('Documentation');
      expect((await run('feat: fix-free onboarding flow')).category).toBe('Feature');
    });

    it('keeps keyword-only confidence below 0.80', async () => {
      const best = await run('feat(api): add health endpoint', { rawDiff: '+ code' });
      const weak = await run('stuff', { changedFiles: [] });
      expect(best.confidenceScore).toBeLessThan(0.8);
      expect(weak.confidenceScore).toBeLessThan(best.confidenceScore);
    });
  });
});
