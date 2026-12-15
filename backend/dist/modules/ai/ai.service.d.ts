import { OpenAIProvider } from './providers/openai.provider';
import { AIAnalysisInput, AIAnalysisOutput } from './interfaces/ai-provider.interface';
export declare class AIService {
    private readonly openAIProvider;
    private readonly logger;
    constructor(openAIProvider: OpenAIProvider);
    analyze(input: AIAnalysisInput): Promise<AIAnalysisOutput>;
}
