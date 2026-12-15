import { Module } from '@nestjs/common';
import { AIService } from './ai.service';
import { OpenAIProvider } from './providers/openai.provider';

@Module({
  providers: [OpenAIProvider, AIService],
  exports: [AIService],
})
export class AIModule {}
