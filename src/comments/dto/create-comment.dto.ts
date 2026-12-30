import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const COMMENTABLE_TYPES = ['podcast', 'course', 'book', 'song'] as const;

export class CreateCommentDto {
  @ApiProperty({ example: 'podcast', enum: COMMENTABLE_TYPES })
  @IsIn(COMMENTABLE_TYPES)
  commentableType: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  commentableId: number;

  @ApiPropertyOptional({
    example: null,
    description: 'Parent comment ID for nested replies',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  parentId?: number;

  @ApiProperty({ example: 'This podcast episode was super helpful!' })
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  body: string;
}
