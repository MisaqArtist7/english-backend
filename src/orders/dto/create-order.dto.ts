import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

export const ORDERABLE_TYPES = ['course', 'live_class'] as const;
export const PAYMENT_METHODS = ['card_to_card', 'gateway'] as const;

export class CreateOrderDto {
  @ApiProperty({ example: 'course', enum: ORDERABLE_TYPES })
  @IsIn(ORDERABLE_TYPES)
  orderableType: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  orderableId: number;

  @ApiPropertyOptional({ example: 'WELCOME20' })
  @IsOptional()
  @IsString()
  couponCode?: string;

  @ApiPropertyOptional({
    example: 'card_to_card',
    enum: PAYMENT_METHODS,
    default: 'card_to_card',
  })
  @IsOptional()
  @IsIn(PAYMENT_METHODS)
  paymentMethod?: string;
}
