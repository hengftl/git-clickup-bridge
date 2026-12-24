import { Injectable, Logger } from '@nestjs/common';
import OpenAI from 'openai';
import {
  AIAnalysisInput,
  AIAnalysisOutput,
  AIKeyCheck,
  AIProviderCredential,
  IKeyedAIProvider,
} from '../interfaces/ai-provider.interface';
import { buildAnalysisPrompt, parseAnalysis } from './analysis-prompt';

const OFFICIAL_BASE_URL = 'https://api.openai.com/v1';

@Injectable()
export class OpenAIProvider implements IKeyedAIProvider {
  private readonly logger = new Logger(OpenAIProvider.name);

  /** Listing models is free. */
  async checkKey(apiKey: string): Promise<AIKeyCheck> {
    try {
      const res = await fetch(`${OFFICIAL_BASE_URL}/models`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(10_000),
      });
      // 403 is a valid key without permission to list models
      return { rejected: res.status === 401 };
    } catch (err: any) {
      this.logger.warn(`Could not check an OpenAI key: ${err.message}`);
      return { rejected: false };
    }
  }

  async analyzeCommit(
    input: AIAnalysisInput,
    { apiKey, model, baseURL }: AIProviderCredential,
    /** Settings that only some OpenAI-compatible providers know. */
    extraParams: Record<string, unknown> = {},
  ): Promise<AIAnalysisOutput> {
    // Always pass the URL: left out, the SDK reads OPENAI_BASE_URL itself, which would send a
    // user's key to the server's endpoint
    const openai = new OpenAI({ apiKey, baseURL: baseURL || OFFICIAL_BASE_URL, timeout: 30_000 });

    const { systemPrompt, userPrompt } = buildAnalysisPrompt(input);

    const response = await openai.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.2,
      response_format: { type: 'json_object' },
      ...extraParams,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('Empty AI response from OpenAI provider');
    }

    return parseAnalysis(content);
  }
}
