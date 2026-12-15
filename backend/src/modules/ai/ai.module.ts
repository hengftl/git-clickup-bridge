import { Module } from '@nestjs/common';
import { AIService } from './ai.service';
import { OpenAIProvider } from './providers/openai.provider';
import { GeminiProvider } from './providers/gemini.provider';

@Module({
  providers: [GeminiProvider, OpenAIProvider, AIService],
  exports: [AIService],
})
export class AIModule {}
