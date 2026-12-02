import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Contract } from '../../prisma/schema.d.js';

function loadContract() {
  const schemaPath = join(process.cwd(), 'prisma', 'schema.json');
  const raw = JSON.parse(readFileSync(schemaPath, 'utf-8')) as unknown;
  return contractFromJson<Contract>(raw);
}

/**
 * Global NestJS service exposing the typed Prisma 8 ORM client.
 */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly client;
  readonly orm;

  constructor(private readonly configService: ConfigService) {
    const contract = loadContract();
    const url = this.configService.getOrThrow<string>('DATABASE_URL');

    this.client = postgres({ contract, url });
    this.orm = this.client.orm;
  }

  async onModuleDestroy(): Promise<void> {
    const closable = this.client as unknown as {
      close?: () => Promise<void>;
    };
    if (typeof closable.close === 'function') {
      await closable.close();
    }
  }
}
