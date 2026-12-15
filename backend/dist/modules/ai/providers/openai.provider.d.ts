import { AIAnalysisInput, AIAnalysisOutput, IAIProvider } from '../interfaces/ai-provider.interface';
export declare class OpenAIProvider implements IAIProvider {
    private readonly logger;
    private openai;
    private model;
    constructor();
    private initClient;
    analyzeCommit(input: AIAnalysisInput): Promise<AIAnalysisOutput>;
    private heuristicFallback;
}
