import { BadRequestException, Injectable } from '@nestjs/common';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve, sep } from 'node:path';
import type {
  StorageProvider,
  StoragePutInput,
  StoragePutResult,
} from '../storage.types.js';

@Injectable()
export class LocalStorageProvider implements StorageProvider {
  readonly name = 'local';
  private readonly rootDir = resolve(process.cwd(), 'uploads');

  private safeResolve(key: string): string {
    const normalized = key.replace(/^\/+/, '');
    const fullPath = resolve(this.rootDir, normalized);
    if (!fullPath.startsWith(`${this.rootDir}${sep}`)) {
      throw new BadRequestException('Invalid storage key');
    }
    return fullPath;
  }

  async put(input: StoragePutInput): Promise<StoragePutResult> {
    const fullPath = this.safeResolve(input.key);
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, input.buffer);

    const normalizedBase = (input.baseUrl ?? '').replace(/\/+$/, '');
    const url = normalizedBase
      ? `${normalizedBase}/uploads/${input.key}`
      : `/uploads/${input.key}`;

    return {
      key: input.key,
      url,
      filename: basename(input.key),
      size: input.buffer.length,
      mimeType: input.contentType,
      visibility: input.visibility,
      provider: this.name,
    };
  }

  async delete(key: string): Promise<void> {
    const fullPath = this.safeResolve(key);
    try {
      await unlink(fullPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
  }

  resolveLocalPath(key: string): string | null {
    try {
      return this.safeResolve(key);
    } catch {
      return null;
    }
  }
}
