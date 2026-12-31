import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CEFR_LEVELS, type CefrLevel } from '../placement.constants.js';

export class SubmitPlacementReviewDto {
  @ApiProperty({ enum: CEFR_LEVELS, example: 'B1' })
  @IsIn(CEFR_LEVELS)
  overallCefrLevel: CefrLevel;

  @ApiPropertyOptional({ enum: CEFR_LEVELS, example: 'B1' })
  @IsOptional()
  @IsIn(CEFR_LEVELS)
  speakingLevel?: CefrLevel;

  @ApiPropertyOptional({ enum: CEFR_LEVELS, example: 'B2' })
  @IsOptional()
  @IsIn(CEFR_LEVELS)
  listeningLevel?: CefrLevel;

  @ApiPropertyOptional({ enum: CEFR_LEVELS, example: 'B1' })
  @IsOptional()
  @IsIn(CEFR_LEVELS)
  grammarLevel?: CefrLevel;

  @ApiPropertyOptional({ enum: CEFR_LEVELS, example: 'B1' })
  @IsOptional()
  @IsIn(CEFR_LEVELS)
  vocabularyLevel?: CefrLevel;

  @ApiPropertyOptional({ enum: CEFR_LEVELS, example: 'B2' })
  @IsOptional()
  @IsIn(CEFR_LEVELS)
  readingLevel?: CefrLevel;

  @ApiPropertyOptional({ example: 75, minimum: 0, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  pronunciationScore?: number;

  @ApiPropertyOptional({ example: 70, minimum: 0, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  fluencyScore?: number;

  @ApiPropertyOptional({
    example: 'دایره لغات روزمره خوب و درک مطلب دقیق.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  strengths?: string;

  @ApiPropertyOptional({
    example: 'نیاز به تمرین بیشتر در زمان‌های کامل و روانی مکالمه.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  weaknesses?: string;

  @ApiPropertyOptional({
    example: 'پیشنهاد می‌شود با دوره B1 مکالمه و جلسات Free Discussion شروع کنید.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  recommendations?: string;

  @ApiPropertyOptional({
    description: 'Internal instructor/admin notes (not shown to students)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  privateNotes?: string;
}
