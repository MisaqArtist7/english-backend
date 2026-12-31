import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import {
  PLACEMENT_PLATFORMS,
  type PlacementPlatform,
} from '../placement.constants.js';

export class CreatePlacementRequestDto {
  @ApiPropertyOptional({ enum: ['english', 'german'], default: 'english' })
  @IsOptional()
  @IsIn(['english', 'german'])
  language?: 'english' | 'german';

  @ApiProperty({
    enum: PLACEMENT_PLATFORMS,
    example: 'bale',
    description: 'External communication messenger (Bale or Eitaa)',
  })
  @IsIn(PLACEMENT_PLATFORMS)
  preferredPlatform: PlacementPlatform;

  @ApiPropertyOptional({
    example: '@ali_learner',
    description: 'Optional student username/handle on Bale or Eitaa',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  studentContactHandle?: string;

  @ApiPropertyOptional({
    example: 'هدف من آمادگی آیلتس است و عصرها پاسخ‌گو هستم.',
    description: 'Optional note for the assessing instructor',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  studentNote?: string;
}
