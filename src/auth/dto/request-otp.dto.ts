import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

export class RequestOtpDto {
  @ApiProperty({
    example: '09123456789',
    description: '11-digit Iranian mobile number starting with 09',
  })
  @IsString()
  @Matches(/^09\d{9}$/, {
    message: 'Phone number must be a valid 11-digit mobile number (e.g. 09123456789)',
  })
  phone: string;
}
