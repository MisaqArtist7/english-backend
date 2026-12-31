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
import { PLACEMENT_SKILLS, type PlacementSkill } from '../placement.constants.js';

export class CreatePlacementSectionDto {
  @ApiProperty({ enum: PLACEMENT_SKILLS, example: 'grammar' })
  @IsIn(PLACEMENT_SKILLS)
  skill: PlacementSkill;

  @ApiProperty({ example: 'بخش اول: گرامر (Grammar)' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  title: string;

  @ApiPropertyOptional({
    example: 'ارزیابی تسلط بر زمان‌ها، ساختار جمله و گرامر کاربردی',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ example: 1, minimum: 1 })
  @IsInt()
  @Min(1)
  sortOrder: number;
}
