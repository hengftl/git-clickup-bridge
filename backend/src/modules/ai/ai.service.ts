import { Injectable, Logger } from '@nestjs/common';
import { GeminiProvider } from './providers/gemini.provider';
import { OpenAIProvider } from './providers/openai.provider';
import { AIAnalysisInput, AIAnalysisOutput } from './interfaces/ai-provider.interface';

@Injectable()
export class AIService {
  private readonly logger = new Logger(AIService.name);

  constructor(
    private readonly geminiProvider: GeminiProvider,
    private readonly openAIProvider: OpenAIProvider,
  ) {}

  async analyze(input: AIAnalysisInput): Promise<AIAnalysisOutput> {
    this.logger.log(`Starting AI analysis for commit ${input.commitSha.slice(0, 7)} [branch: ${input.branchName}]`);

    // Priority 1: Google Gemini API (if GEMINI_API_KEY is configured)
    if (process.env.GEMINI_API_KEY) {
      try {
        this.logger.log('Routing analysis to Google Gemini API...');
        return await this.geminiProvider.analyzeCommit(input);
      } catch (err: any) {
        this.logger.error(`Gemini analysis failed: ${err.message}. Checking OpenAI or fallback.`);
      }
    }

    // Priority 2: OpenAI / OpenAI-compatible API
    if (process.env.OPENAI_API_KEY) {
      try {
        this.logger.log('Routing analysis to OpenAI provider...');
        return await this.openAIProvider.analyzeCommit(input);
      } catch (err: any) {
        this.logger.error(`OpenAI analysis failed: ${err.message}. Falling back.`);
      }
    }

    // Priority 3: Built-in Heuristic Fallback
    this.logger.log('Using built-in deterministic heuristic engine.');
    return this.openAIProvider.analyzeCommit(input);
  }
}
