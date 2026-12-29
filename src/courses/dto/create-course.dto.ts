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

export const COURSE_LANGUAGES = ['english', 'german'] as const;
export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export const COURSE_STATUSES = ['draft', 'published', 'archived'] as const;

export class CreateCourseDto {
  @ApiProperty({ example: 'IELTS Speaking Band 8 Masterclass' })
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  title: string;

  @ApiProperty({ example: 'ielts-speaking-band-8' })
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug must be lowercase alphanumeric with hyphens',
  })
  slug: string;

  @ApiProperty({
    example: 'Complete video course covering all 3 parts of IELTS Speaking.',
  })
  @IsString()
  @MinLength(20)
  description: string;

  @ApiProperty({ example: 'https://cdn.example.com/courses/ielts-speaking.jpg' })
  @IsUrl({ require_tld: false })
  thumbnailUrl: string;

  @ApiProperty({ example: 'english', enum: COURSE_LANGUAGES })
  @IsIn(COURSE_LANGUAGES)
  language: string;

  @ApiProperty({ example: 'B2', enum: CEFR_LEVELS })
  @IsIn(CEFR_LEVELS)
  level: string;

  @ApiProperty({ example: 1500000, description: 'Original price in Toman' })
  @IsInt()
  @Min(0)
  price: number;

  @ApiPropertyOptional({
    example: 1050000,
    description: 'Optional discounted price (must be lower than price)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  discountPrice?: number | null;

  @ApiPropertyOptional({
    example: 2,
    default: 0,
    description: 'Number of free discussion credits gifted upon purchasing this course',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  freeDiscussionBonus?: number;

  @ApiPropertyOptional({
    example: 'IELTS Speaking Band 8 Course | Learn English Online',
    description: 'Optional SEO <title> (recommended max 60-70 chars)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(70)
  metaTitle?: string;

  @ApiPropertyOptional({
    example: 'Master IELTS Speaking Parts 1-3 with real mock answers and feedback.',
    description: 'Optional SEO meta description (recommended max 160 chars)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(170)
  metaDescription?: string;

  @ApiPropertyOptional({
    example: 'draft',
    enum: COURSE_STATUSES,
    default: 'draft',
  })
  @IsOptional()
  @IsIn(COURSE_STATUSES)
  status?: string;
}
