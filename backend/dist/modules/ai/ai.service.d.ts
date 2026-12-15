import { GeminiProvider } from './providers/gemini.provider';
import { OpenAIProvider } from './providers/openai.provider';
import { AIAnalysisInput, AIAnalysisOutput } from './interfaces/ai-provider.interface';
export declare class AIService {
    private readonly geminiProvider;
    private readonly openAIProvider;
    private readonly logger;
    constructor(geminiProvider: GeminiProvider, openAIProvider: OpenAIProvider);
    analyze(input: AIAnalysisInput): Promise<AIAnalysisOutput>;
}
