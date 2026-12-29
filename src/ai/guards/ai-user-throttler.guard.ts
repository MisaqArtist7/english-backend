import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { JwtPayload } from '../../auth/interfaces/jwt-payload.interface.js';

/**
 * Tracks rate-limit quotas per authenticated user ID (falling back to IP if unavailable).
 * Must be placed after JwtAuthGuard in @UseGuards(JwtAuthGuard, AiUserThrottlerGuard).
 */
@Injectable()
export class AiUserThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(
    req: Record<string, unknown>,
  ): Promise<string> {
    const user = req.user as JwtPayload | undefined;
    if (user?.sub !== undefined) {
      return Promise.resolve(`ai-user:${user.sub}`);
    }

    const ip = typeof req.ip === 'string' ? req.ip : 'unknown';
    return Promise.resolve(`ai-ip:${ip}`);
  }
}
