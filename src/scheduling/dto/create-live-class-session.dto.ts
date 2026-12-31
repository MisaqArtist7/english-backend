import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateLiveClassSessionDto {
  @ApiProperty({ example: 'جلسه اول: آشنایی با ساختار آزمون آیلتس' })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  sessionNumber?: number;

  @ApiProperty({ example: '2027-01-10T15:30:00.000Z' })
  @IsDateString()
  startsAt: string;

  @ApiProperty({ example: '2027-01-10T17:00:00.000Z' })
  @IsDateString()
  endsAt: string;

  @ApiPropertyOptional({
    example: 'https://meet.google.com/abc-defg-hij',
    description: 'Optional session-specific meeting URL (defaults to live class meetingUrl)',
  })
  @IsOptional()
  @IsUrl()
  meetingUrl?: string;
}
