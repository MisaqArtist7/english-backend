import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';

export class CreatePlacementQuestionDto {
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
