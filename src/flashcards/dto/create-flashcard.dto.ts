import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const FLASHCARD_CATEGORIES = [
  'daily',
  'ielts',
  'work',
  'travel',
  'academic',
  'grammar',
] as const;

export const PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'phrase',
] as const;

export class FlashcardExampleDto {
  @ApiProperty({ example: 'She is remarkably resilient in difficult times.' })
  @IsString()
  @MinLength(3)
  @MaxLength(400)
  sentence: string;

  @ApiProperty({ example: 'او در شرایط سخت به‌طور شگفت‌انگیزی تاب‌آور است.' })
  @IsString()
  @MinLength(2)
  @MaxLength(400)
  translationFa: string;
}

export class CreateFlashcardDto {
  @ApiProperty({ example: 'Resilient' })
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  word: string;

  @ApiPropertyOptional({ example: '/rɪˈzɪl.jənt/' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  phonetic?: string;

  @ApiPropertyOptional({ example: 'adjective', enum: PARTS_OF_SPEECH })
  @IsOptional()
  @IsIn(PARTS_OF_SPEECH)
  partOfSpeech?: string;

  @ApiProperty({ example: 'تاب‌آور، مقاوم، انعطاف‌پذیر در برابر سختی‌ها' })
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  meaningFa: string;

  @ApiProperty({ type: [FlashcardExampleDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => FlashcardExampleDto)
  examples: FlashcardExampleDto[];

  @ApiPropertyOptional({ example: 'english', enum: ['english', 'german'] })
  @IsOptional()
  @IsIn(['english', 'german'])
  language?: string;

  @ApiPropertyOptional({
    example: 'B2',
    enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  })
  @IsOptional()
  @IsIn(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
  level?: string;

  @ApiPropertyOptional({ example: 'ielts', enum: FLASHCARD_CATEGORIES })
  @IsOptional()
  @IsIn(FLASHCARD_CATEGORIES)
  category?: string;

  @ApiPropertyOptional({ enum: ['draft', 'published'], default: 'published' })
  @IsOptional()
  @IsIn(['draft', 'published'])
  status?: string;
}
