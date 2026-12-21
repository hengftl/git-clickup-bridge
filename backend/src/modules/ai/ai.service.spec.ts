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

  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it('should fall back from Gemini -> OpenAI -> Heuristic without calling OpenAI twice', async () => {
    process.env.GEMINI_API_KEY = 'fake-gemini';
    process.env.OPENAI_API_KEY = 'fake-openai';

    const geminiProvider = {
      getModel: () => 'gemini-2.5-flash',
      analyzeCommit: jest.fn().mockRejectedValue(new Error('Gemini quota exceeded')),
    };
    const openAIProvider = {
      getModel: () => 'gpt-4o-mini',
      analyzeCommit: jest.fn().mockRejectedValue(new Error('OpenAI 500')),
    };
    const heuristicProvider = new HeuristicProvider();
    const heuristicSpy = jest.spyOn(heuristicProvider, 'analyzeCommit');

    const service = new AIService(geminiProvider as any, openAIProvider as any, heuristicProvider);
    const result = await service.analyze(sampleInput);

    expect(geminiProvider.analyzeCommit).toHaveBeenCalledTimes(1);
    expect(openAIProvider.analyzeCommit).toHaveBeenCalledTimes(1);
    expect(heuristicSpy).toHaveBeenCalledTimes(1);
    expect(result.recommendedAction).toBe('CREATE_TASK');
    expect(result.category).toBe('Feature');
  });

  it('should report google-gemini as active provider when GEMINI_API_KEY is configured', () => {
    process.env.GEMINI_API_KEY = 'fake-gemini';
    delete process.env.OPENAI_API_KEY;

    const service = new AIService(
      { getModel: () => 'gemini-2.5-flash', analyzeCommit: jest.fn().mockResolvedValue(mockOutput) } as any,
      { getModel: () => 'gpt-4o-mini', analyzeCommit: jest.fn() } as any,
      new HeuristicProvider(),
    );

    const info = service.getActiveProviderInfo();
    expect(info.provider).toBe('google-gemini');
    expect(info.model).toBe('gemini-2.5-flash');
    expect(info.hasApiKey).toBe(true);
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

    it('stays below the default 0.80 auto-approve threshold', async () => {
      const best = await run('feat(api): add health endpoint', { rawDiff: '+ code' });
      const weak = await run('stuff', { changedFiles: [] });
      expect(best.confidenceScore).toBeLessThan(0.8);
      expect(weak.confidenceScore).toBeLessThan(best.confidenceScore);
    });
  });
});
