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

export const BOOK_CATEGORIES = [
  'story',
  'grammar',
  'vocabulary',
  'ielts',
  'business',
  'general',
] as const;

export class CreateBookDto {
  @ApiProperty({ example: 'Short Stories in English for Beginners' })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title: string;

  @ApiProperty({ example: 'short-stories-english-beginners' })
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug must be lowercase alphanumeric with hyphens',
  })
  slug: string;

  @ApiPropertyOptional({ example: 'Olly Richards' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  author?: string;

  @ApiPropertyOptional({
    example: 'An engaging collection of short stories for A2-B1 learners.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/books/cover.jpg' })
  @IsOptional()
  @IsUrl({ require_tld: false })
  coverImageUrl?: string;

  @ApiProperty({ example: 'https://cdn.example.com/books/short-stories.pdf' })
  @IsUrl({ require_tld: false })
  fileUrl: string;

  @ApiPropertyOptional({
    example: 'https://cdn.example.com/books/short-stories.mp3',
  })
  @IsOptional()
  @IsUrl({ require_tld: false })
  audioUrl?: string;

  @ApiProperty({ example: 'english', enum: ['english', 'german'] })
  @IsIn(['english', 'german'])
  language: string;

  @ApiProperty({ example: 'A2', enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] })
  @IsIn(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
  level: string;

  @ApiPropertyOptional({ example: 'story', enum: BOOK_CATEGORIES })
  @IsOptional()
  @IsIn(BOOK_CATEGORIES)
  category?: string;

  @ApiPropertyOptional({ example: 120 })
  @IsOptional()
  @IsInt()
  @Min(1)
  pagesCount?: number;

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
