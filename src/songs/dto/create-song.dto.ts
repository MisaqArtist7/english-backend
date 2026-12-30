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

export const SONG_GENRES = [
  'pop',
  'rock',
  'acoustic',
  'slow',
  'indie',
  'hiphop',
] as const;

export class CreateSongDto {
  @ApiProperty({ example: 'Someone Like You' })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title: string;

  @ApiProperty({ example: 'someone-like-you-adele' })
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug must be lowercase alphanumeric with hyphens',
  })
  slug: string;

  @ApiProperty({ example: 'Adele' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  artist: string;

  @ApiPropertyOptional({
    example: 'Learn emotional past-tense expressions and natural contractions.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    example: 'I heard that you settled down\nThat you found a girl and you are married now',
  })
  @IsString()
  @MinLength(20)
  lyrics: string;

  @ApiPropertyOptional({
    example: 'شنیدم که سروسامان گرفتی\nدختری پیدا کردی و الان ازدواج کردی',
  })
  @IsOptional()
  @IsString()
  translationFa?: string;

  @ApiProperty({ example: 'https://cdn.example.com/songs/someone-like-you.mp3' })
  @IsUrl({ require_tld: false })
  audioUrl: string;

  @ApiPropertyOptional({
    example: 'https://cdn.example.com/songs/someone-like-you.jpg',
  })
  @IsOptional()
  @IsUrl({ require_tld: false })
  coverImageUrl?: string;

  @ApiPropertyOptional({ example: 'english', enum: ['english', 'german'] })
  @IsOptional()
  @IsIn(['english', 'german'])
  language?: string;

  @ApiPropertyOptional({
    example: 'B1',
    enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  })
  @IsOptional()
  @IsIn(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
  level?: string;

  @ApiPropertyOptional({ example: 'pop', enum: SONG_GENRES })
  @IsOptional()
  @IsIn(SONG_GENRES)
  genre?: string;

  @ApiPropertyOptional({ example: 4 })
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
