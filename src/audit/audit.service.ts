import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface AuditLogInput {
  actorId?: number | null;
  action: string;
  targetEntity: string;
  targetId?: string | number | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

export interface AuditLogFilters {
  action?: string;
  targetEntity?: string;
  targetId?: string;
  actorId?: number;
  limit?: number;
  offset?: number;
}

const SENSITIVE_KEY_PATTERN =
  /password|otp|code|token|secret|authorization|apikey|api_key|privatekey|private_key|cookie/i;

type JsonPrimitive = string | number | boolean | null;
type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export function sanitizeAuditMetadata(
  value: unknown,
  depth = 0,
): JsonValue {
  if (depth > 6) {
    return '[TRUNCATED]';
  }
  if (value === null || value === undefined) {
    return null;
  }
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditMetadata(item, depth + 1));
  }
  if (typeof value === 'object') {
    const sanitized: { [key: string]: JsonValue } = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = sanitizeAuditMetadata(val, depth + 1);
      }
    }
    return sanitized;
  }
  if (typeof value === 'bigint' || typeof value === 'symbol') {
    return value.toString();
  }
  return '[UNSERIALIZABLE]';
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(input: AuditLogInput): Promise<void> {
    try {
      const sanitizedMetadata = input.metadata
        ? sanitizeAuditMetadata(input.metadata)
        : null;

      await this.prisma.orm.public.AuditLog.create({
        actorId: input.actorId ?? null,
        action: input.action,
        targetEntity: input.targetEntity,
        targetId:
          input.targetId !== undefined && input.targetId !== null
            ? String(input.targetId)
            : null,
        metadata: sanitizedMetadata,
        ipAddress: input.ipAddress ?? null,
      });
    } catch (error) {
      this.logger.error(
        `Failed to write audit log (${input.action} on ${input.targetEntity}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async findAll(filters: AuditLogFilters = {}) {
    const limit = Math.min(Math.max(filters.limit ?? 50, 1), 200);
    const offset = Math.max(filters.offset ?? 0, 0);

    const whereClause: Record<string, unknown> = {};
    if (filters.action) {
      whereClause.action = filters.action;
    }
    if (filters.targetEntity) {
      whereClause.targetEntity = filters.targetEntity;
    }
    if (filters.targetId) {
      whereClause.targetId = filters.targetId;
    }
    if (filters.actorId !== undefined) {
      whereClause.actorId = filters.actorId;
    }

    const logs = await this.prisma.orm.public.AuditLog.where(whereClause)
      .include('actor', (u) => u.select('id', 'fullName', 'phone'))
      .orderBy((l) => l.createdAt.desc())
      .all();

    const total = logs.length;
    const items = logs.slice(offset, offset + limit);

    return {
      items,
      total,
      limit,
      offset,
    };
  }
}
