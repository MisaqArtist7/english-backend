import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AiController } from './ai.controller.js';
import { AiService } from './ai.service.js';
import { AiUserThrottlerGuard } from './guards/ai-user-throttler.guard.js';

@Module({
  imports: [AuthModule],
  controllers: [AiController],
  providers: [AiService, AiUserThrottlerGuard],
  exports: [AiService],
})
export class AiModule {}
