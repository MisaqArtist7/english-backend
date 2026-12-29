import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { JwtPayload } from '../../auth/interfaces/jwt-payload.interface.js';

const AI_RATE_LIMIT = 20;
const AI_RATE_TTL_MS = 3_600_000; // 1 hour

interface QuotaEntry {
  count: number;
  expiresAt: number;
}

/**
 * Tracks rate-limit quotas per authenticated user ID (falling back to IP if unavailable).
 * Must be placed after JwtAuthGuard in @UseGuards(JwtAuthGuard, AiUserThrottlerGuard).
 */
@Injectable()
export class AiUserThrottlerGuard implements CanActivate {
  private readonly store = new Map<string, QuotaEntry>();

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Record<string, unknown>>();
    const user = req.user as JwtPayload | undefined;
    const ip = typeof req.ip === 'string' ? req.ip : 'unknown';
    const key = user?.sub !== undefined ? `ai-user:${user.sub}` : `ai-ip:${ip}`;

    const now = Date.now();
    const existing = this.store.get(key);

    if (!existing || existing.expiresAt <= now) {
      this.store.set(key, { count: 1, expiresAt: now + AI_RATE_TTL_MS });
      return true;
    }

    if (existing.count >= AI_RATE_LIMIT) {
      throw new HttpException(
        'Rate limit exceeded (20 requests per hour per user)',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    existing.count += 1;
    return true;
  }
}
