import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { ZarinpalGatewayProvider } from './providers/zarinpal.provider.js';

@Module({
  imports: [OrdersModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, ZarinpalGatewayProvider],
  exports: [PaymentsService],
})
export class PaymentsModule {}
