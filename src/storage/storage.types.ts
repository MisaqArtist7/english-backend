export type AssetKind =
  | 'image'
  | 'audio'
  | 'video'
  | 'pdf'
  | 'attachment'
  | 'voice_assessment';

export type AssetVisibility = 'public' | 'private';

export interface UploadedFilePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface StoragePutInput {
  key: string;
  buffer: Buffer;
  contentType: string;
  visibility: AssetVisibility;
  baseUrl?: string;
}

export interface StoragePutResult {
  key: string;
  url: string;
  filename: string;
  size: number;
  mimeType: string;
  visibility: AssetVisibility;
  provider: string;
}

export interface StorageProvider {
  readonly name: string;
  put(input: StoragePutInput): Promise<StoragePutResult>;
  delete(key: string): Promise<void>;
  resolveLocalPath?(key: string): string | null;
}

export const ASSET_RULES: Record<
  AssetKind,
  {
    allowedMime: Record<string, string>;
    maxBytes: number;
    sizeError: string;
    typeError: string;
  }
> = {
  image: {
    allowedMime: {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'image/gif': '.gif',
    },
    maxBytes: 5 * 1024 * 1024,
    sizeError: 'Image exceeds the 5MB size limit',
    typeError: 'Unsupported image format. Allowed: JPG, PNG, WEBP, GIF',
  },
  audio: {
    allowedMime: {
      'audio/mpeg': '.mp3',
      'audio/mp3': '.mp3',
      'audio/wav': '.wav',
      'audio/ogg': '.ogg',
      'audio/mp4': '.m4a',
      'audio/x-m4a': '.m4a',
      'audio/webm': '.webm',
    },
    maxBytes: 50 * 1024 * 1024,
    sizeError: 'Audio file exceeds the 50MB size limit',
    typeError: 'Unsupported audio format. Allowed: MP3, WAV, OGG, M4A, WEBM',
  },
  voice_assessment: {
    allowedMime: {
      'audio/ogg': '.ogg',
      'audio/mpeg': '.mp3',
      'audio/mp4': '.m4a',
      'audio/webm': '.webm',
      'audio/wav': '.wav',
    },
    maxBytes: 25 * 1024 * 1024,
    sizeError: 'Voice attachment exceeds the 25MB size limit',
    typeError: 'Unsupported voice format. Allowed: OGG, MP3, M4A, WEBM, WAV',
  },
  video: {
    allowedMime: {
      'video/mp4': '.mp4',
      'video/webm': '.webm',
      'video/quicktime': '.mov',
      'video/x-matroska': '.mkv',
    },
    maxBytes: 500 * 1024 * 1024,
    sizeError: 'Video file exceeds the 500MB size limit',
    typeError: 'Unsupported video format. Allowed: MP4, WEBM, MOV, MKV',
  },
  pdf: {
    allowedMime: {
      'application/pdf': '.pdf',
      'application/epub+zip': '.epub',
    },
    maxBytes: 50 * 1024 * 1024,
    sizeError: 'Document exceeds the 50MB size limit',
    typeError: 'Unsupported document format. Allowed: PDF, EPUB',
  },
  attachment: {
    allowedMime: {
      'application/pdf': '.pdf',
      'application/zip': '.zip',
      'application/x-zip-compressed': '.zip',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
        '.docx',
      'text/plain': '.txt',
    },
    maxBytes: 25 * 1024 * 1024,
    sizeError: 'Attachment exceeds the 25MB size limit',
    typeError: 'Unsupported attachment format. Allowed: PDF, ZIP, DOCX, TXT',
  },
};
