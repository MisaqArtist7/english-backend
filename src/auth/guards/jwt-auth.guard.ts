import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  AuthenticatedRequest,
  JwtPayload,
} from '../interfaces/jwt-payload.interface.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractBearerToken(request);

    if (!token) {
      throw new UnauthorizedException('Missing authorization token');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    const dbUser = await this.prisma.orm.public.User.where({ id: payload.sub })
      .include('userRoles', (ur) => ur.include('role'))
      .first();

    if (!dbUser || dbUser.deletedAt !== null) {
      throw new UnauthorizedException('Account is no longer active');
    }

    if (dbUser.isBanned) {
      throw new ForbiddenException('Your account has been suspended');
    }

    request.user = {
      sub: dbUser.id,
      phone: dbUser.phone,
      roles: dbUser.userRoles.map((ur) => ur.role.name),
    };

    return true;
  }

  private extractBearerToken(request: AuthenticatedRequest): string | null {
    const header = request.headers.authorization;
    if (!header) {
      return null;
    }

    const [type, token] = header.split(' ');
    return type === 'Bearer' && token ? token : null;
  }
}
