import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ExpressionsController } from './expressions.controller.js';
import { ExpressionsService } from './expressions.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ExpressionsController],
  providers: [ExpressionsService],
  exports: [ExpressionsService],
})
export class ExpressionsModule {}
