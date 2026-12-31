import { BadRequestException } from '@nestjs/common';
import { jest } from '@jest/globals';
import { StorageService } from './storage.service.js';

describe('StorageService', () => {
  const createService = () => {
    const putMock = jest.fn(async (input: Record<string, unknown>) => ({
      key: input.key,
      url: `http://localhost:4000/uploads/${input.key as string}`,
      filename: 'file.png',
      size: 100,
      mimeType: input.contentType,
      visibility: input.visibility,
      provider: 'local',
    }));
    const deleteMock = jest.fn(async () => undefined);

    const service = new StorageService(
      { get: jest.fn(() => 'local') } as never,
      { name: 'local', put: putMock, delete: deleteMock } as never,
      { name: 's3', put: jest.fn(), delete: jest.fn() } as never,
    );

    return { service, putMock, deleteMock };
  };

  it('rejects disallowed MIME types', async () => {
    const { service } = createService();
    await expect(
      service.uploadFile(
        {
          originalname: 'malware.exe',
          mimetype: 'application/x-msdownload',
          size: 512,
          buffer: Buffer.from('abc'),
        },
        { kind: 'image', folder: 'courses/thumbnails' },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects oversized files', async () => {
    const { service } = createService();
    await expect(
      service.uploadFile(
        {
          originalname: 'huge.png',
          mimetype: 'image/png',
          size: 10 * 1024 * 1024, // 10MB > 5MB image limit
          buffer: Buffer.from('abc'),
        },
        { kind: 'image', folder: 'courses/thumbnails' },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('prefixes private assets under private/ and prevents path traversal on delete', async () => {
    const { service, putMock } = createService();
    const res = await service.uploadFile(
      {
        originalname: 'lesson.mp4',
        mimetype: 'video/mp4',
        size: 1024,
        buffer: Buffer.from('video-bytes'),
      },
      { kind: 'video', folder: 'courses/videos', visibility: 'private' },
    );

    expect(putMock).toHaveBeenCalledTimes(1);
    expect(res.key.startsWith('private/courses/videos/')).toBe(true);
    await expect(service.deleteFile('../etc/passwd')).rejects.toThrow(
      BadRequestException,
    );
  });
});
