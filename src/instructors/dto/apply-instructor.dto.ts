import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const SUPPORTED_LANGUAGES = ['english', 'german'] as const;

export class ApplyInstructorDto {
  @ApiProperty({
    example: 'IELTS & Business English Specialist',
    description: 'Short professional headline',
  })
  @IsString()
  @MinLength(5)
  @MaxLength(150)
  headline: string;

  @ApiProperty({
    example: 'sara-mohammadi',
    description: 'Unique URL-friendly slug (lowercase letters, numbers, hyphens)',
  })
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug must be lowercase alphanumeric with hyphens (e.g. sara-mohammadi)',
  })
  slug: string;

  @ApiProperty({
    example: 'Over 7 years of teaching IELTS speaking and academic writing.',
    description: 'Detailed instructor biography',
  })
  @IsString()
  @MinLength(20)
  bio: string;

  @ApiPropertyOptional({
    example: '1994-05-12',
    description: 'ISO 8601 birth date from calendar picker; age is calculated automatically',
  })
  @IsOptional()
  @IsDateString()
  birthDate?: string;

  @ApiProperty({
    example: ['english', 'german'],
    enum: SUPPORTED_LANGUAGES,
    isArray: true,
    description: 'Languages taught by the instructor',
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsIn(SUPPORTED_LANGUAGES, { each: true })
  languages: string[];

  @ApiPropertyOptional({
    example: ['CELTA', 'IELTS 8.5', 'Goethe C1'],
    type: [String],
    description: 'Optional list of teaching certificates',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  certificates?: string[];

  @ApiPropertyOptional({
    example: 7,
    minimum: 0,
    maximum: 60,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  experienceYears?: number;

  @ApiPropertyOptional({
    example: 'https://cdn.example.com/videos/sara-intro.mp4',
  })
  @IsOptional()
  @IsUrl()
  introVideoUrl?: string;

  @ApiPropertyOptional({
    example: 'Sara Mohammadi | IELTS & German Teacher',
    description: 'Optional SEO <title> (recommended max 60-70 chars)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(70)
  metaTitle?: string;

  @ApiPropertyOptional({
    example: 'Book IELTS & German classes with Sara Mohammadi, CELTA certified instructor.',
    description: 'Optional SEO meta description (recommended max 160 chars)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(170)
  metaDescription?: string;
}
