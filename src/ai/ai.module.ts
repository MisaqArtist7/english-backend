import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../auth/auth.module';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { AiUserThrottlerGuard } from './guards/ai-user-throttler.guard';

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
