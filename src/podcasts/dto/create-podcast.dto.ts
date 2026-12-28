import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreatePodcastDto {
  @ApiProperty({ example: 'Episode 1: Everyday English Idioms' })
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  title: string;

  @ApiProperty({ example: 'everyday-english-idioms-ep-1' })
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug must be lowercase alphanumeric with hyphens',
  })
  slug: string;

  @ApiPropertyOptional({ example: 'Learn 10 natural idioms used in daily conversations.' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    example: 'Welcome to episode one. Today we explore ten common English idioms...',
    description: 'Full podcast text transcription for SEO indexing',
  })
  @IsString()
  @MinLength(20)
  transcription: string;

  @ApiProperty({ example: 'https://cdn.example.com/podcasts/ep1.mp3' })
  @IsUrl({ require_tld: false })
  audioUrl: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/podcasts/ep1-cover.jpg' })
  @IsOptional()
  @IsUrl({ require_tld: false })
  coverImageUrl?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  episodeNumber?: number;

  @ApiProperty({ example: 'english', enum: ['english', 'german'] })
  @IsIn(['english', 'german'])
  language: string;

  @ApiProperty({ example: 'B1', enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] })
  @IsIn(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
  level: string;

  @ApiPropertyOptional({ example: 14 })
  @IsOptional()
  @IsInt()
  @Min(1)
  durationMinutes?: number;

  @ApiPropertyOptional({ maxLength: 70 })
  @IsOptional()
  @IsString()
  @MaxLength(70)
  metaTitle?: string;

  @ApiPropertyOptional({ maxLength: 170 })
  @IsOptional()
  @IsString()
  @MaxLength(170)
  metaDescription?: string;

  @ApiPropertyOptional({ enum: ['draft', 'published'], default: 'draft' })
  @IsOptional()
  @IsIn(['draft', 'published'])
  status?: string;
}
