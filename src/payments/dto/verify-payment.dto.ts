import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class VerifyPaymentDto {
  @ApiProperty({
    example: 'A00000000000000000000000000000000000',
    description: 'Gateway authority / transaction reference returned in callback',
  })
  @IsString()
  @MinLength(4)
  @MaxLength(150)
  authority: string;

  @ApiPropertyOptional({
    example: 'OK',
    description:
      'Optional gateway callback status hint (never trusted alone; backend always verifies with gateway)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  status?: string;
}
