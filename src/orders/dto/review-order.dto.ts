import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class ReviewOrderDto {
  @ApiProperty({ example: 'paid', enum: ['paid', 'rejected'] })
  @IsIn(['paid', 'rejected'])
  decision: 'paid' | 'rejected';

  @ApiPropertyOptional({
    example: 'Receipt verified against bank statement.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  adminNote?: string;
}
