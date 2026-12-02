import { Request } from 'express';

export interface JwtPayload {
  sub: number;
  phone: string;
  roles: string[];
}

export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}
