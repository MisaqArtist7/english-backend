import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsUrl, Min } from 'class-validator';

export const SUPPORTED_ONLINE_GATEWAYS = ['zarinpal'] as const;
export type SupportedOnlineGateway = (typeof SUPPORTED_ONLINE_GATEWAYS)[number];

export class InitiatePaymentDto {
  @ApiProperty({ example: 12 })
  @IsInt()
  @Min(1)
  orderId: number;

  @ApiPropertyOptional({
    enum: SUPPORTED_ONLINE_GATEWAYS,
    default: 'zarinpal',
  })
  @IsOptional()
  @IsIn(SUPPORTED_ONLINE_GATEWAYS)
  provider?: SupportedOnlineGateway;

  @ApiPropertyOptional({
    example: 'https://vocalin.ir/panel/student/payment-callback',
    description: 'Optional override for gateway callback URL',
  })
  @IsOptional()
  @IsUrl({ require_tld: false })
  callbackUrl?: string;
}
