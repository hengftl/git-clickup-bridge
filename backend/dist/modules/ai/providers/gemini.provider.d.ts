import { AIAnalysisInput, AIAnalysisOutput, IAIProvider } from '../interfaces/ai-provider.interface';
export declare class GeminiProvider implements IAIProvider {
    private readonly logger;
    private apiKey;
    private model;
    constructor();
    private initClient;
    analyzeCommit(input: AIAnalysisInput): Promise<AIAnalysisOutput>;
}
