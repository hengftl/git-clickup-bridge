import { Injectable, Logger } from '@nestjs/common';
import { OpenAIProvider } from './providers/openai.provider';
import { AIAnalysisInput, AIAnalysisOutput } from './interfaces/ai-provider.interface';

@Injectable()
export class AIService {
  private readonly logger = new Logger(AIService.name);

  constructor(private readonly openAIProvider: OpenAIProvider) {}

  async analyze(input: AIAnalysisInput): Promise<AIAnalysisOutput> {
    this.logger.log(`Starting AI analysis for commit ${input.commitSha.slice(0, 7)} [branch: ${input.branchName}]`);
    return this.openAIProvider.analyzeCommit(input);
  }
}
