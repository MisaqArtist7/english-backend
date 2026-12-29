import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateLessonDto {
  @ApiProperty({ example: 'Part 1: Natural Fluency & Common Topics' })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title: string;

  @ApiProperty({ example: 'part-1-natural-fluency' })
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug must be lowercase alphanumeric with hyphens',
  })
  slug: string;

  @ApiPropertyOptional({
    example: 'Learn how to extend your answers naturally without sounding rehearsed.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'https://cdn.example.com/videos/lesson-1.mp4' })
  @IsUrl({ require_tld: false })
  videoUrl: string;

  @ApiPropertyOptional({ example: true, default: false })
  @IsOptional()
  @IsBoolean()
  isFreePreview?: boolean;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/pdfs/lesson-1.pdf' })
  @IsOptional()
  @IsUrl({ require_tld: false })
  attachmentUrl?: string;

  @ApiProperty({ example: 1, minimum: 1 })
  @IsInt()
  @Min(1)
  sortOrder: number;

  @ApiProperty({ example: 18, minimum: 1, description: 'Duration in minutes' })
  @IsInt()
  @Min(1)
  durationMinutes: number;
}
