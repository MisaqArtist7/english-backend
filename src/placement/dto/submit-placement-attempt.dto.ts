import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class PlacementAnswerItemDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  questionId: number;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(0)
  selectedOptionIndex: number;
}

export class SubmitPlacementAttemptDto {
  @ApiProperty({ type: [PlacementAnswerItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PlacementAnswerItemDto)
  answers: PlacementAnswerItemDto[];

  @ApiPropertyOptional({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description:
      'Optional client-generated idempotency key to prevent accidental duplicate submissions',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  submissionKey?: string;
}
