import { Module } from '@nestjs/common';
import { AIService } from './ai.service';
import { AIKeysService } from './ai-keys.service';
import { AIKeysController } from './ai-keys.controller';
import { OpenAIProvider } from './providers/openai.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { ClaudeProvider } from './providers/claude.provider';
import { QwenProvider } from './providers/qwen.provider';
import { HeuristicProvider } from './providers/heuristic.provider';

@Module({
  controllers: [AIKeysController],
  providers: [
    GeminiProvider,
    OpenAIProvider,
    ClaudeProvider,
    QwenProvider,
    HeuristicProvider,
    AIKeysService,
    AIService,
  ],
  exports: [AIService],
})
export class AIModule {}
