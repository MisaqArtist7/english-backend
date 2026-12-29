import { createOpenAI } from '@ai-sdk/openai';
import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { convertToModelMessages, streamText, type UIMessage } from 'ai';
import type { Response } from 'express';
import {
  AiChatDto,
  AiChatMessageDto,
  AiScenario,
} from './dto/ai-chat.dto.js';
import { buildTutorSystemPrompt } from './prompts/tutor-system-prompt.js';

const DEFAULT_AI_MODEL = 'llama-3.3-70b-versatile';
const MAX_RECENT_MESSAGES = 20;

@Injectable()
export class AiService {
  constructor(private readonly configService: ConfigService) {}

  async streamChat(dto: AiChatDto, res: Response): Promise<void> {
    const apiKey = this.configService.get<string>('AI_API_KEY')?.trim();
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'AI tutor service is not configured (missing AI_API_KEY)',
      );
    }

    const baseURL = this.configService.get<string>('AI_BASE_URL')?.trim();
    const modelName =
      this.configService.get<string>('AI_MODEL')?.trim() || DEFAULT_AI_MODEL;

    const openai = createOpenAI({
      apiKey,
      ...(baseURL ? { baseURL } : {}),
    });

    const recentMessages = dto.messages.slice(-MAX_RECENT_MESSAGES);
    const normalizedUiMessages = this.normalizeUiMessages(recentMessages);
    const modelMessages = await convertToModelMessages(normalizedUiMessages);

    if (modelMessages.length === 0) {
      throw new BadRequestException('No valid chat messages provided');
    }

    const systemPrompt = buildTutorSystemPrompt(
      dto.language,
      dto.level,
      dto.scenario ?? AiScenario.GENERAL_CHAT,
    );

    const result = streamText({
      model: openai.chat(modelName),
      system: systemPrompt,
      messages: modelMessages,
      temperature: 0.7,
    });

    await result.pipeUIMessageStreamToResponse(res);
  }

  private normalizeUiMessages(
    messages: AiChatMessageDto[],
  ): Array<Omit<UIMessage, 'id'>> {
    const normalized: Array<Omit<UIMessage, 'id'>> = [];

    for (const msg of messages) {
      if (Array.isArray(msg.parts) && msg.parts.length > 0) {
        normalized.push({
          role: msg.role,
          parts: msg.parts as UIMessage['parts'],
        });
        continue;
      }

      if (typeof msg.content === 'string' && msg.content.trim().length > 0) {
        normalized.push({
          role: msg.role,
          parts: [{ type: 'text', text: msg.content }],
        });
      }
    }

    return normalized;
  }
}
