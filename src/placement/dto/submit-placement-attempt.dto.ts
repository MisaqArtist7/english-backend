import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsInt, Min, ValidateNested } from 'class-validator';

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
}
