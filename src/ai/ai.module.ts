import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../auth/auth.module.js';
import { AiController } from './ai.controller.js';
import { AiService } from './ai.service.js';
import { AiUserThrottlerGuard } from './guards/ai-user-throttler.guard.js';

@Module({
  imports: [
    AuthModule,
    ThrottlerModule.forRoot([
      {
        name: 'ai_chat',
        ttl: 3_600_000, // 1 hour
        limit: 20,
      },
    ]),
  ],
  controllers: [AiController],
  providers: [AiService, AiUserThrottlerGuard],
  exports: [AiService],
})
export class AiModule {}
