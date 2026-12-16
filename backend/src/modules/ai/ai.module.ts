import { Module } from '@nestjs/common';
import { AIService } from './ai.service';
import { OpenAIProvider } from './providers/openai.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { HeuristicProvider } from './providers/heuristic.provider';

@Module({
  providers: [GeminiProvider, OpenAIProvider, HeuristicProvider, AIService],
  exports: [AIService],
})
export class AIModule {}
