import { Injectable, Logger } from '@nestjs/common';
import { AIKeyProvider } from '@prisma/client';
import { AuthPrincipal } from '../../common/security/roles';
import { AIKeysService, RepositoryOwnership, ResolvedAIKeys, TRIAL_COMMITS } from './ai-keys.service';
import { HeuristicProvider } from './providers/heuristic.provider';
import { AIAnalysisInput, AIAnalysisOutput } from './interfaces/ai-provider.interface';

const PROVIDER_LABELS = {
  GEMINI: 'google-gemini',
  OPENAI: 'openai-compatible',
  CLAUDE: 'anthropic-claude',
  QWEN: 'alibaba-qwen',
} as const satisfies Record<AIKeyProvider, string>;

export interface ActiveAIProviderInfo {
  provider: (typeof PROVIDER_LABELS)[AIKeyProvider] | 'heuristic-fallback';
  model: string;
  hasApiKey: boolean;
  /** Whose key it is: the user's own, the server's (trial: for a few commits), or none. */
  keySource: ResolvedAIKeys['source'];
  /** Only for a user on the trial. */
  trial?: { used: number; limit: number; waitingCommits: number };
}

@Injectable()
export class AIService {
  private readonly logger = new Logger(AIService.name);

  constructor(
    private readonly heuristicProvider: HeuristicProvider,
    private readonly aiKeys: AIKeysService,
  ) {}

  /** What analyzes commits in the repositories this person adds. */
  async getActiveProviderInfo(auth?: AuthPrincipal): Promise<ActiveAIProviderInfo> {
    const resolved: ResolvedAIKeys = auth?.userId
      ? await this.aiKeys.resolveForUser(auth.userId)
      : this.aiKeys.serverKeys();
    const { source, keys } = resolved;
    const trial = resolved.trial && {
      used: resolved.trial.used,
      limit: TRIAL_COMMITS,
      waitingCommits: await this.aiKeys.countWaitingCommits(resolved.trial.userId),
    };
    const first = keys[0];
    if (!first) {
      return {
        provider: 'heuristic-fallback',
        model: 'deterministic-rules-v1',
        hasApiKey: false,
        keySource: source,
        ...(trial && { trial }),
      };
    }
    return {
      provider: PROVIDER_LABELS[first.provider],
      model: first.credential.model,
      hasApiKey: true,
      keySource: source,
      ...(trial && { trial }),
    };
  }

  /** Null when the trial of whoever added the repository is over: the commit waits for their key. */
  async analyze(input: AIAnalysisInput, repo: RepositoryOwnership): Promise<AIAnalysisOutput | null> {
    const { source, keys, trial } = await this.aiKeys.resolveForRepository(repo);
    if (trial && !(await this.aiKeys.takeTrialCommit(trial.userId))) return null;

    this.logger.log(
      `Starting AI analysis for commit ${input.commitSha.slice(0, 7)} [branch: ${input.branchName}, key: ${source}]`,
    );

    for (const { provider, credential, userKey } of keys) {
      try {
        const output = await this.aiKeys.clientFor(provider).analyzeCommit(input, credential);
        await this.aiKeys.recordResult(userKey);
        return output;
      } catch (err: any) {
        this.logger.error(`${provider} analysis failed with the ${source} key: ${err.message}`);
        await this.aiKeys.recordResult(userKey, err);
      }
    }

    this.logger.log('Using built-in deterministic heuristic engine.');
    return this.heuristicProvider.analyzeCommit(input);
  }
}
