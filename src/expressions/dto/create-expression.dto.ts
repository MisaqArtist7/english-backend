import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export const EXPRESSION_TYPES = ['idiom', 'proverb'] as const;
export const EXPRESSION_CATEGORIES = [
  'daily',
  'work',
  'travel',
  'ielts',
  'wisdom',
  'relationships',
] as const;

export class CreateExpressionDto {
  @ApiProperty({ example: 'idiom', enum: EXPRESSION_TYPES })
  @IsIn(EXPRESSION_TYPES)
  type: string;

  @ApiProperty({ example: 'Break the ice' })
  @IsString()
  @MinLength(2)
  @MaxLength(240)
  phrase: string;

  @ApiProperty({ example: 'یخِ جمع را شکستن، شروع کردن مکالمه در فضای رسمی' })
  @IsString()
  @MinLength(2)
  @MaxLength(400)
  meaningFa: string;

  @ApiPropertyOptional({
    example: 'ترجمه تحت‌اللفظی: یخ را شکستن',
    description: 'Literal translation or Persian proverb equivalent',
  })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  literalMeaningFa?: string;

  @ApiProperty({
    example: 'He told a funny story to break the ice at the start of the meeting.',
  })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  exampleSentence: string;

  @ApiPropertyOptional({
    example: 'او یک داستان خنده‌دار تعریف کرد تا ابتدای جلسه یخ جمع را بشکند.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  exampleMeaningFa?: string;

  @ApiPropertyOptional({ example: 'english', enum: ['english', 'german'] })
  @IsOptional()
  @IsIn(['english', 'german'])
  language?: string;

  @ApiPropertyOptional({
    example: 'B1',
    enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  })
  @IsOptional()
  @IsIn(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
  level?: string;

  @ApiPropertyOptional({ example: 'daily', enum: EXPRESSION_CATEGORIES })
  @IsOptional()
  @IsIn(EXPRESSION_CATEGORIES)
  category?: string;

  @ApiPropertyOptional({ enum: ['draft', 'published'], default: 'published' })
  @IsOptional()
  @IsIn(['draft', 'published'])
  status?: string;
}
