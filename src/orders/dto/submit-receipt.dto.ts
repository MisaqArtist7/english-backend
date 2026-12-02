import { ApiProperty } from '@nestjs/swagger';
import { IsUrl } from 'class-validator';

export class SubmitReceiptDto {
  @ApiProperty({
    example: 'https://cdn.example.com/receipts/order-12-receipt.jpg',
    description: 'Uploaded bank transfer receipt image URL',
  })
  @IsUrl()
  receiptImageUrl: string;
}
