import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  PLACEMENT_QUESTION_TYPES,
  PLACEMENT_SKILLS,
  type PlacementQuestionType,
  type PlacementSkill,
} from '../placement.constants.js';

export class CreatePlacementQuestionDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  sectionId?: number;

  @ApiPropertyOptional({ enum: PLACEMENT_SKILLS, default: 'grammar' })
  @IsOptional()
  @IsIn(PLACEMENT_SKILLS)
  skill?: PlacementSkill;

  @ApiPropertyOptional({
    enum: PLACEMENT_QUESTION_TYPES,
    default: 'multiple_choice',
  })
  @IsOptional()
  @IsIn(PLACEMENT_QUESTION_TYPES)
  questionType?: PlacementQuestionType;

  @ApiPropertyOptional({
    description: 'Optional reading passage shown above the question',
  })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  passage?: string;

  @ApiPropertyOptional({
    description: 'Optional audio URL for listening questions',
  })
  @IsOptional()
  @IsUrl()
  audioUrl?: string;

  @ApiProperty({ example: 'She ___ to London twice this year.' })
  @IsString()
  @MinLength(5)
  questionText: string;

  @ApiProperty({
    example: ['go', 'went', 'has been', 'is going'],
    type: [String],
  })
  @IsArray()
  @ArrayMinSize(2)
  @IsString({ each: true })
  options: string[];

  @ApiProperty({
    example: 2,
    description: 'Zero-based index of the correct option',
  })
  @IsInt()
  @Min(0)
  correctOptionIndex: number;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  points?: number;

  @ApiProperty({ example: 1, minimum: 1 })
  @IsInt()
  @Min(1)
  sortOrder: number;
}
