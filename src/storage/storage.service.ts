import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { LocalStorageProvider } from './providers/local-storage.provider.js';
import { S3StorageProvider } from './providers/s3-storage.provider.js';
import {
  ASSET_RULES,
  type AssetKind,
  type AssetVisibility,
  type StorageProvider,
  type StoragePutResult,
  type UploadedFilePayload,
} from './storage.types.js';

@Injectable()
export class StorageService {
  private readonly providers: Map<string, StorageProvider>;

  constructor(
    private readonly configService: ConfigService,
    localProvider: LocalStorageProvider,
    s3Provider: S3StorageProvider,
  ) {
    this.providers = new Map<string, StorageProvider>([
      [localProvider.name, localProvider],
      [s3Provider.name, s3Provider],
    ]);
  }

  getActiveProvider(): StorageProvider {
    const selected = (
      this.configService.get<string>('STORAGE_PROVIDER', 'local') || 'local'
    ).toLowerCase();
    return this.providers.get(selected) ?? this.providers.get('local')!;
  }

  async uploadFile(
    file: UploadedFilePayload | undefined,
    options: {
      kind: AssetKind;
      folder: string;
      visibility?: AssetVisibility;
      baseUrl?: string;
    },
  ): Promise<StoragePutResult> {
    if (!file || !file.buffer?.length) {
      throw new BadRequestException('No file uploaded');
    }

    const rules = ASSET_RULES[options.kind];
    if (file.size > rules.maxBytes) {
      throw new BadRequestException(rules.sizeError);
    }

    const mappedExt = rules.allowedMime[file.mimetype.toLowerCase()];
    if (!mappedExt) {
      throw new BadRequestException(rules.typeError);
    }

    const originalExt = extname(file.originalname).toLowerCase();
    const safeExt =
      originalExt && Object.values(rules.allowedMime).includes(originalExt)
        ? originalExt
        : mappedExt;

    const safeFolder = options.folder
      .replace(/\.\./g, '')
      .replace(/^\/+|\/+$/g, '');
    const visibility = options.visibility ?? 'public';
    const prefix = visibility === 'private' ? `private/${safeFolder}` : safeFolder;
    const filename = `${Date.now()}-${randomUUID()}${safeExt}`;
    const key = `${prefix}/${filename}`;

    return this.getActiveProvider().put({
      key,
      buffer: file.buffer,
      contentType: file.mimetype,
      visibility,
      baseUrl: options.baseUrl,
    });
  }

  async deleteFile(key: string): Promise<void> {
    if (!key || key.includes('..')) {
      throw new BadRequestException('Invalid storage key');
    }
    await this.getActiveProvider().delete(key);
  }
}
