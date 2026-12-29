import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AiService } from './ai.service.js';
import { AiChatDto } from './dto/ai-chat.dto.js';
import { AiUserThrottlerGuard } from './guards/ai-user-throttler.guard.js';

@ApiTags('AI Tutor')
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('chat')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, AiUserThrottlerGuard)
  @Throttle({ ai_chat: { limit: 20, ttl: 3_600_000 } })
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Stream AI Language Tutor chat response (English / German)',
    description:
      'Streams a Vercel AI SDK UI Message Stream compatible with @ai-sdk/react (useChat). ' +
      'Rate-limited to 20 requests per hour per authenticated user.',
  })
  @ApiBody({ type: AiChatDto })
  @ApiProduces('text/event-stream')
  @ApiOkResponse({
    description:
      'Vercel AI SDK UI Message Stream (SSE / text/event-stream) compatible with useChat()',
  })
  @ApiBadRequestResponse({
    description: 'Validation failed (invalid language, level, scenario, or >20 messages)',
  })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid Bearer JWT token',
  })
  @ApiTooManyRequestsResponse({
    description: 'Rate limit exceeded (20 requests per hour per user)',
  })
  @ApiServiceUnavailableResponse({
    description: 'AI provider API key is not configured on the server',
  })
  async chat(@Body() dto: AiChatDto, @Res() res: Response): Promise<void> {
    await this.aiService.streamChat(dto, res);
  }
}
