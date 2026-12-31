import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  StorageProvider,
  StoragePutInput,
  StoragePutResult,
} from '../storage.types.js';

/**
 * S3 / Cloudflare R2-compatible storage adapter seam.
 * Activate via STORAGE_PROVIDER=s3 once S3_ENDPOINT, S3_BUCKET,
 * S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY are provisioned.
 */
@Injectable()
export class S3StorageProvider implements StorageProvider {
  readonly name = 's3';

  constructor(private readonly configService: ConfigService) {}

  private assertConfigured() {
    const bucket = this.configService.get<string>('S3_BUCKET')?.trim();
    const endpoint = this.configService.get<string>('S3_ENDPOINT')?.trim();
    if (!bucket || !endpoint) {
      throw new ServiceUnavailableException(
        'Object storage (S3 / Cloudflare R2) is selected but S3_BUCKET or S3_ENDPOINT is not configured.',
      );
    }
    return { bucket, endpoint };
  }

  put(_input: StoragePutInput): Promise<StoragePutResult> {
    this.assertConfigured();
    return Promise.reject(
      new ServiceUnavailableException(
        'S3 / R2 SDK client adapter must be bound before uploading to remote object storage.',
      ),
    );
  }

  delete(_key: string): Promise<void> {
    this.assertConfigured();
    return Promise.reject(
      new ServiceUnavailableException(
        'S3 / R2 SDK client adapter must be bound before deleting from remote object storage.',
      ),
    );
  }
}
