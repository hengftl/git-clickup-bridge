import { Injectable, Logger } from '@nestjs/common';
import {
  AIAnalysisInput,
  AIAnalysisOutput,
  AIKeyCheck,
  AIProviderCredential,
  IKeyedAIProvider,
} from '../interfaces/ai-provider.interface';
import { OpenAIProvider } from './openai.provider';

/** Alibaba Cloud Model Studio. A key works only in the region it was created in. */
export const QWEN_REGION_URLS = [
  'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', // Singapore
  'https://dashscope.aliyuncs.com/compatible-mode/v1', // Beijing
];

@Injectable()
export class QwenProvider implements IKeyedAIProvider {
  private readonly logger = new Logger(QwenProvider.name);

  constructor(private readonly openAIProvider: OpenAIProvider) {}

  /** Finds the region that accepts the key. Listing models is free. */
  async checkKey(apiKey: string): Promise<AIKeyCheck> {
    const statuses = await Promise.all(QWEN_REGION_URLS.map((url) => this.probe(url, apiKey)));
    // Prefer a region that accepted the key over one that only failed to answer
    const accepted = statuses.findIndex((s) => s !== null && s < 300);
    const region = accepted >= 0 ? accepted : statuses.findIndex((s) => s !== 401);
    return region >= 0 ? { rejected: false, baseURL: QWEN_REGION_URLS[region] } : { rejected: true };
  }

  /** Qwen speaks the OpenAI protocol. Thinking is on by default, which is slow and not needed here. */
  analyzeCommit(input: AIAnalysisInput, credential: AIProviderCredential): Promise<AIAnalysisOutput> {
    return this.openAIProvider.analyzeCommit(
      input,
      { ...credential, baseURL: credential.baseURL || QWEN_REGION_URLS[0] },
      { enable_thinking: false },
    );
  }

  private async probe(baseURL: string, apiKey: string): Promise<number | null> {
    try {
      const res = await fetch(`${baseURL}/models`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(10_000),
      });
      return res.status;
    } catch (err: any) {
      this.logger.warn(`Could not check a Qwen key: ${err.message}`);
      return null;
    }
  }
}
