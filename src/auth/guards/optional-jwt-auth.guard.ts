import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  AuthenticatedRequest,
  JwtPayload,
} from '../interfaces/jwt-payload.interface.js';

/**
 * Attaches request.user when a valid Bearer token is present and the account
 * is active (not banned or soft-deleted), while still allowing guest requests.
 */
@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;

    if (!header) {
      return true;
    }

    const [type, token] = header.split(' ');
    if (type !== 'Bearer' || !token) {
      return true;
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token);
      const dbUser = await this.prisma.orm.public.User.where({
        id: payload.sub,
      })
        .include('userRoles', (ur) => ur.include('role'))
        .first();

      if (dbUser && !dbUser.isBanned && dbUser.deletedAt === null) {
        request.user = {
          sub: dbUser.id,
          phone: dbUser.phone,
          roles: dbUser.userRoles.map((ur) => ur.role.name),
        };
      }
    } catch {
      // Ignore invalid token on public optional-auth routes
    }

    return true;
  }
}
