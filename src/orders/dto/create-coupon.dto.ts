import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const DISCOUNT_TYPES = ['percentage', 'fixed'] as const;

export class CreateCouponDto {
  @ApiProperty({ example: 'WELCOME20' })
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  code: string;

  @ApiProperty({ example: 'percentage', enum: DISCOUNT_TYPES })
  @IsIn(DISCOUNT_TYPES)
  discountType: string;

  @ApiProperty({
    example: 20,
    description: 'Percentage (1-100) or fixed Toman amount',
  })
  @IsInt()
  @Min(1)
  discountValue: number;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxUses?: number;

  @ApiPropertyOptional({ example: '2027-01-01T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
