import { Injectable, Logger } from '@nestjs/common';
import { AIKeyProvider } from '@prisma/client';
import { AuthPrincipal } from '../../common/security/roles';
import { AIKeysService, RepositoryOwnership, ResolvedAIKeys } from './ai-keys.service';
import { GeminiProvider } from './providers/gemini.provider';
import { OpenAIProvider } from './providers/openai.provider';
import { HeuristicProvider } from './providers/heuristic.provider';
import { AIAnalysisInput, AIAnalysisOutput } from './interfaces/ai-provider.interface';

export interface ActiveAIProviderInfo {
  provider: 'google-gemini' | 'openai-compatible' | 'heuristic-fallback';
  model: string;
  hasApiKey: boolean;
  /** Whose key it is: the user's own, the server's, or none (built-in engine). */
  keySource: ResolvedAIKeys['source'];
}

@Injectable()
export class AIService {
  private readonly logger = new Logger(AIService.name);

  constructor(
    private readonly geminiProvider: GeminiProvider,
    private readonly openAIProvider: OpenAIProvider,
    private readonly heuristicProvider: HeuristicProvider,
    private readonly aiKeys: AIKeysService,
  ) {}

  /** What analyzes commits in the repositories this person adds. */
  async getActiveProviderInfo(auth?: AuthPrincipal): Promise<ActiveAIProviderInfo> {
    const { source, keys } = auth?.userId
      ? await this.aiKeys.resolveForUser(auth.userId)
      : this.aiKeys.serverKeys();
    const first = keys[0];
    if (!first) {
      return {
        provider: 'heuristic-fallback',
        model: 'deterministic-rules-v1',
        hasApiKey: false,
        keySource: source,
      };
    }
    return {
      provider: first.provider === AIKeyProvider.GEMINI ? 'google-gemini' : 'openai-compatible',
      model: first.credential.model,
      hasApiKey: true,
      keySource: source,
    };
  }

  async analyze(input: AIAnalysisInput, repo: RepositoryOwnership): Promise<AIAnalysisOutput> {
    const { source, keys } = await this.aiKeys.resolveForRepository(repo);
    this.logger.log(
      `Starting AI analysis for commit ${input.commitSha.slice(0, 7)} [branch: ${input.branchName}, key: ${source}]`,
    );

    for (const { provider, credential, userKey } of keys) {
      const client = provider === AIKeyProvider.GEMINI ? this.geminiProvider : this.openAIProvider;
      try {
        const output = await client.analyzeCommit(input, credential);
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
