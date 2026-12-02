import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const LIVE_CLASS_TYPES = ['group', 'private'] as const;
export const LIVE_CLASS_LANGUAGES = ['english', 'german'] as const;
export const LIVE_CLASS_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export const LIVE_CLASS_STATUSES = [
  'open',
  'full',
  'in_progress',
  'completed',
  'cancelled',
] as const;

export class CreateLiveClassDto {
  @ApiProperty({ example: 'IELTS Intensive Speaking Cohort (Group)' })
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  title: string;

  @ApiProperty({ example: 'ielts-intensive-speaking-cohort' })
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug must be lowercase alphanumeric with hyphens',
  })
  slug: string;

  @ApiPropertyOptional({
    example: 'Live interactive speaking practice with real-time band feedback.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'group', enum: LIVE_CLASS_TYPES })
  @IsIn(LIVE_CLASS_TYPES)
  classType: string;

  @ApiProperty({ example: 'english', enum: LIVE_CLASS_LANGUAGES })
  @IsIn(LIVE_CLASS_LANGUAGES)
  language: string;

  @ApiProperty({ example: 'B2', enum: LIVE_CLASS_LEVELS })
  @IsIn(LIVE_CLASS_LEVELS)
  level: string;

  @ApiProperty({ example: 10, minimum: 1, maximum: 100 })
  @IsInt()
  @Min(1)
  @Max(100)
  maxCapacity: number;

  @ApiProperty({ example: 12, minimum: 1, maximum: 200 })
  @IsInt()
  @Min(1)
  @Max(200)
  totalSessions: number;

  @ApiProperty({ example: 'Saturdays & Mondays 18:00 - 19:30' })
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  scheduleDescription: string;

  @ApiProperty({ example: '2026-12-15T14:30:00.000Z' })
  @IsDateString()
  startsAt: string;

  @ApiProperty({ example: '2027-01-30T16:00:00.000Z' })
  @IsDateString()
  endsAt: string;

  @ApiProperty({ example: 'https://meet.google.com/live-class-room' })
  @IsUrl()
  meetingUrl: string;

  @ApiProperty({ example: 3000000 })
  @IsInt()
  @Min(0)
  price: number;

  @ApiPropertyOptional({ example: 2400000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  discountPrice?: number | null;

  @ApiPropertyOptional({ example: 3, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  freeDiscussionBonus?: number;

  @ApiPropertyOptional({ maxLength: 70 })
  @IsOptional()
  @IsString()
  @MaxLength(70)
  metaTitle?: string;

  @ApiPropertyOptional({ maxLength: 170 })
  @IsOptional()
  @IsString()
  @MaxLength(170)
  metaDescription?: string;

  @ApiPropertyOptional({ enum: LIVE_CLASS_STATUSES, default: 'open' })
  @IsOptional()
  @IsIn(LIVE_CLASS_STATUSES)
  status?: string;
}
