import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class VerifyOtpDto {
  @ApiProperty({
    example: '09123456789',
    description: '11-digit Iranian mobile number starting with 09',
  })
  @IsString()
  @Matches(/^09\d{9}$/, {
    message: 'Phone number must be a valid 11-digit mobile number (e.g. 09123456789)',
  })
  phone: string;

  @ApiProperty({
    example: '123456',
    description: '6-digit numeric OTP code',
  })
  @IsString()
  @Matches(/^\d{6}$/, {
    message: 'OTP code must be a 6-digit number',
  })
  code: string;

  @ApiPropertyOptional({
    example: 'Ali Ahmadi',
    description: 'Full name (required only for first-time registration)',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName?: string;
}
