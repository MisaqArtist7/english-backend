import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const DISCUSSION_LANGUAGES = ['english', 'german'] as const;
export const DISCUSSION_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export const DISCUSSION_STATUSES = ['scheduled', 'completed', 'cancelled'] as const;

export class CreateDiscussionDto {
  @ApiProperty({ example: 'Travel Stories & Cultural Differences' })
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  topic: string;

  @ApiPropertyOptional({
    example: [
      'What is the most memorable trip you have ever taken?',
      'Do you prefer solo travel or group tours?',
    ],
    type: [String],
    description: 'Discussion prompt questions to help students prepare',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  questions?: string[];

  @ApiProperty({
    example: '2026-12-10T18:00:00.000Z',
    description: 'ISO 8601 start date & time',
  })
  @IsDateString()
  startAt: string;

  @ApiProperty({ example: 60, minimum: 15, maximum: 180 })
  @IsInt()
  @Min(15)
  @Max(180)
  durationMinutes: number;

  @ApiProperty({ example: 8, minimum: 2, maximum: 50 })
  @IsInt()
  @Min(2)
  @Max(50)
  maxCapacity: number;

  @ApiProperty({ example: 'https://meet.google.com/abc-defg-hij' })
  @IsUrl()
  meetingUrl: string;

  @ApiProperty({ example: 'english', enum: DISCUSSION_LANGUAGES })
  @IsIn(DISCUSSION_LANGUAGES)
  language: string;

  @ApiProperty({ example: 'B1', enum: DISCUSSION_LEVELS })
  @IsIn(DISCUSSION_LEVELS)
  level: string;
}
