import { Injectable, Logger } from '@nestjs/common';
import { GeminiProvider } from './providers/gemini.provider';
import { OpenAIProvider } from './providers/openai.provider';
import { HeuristicProvider } from './providers/heuristic.provider';
import { AIAnalysisInput, AIAnalysisOutput } from './interfaces/ai-provider.interface';

export interface ActiveAIProviderInfo {
  provider: 'google-gemini' | 'openai-compatible' | 'heuristic-fallback';
  model: string;
  hasApiKey: boolean;
  geminiConfigured: boolean;
  openaiConfigured: boolean;
}

@Injectable()
export class AIService {
  private readonly logger = new Logger(AIService.name);

  constructor(
    private readonly geminiProvider: GeminiProvider,
    private readonly openAIProvider: OpenAIProvider,
    private readonly heuristicProvider: HeuristicProvider,
  ) {}

  getActiveProviderInfo(): ActiveAIProviderInfo {
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    const openaiConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());

    if (geminiConfigured) {
      return {
        provider: 'google-gemini',
        model: this.geminiProvider.getModel(),
        hasApiKey: true,
        geminiConfigured,
        openaiConfigured,
      };
    }

    if (openaiConfigured) {
      return {
        provider: 'openai-compatible',
        model: this.openAIProvider.getModel(),
        hasApiKey: true,
        geminiConfigured,
        openaiConfigured,
      };
    }

    return {
      provider: 'heuristic-fallback',
      model: 'deterministic-rules-v1',
      hasApiKey: false,
      geminiConfigured,
      openaiConfigured,
    };
  }

  async analyze(input: AIAnalysisInput): Promise<AIAnalysisOutput> {
    this.logger.log(`Starting AI analysis for commit ${input.commitSha.slice(0, 7)} [branch: ${input.branchName}]`);

    // Priority 1: Google Gemini API (if GEMINI_API_KEY is configured)
    if (process.env.GEMINI_API_KEY?.trim()) {
      try {
        this.logger.log('Routing analysis to Google Gemini API...');
        return await this.geminiProvider.analyzeCommit(input);
      } catch (err: any) {
        this.logger.error(`Gemini analysis failed: ${err.message}. Checking OpenAI or fallback.`);
      }
    }

    // Priority 2: OpenAI / OpenAI-compatible API
    if (process.env.OPENAI_API_KEY?.trim()) {
      try {
        this.logger.log('Routing analysis to OpenAI provider...');
        return await this.openAIProvider.analyzeCommit(input);
      } catch (err: any) {
        this.logger.error(`OpenAI analysis failed: ${err.message}. Falling back to heuristic engine.`);
      }
    }

    // Priority 3: Built-in Deterministic Heuristic Fallback
    this.logger.log('Using built-in deterministic heuristic engine.');
    return this.heuristicProvider.analyzeCommit(input);
  }
}
