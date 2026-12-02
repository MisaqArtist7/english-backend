import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  Allow,
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

export enum AiLanguage {
  ENGLISH = 'english',
  GERMAN = 'german',
}

export enum AiLevel {
  A1 = 'A1',
  A2 = 'A2',
  B1 = 'B1',
  B2 = 'B2',
  C1 = 'C1',
  C2 = 'C2',
}

export enum AiScenario {
  GENERAL_CHAT = 'general_chat',
  IELTS_SPEAKING = 'ielts_speaking',
  GERMAN_EMBASSY = 'german_embassy',
  WRITING_REVIEW = 'writing_review',
}

export class AiChatMessageDto {
  @ApiPropertyOptional({
    example: 'msg_01',
    description: 'Optional message ID (automatically sent by @ai-sdk/react useChat)',
  })
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty({
    enum: ['user', 'assistant', 'system'],
    example: 'user',
    description: 'Message sender role',
  })
  @IsIn(['user', 'assistant', 'system'])
  role!: 'user' | 'assistant' | 'system';

  @ApiPropertyOptional({
    example: 'Hi! Yesterday I go to the park and meet my friend.',
    description: 'Plain text content (classic chat format; optional when parts is provided)',
  })
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional({
    type: 'array',
    items: { type: 'object' },
    example: [{ type: 'text', text: 'Hi! Yesterday I go to the park and meet my friend.' }],
    description: 'Structured UIMessage parts array sent by Vercel AI SDK (@ai-sdk/react useChat)',
  })
  @IsOptional()
  @IsArray()
  parts?: Array<Record<string, unknown>>;

  @ApiPropertyOptional({
    description: 'Optional message metadata sent by @ai-sdk/react useChat',
  })
  @IsOptional()
  @Allow()
  metadata?: unknown;

  @ApiPropertyOptional({
    description: 'Optional creation timestamp sent by chat clients',
  })
  @IsOptional()
  @Allow()
  createdAt?: unknown;
}

export class AiChatDto {
  @ApiPropertyOptional({
    example: 'chat_123',
    description: 'Optional chat session ID automatically attached by @ai-sdk/react useChat',
  })
  @IsOptional()
  @IsString()
  id?: string;

  @ApiPropertyOptional({
    example: 'submit-message',
    description: 'Optional trigger type automatically attached by @ai-sdk/react useChat',
  })
  @IsOptional()
  @IsString()
  trigger?: string;

  @ApiPropertyOptional({
    example: 'msg_01',
    description: 'Optional target message ID attached by @ai-sdk/react useChat on regenerate',
  })
  @IsOptional()
  @IsString()
  messageId?: string;

  @ApiProperty({
    type: [AiChatMessageDto],
    description: 'Conversation history (1 to 20 most recent UI/Chat messages)',
    minItems: 1,
    maxItems: 20,
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one message is required' })
  @ArrayMaxSize(20, { message: 'A maximum of 20 recent messages is allowed per request' })
  @ValidateNested({ each: true })
  @Type(() => AiChatMessageDto)
  messages!: AiChatMessageDto[];

  @ApiProperty({
    enum: AiLanguage,
    example: AiLanguage.ENGLISH,
    description: 'Target learning language',
  })
  @IsEnum(AiLanguage)
  language!: AiLanguage;

  @ApiProperty({
    enum: AiLevel,
    example: AiLevel.B1,
    description: 'Learner CEFR proficiency level (A1–C2)',
  })
  @IsEnum(AiLevel)
  level!: AiLevel;

  @ApiPropertyOptional({
    enum: AiScenario,
    default: AiScenario.GENERAL_CHAT,
    example: AiScenario.GENERAL_CHAT,
    description: 'Optional coaching scenario',
  })
  @IsOptional()
  @IsEnum(AiScenario)
  scenario?: AiScenario = AiScenario.GENERAL_CHAT;
}
