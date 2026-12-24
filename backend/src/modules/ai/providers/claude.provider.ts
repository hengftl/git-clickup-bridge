import { Injectable, Logger } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import {
  AIAnalysisInput,
  AIAnalysisOutput,
  AIKeyCheck,
  AIProviderCredential,
  IKeyedAIProvider,
} from '../interfaces/ai-provider.interface';
import { buildAnalysisPrompt, parseAnalysis } from './analysis-prompt';

const text = { type: 'string' };

const OUTPUT_PROPERTIES = {
  taskTitle: text,
  taskDescription: text,
  developmentObjective: text,
  implementationSummary: text,
  technicalDetails: text,
  affectedModules: { type: 'array', items: text },
  category: { type: 'string', enum: ['Feature', 'Bug Fix', 'Refactoring', 'Maintenance', 'Documentation'] },
  suggestedPriority: { type: 'string', enum: ['URGENT', 'HIGH', 'NORMAL', 'LOW'] },
  confidenceScore: { type: 'number', description: 'From 0 to 1' },
  reasoning: text,
  recommendedAction: { type: 'string', enum: ['CREATE_TASK', 'UPDATE_TASK', 'ADD_ACTIVITY', 'IGNORE'] },
  targetExistingTaskId: { type: ['string', 'null'] },
};

const OUTPUT_SCHEMA = {
  type: 'object',
  properties: OUTPUT_PROPERTIES,
  required: Object.keys(OUTPUT_PROPERTIES),
  additionalProperties: false,
};

@Injectable()
export class ClaudeProvider implements IKeyedAIProvider {
  private readonly logger = new Logger(ClaudeProvider.name);

  /** Listing models is free. */
  async checkKey(apiKey: string): Promise<AIKeyCheck> {
    try {
      await this.client(apiKey, 10_000).models.list({ limit: 1 });
      return { rejected: false };
    } catch (err: any) {
      if (err instanceof Anthropic.AuthenticationError) return { rejected: true };
      this.logger.warn(`Could not check a Claude key: ${err.message}`);
      return { rejected: false };
    }
  }

  async analyzeCommit(
    input: AIAnalysisInput,
    { apiKey, model }: AIProviderCredential,
  ): Promise<AIAnalysisOutput> {
    const { systemPrompt, userPrompt } = buildAnalysisPrompt(input);

    const response = await this.client(apiKey, 90_000).messages.create({
      model,
      max_tokens: 16_000,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: OUTPUT_SCHEMA } },
    });

    // Anything else (a refusal, a cut-off answer) may not match the schema
    if (response.stop_reason !== 'end_turn') {
      throw new Error(`Claude gave no usable answer (${response.stop_reason})`);
    }
    return parseAnalysis(response.content.map((block) => (block.type === 'text' ? block.text : '')).join(''));
  }

  /** Everything is set here because the SDK otherwise reads the server's ANTHROPIC_* variables. */
  private client(apiKey: string, timeout: number) {
    return new Anthropic({
      apiKey,
      authToken: null,
      baseURL: 'https://api.anthropic.com',
      timeout,
      maxRetries: 1,
    });
  }
}
