import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateSongDto } from './dto/create-song.dto.js';
import { UpdateSongDto } from './dto/update-song.dto.js';

export interface UploadedSongMediaFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const ALLOWED_AUDIO_MIME: Record<string, string> = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/ogg': '.ogg',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/aac': '.aac',
  'audio/webm': '.webm',
};

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

@Injectable()
export class SongsService {
  constructor(private readonly prisma: PrismaService) {}

  async saveUploadedMedia(
    file: UploadedSongMediaFile | undefined,
    kind: 'audio' | 'cover',
    baseUrl: string,
  ) {
    if (!file || !file.buffer?.length) {
      throw new BadRequestException('No file uploaded');
    }

    const isAudio = kind === 'audio';
    const allowedMap = isAudio ? ALLOWED_AUDIO_MIME : ALLOWED_IMAGE_MIME;
    const maxBytes = isAudio ? MAX_AUDIO_BYTES : MAX_IMAGE_BYTES;

    if (file.size > maxBytes) {
      throw new BadRequestException(
        isAudio
          ? 'Audio file exceeds the 50MB limit'
          : 'Cover image exceeds the 5MB limit',
      );
    }

    const mappedExt = allowedMap[file.mimetype.toLowerCase()];
    if (!mappedExt) {
      throw new BadRequestException(
        isAudio
          ? 'Unsupported audio format. Allowed: MP3, WAV, OGG, M4A, AAC, WEBM'
          : 'Unsupported image format. Allowed: JPG, PNG, WEBP, GIF',
      );
    }

    const originalExt = extname(file.originalname).toLowerCase();
    const safeExt =
      originalExt && Object.values(allowedMap).includes(originalExt)
        ? originalExt
        : mappedExt;

    const subFolder = isAudio ? 'audio' : 'covers';
    const dirPath = join(process.cwd(), 'uploads', 'songs', subFolder);
    await mkdir(dirPath, { recursive: true });

    const filename = `${Date.now()}-${randomUUID()}${safeExt}`;
    await writeFile(join(dirPath, filename), file.buffer);

    const normalizedBase = baseUrl.replace(/\/+$/, '');
    return {
      url: `${normalizedBase}/uploads/songs/${subFolder}/${filename}`,
      filename,
      size: file.size,
      mimeType: file.mimetype,
    };
  }

  async findAllPublished(filters: {
    language?: string;
    level?: string;
    genre?: string;
  }) {
    return this.prisma.orm.public.Song.where({
      status: 'published',
      ...(filters.language ? { language: filters.language.toLowerCase() } : {}),
      ...(filters.level ? { level: filters.level.toUpperCase() } : {}),
      ...(filters.genre ? { genre: filters.genre.toLowerCase() } : {}),
    })
      .orderBy((s) => s.createdAt.desc())
      .all();
  }

  async findAllForManagement(filters: {
    language?: string;
    level?: string;
    status?: string;
  }) {
    return this.prisma.orm.public.Song.where({
      ...(filters.language ? { language: filters.language.toLowerCase() } : {}),
      ...(filters.level ? { level: filters.level.toUpperCase() } : {}),
      ...(filters.status ? { status: filters.status.toLowerCase() } : {}),
    })
      .orderBy((s) => s.createdAt.desc())
      .all();
  }

  async findBySlug(slug: string) {
    const song = await this.prisma.orm.public.Song.where({
      slug,
      status: 'published',
    }).first();

    if (!song) {
      throw new NotFoundException('Song not found');
    }

    return song;
  }

  async create(dto: CreateSongDto) {
    const existing = await this.prisma.orm.public.Song.where({
      slug: dto.slug,
    }).first();
    if (existing) {
      throw new ConflictException('A song with this slug already exists');
    }

    return this.prisma.orm.public.Song.create({
      title: dto.title.trim(),
      slug: dto.slug,
      artist: dto.artist.trim(),
      description: dto.description?.trim() ?? null,
      lyrics: dto.lyrics,
      translationFa: dto.translationFa?.trim() ?? null,
      audioUrl: dto.audioUrl,
      coverImageUrl: dto.coverImageUrl ?? null,
      language: dto.language ?? 'english',
      level: dto.level ?? 'B1',
      genre: dto.genre ?? 'pop',
      durationMinutes: dto.durationMinutes ?? null,
      metaTitle: dto.metaTitle?.trim() ?? null,
      metaDescription: dto.metaDescription?.trim() ?? null,
      status: dto.status ?? 'draft',
    });
  }

  async update(id: number, dto: UpdateSongDto) {
    const song = await this.prisma.orm.public.Song.where({ id }).first();
    if (!song) {
      throw new NotFoundException('Song not found');
    }

    if (dto.slug && dto.slug !== song.slug) {
      const slugTaken = await this.prisma.orm.public.Song.where({
        slug: dto.slug,
      }).first();
      if (slugTaken) {
        throw new ConflictException('A song with this slug already exists');
      }
    }

    return this.prisma.orm.public.Song.where({ id }).updateFirst({
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
      ...(dto.artist !== undefined ? { artist: dto.artist.trim() } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description?.trim() ?? null }
        : {}),
      ...(dto.lyrics !== undefined ? { lyrics: dto.lyrics } : {}),
      ...(dto.translationFa !== undefined
        ? { translationFa: dto.translationFa?.trim() ?? null }
        : {}),
      ...(dto.audioUrl !== undefined ? { audioUrl: dto.audioUrl } : {}),
      ...(dto.coverImageUrl !== undefined
        ? { coverImageUrl: dto.coverImageUrl }
        : {}),
      ...(dto.language !== undefined ? { language: dto.language } : {}),
      ...(dto.level !== undefined ? { level: dto.level } : {}),
      ...(dto.genre !== undefined ? { genre: dto.genre } : {}),
      ...(dto.durationMinutes !== undefined
        ? { durationMinutes: dto.durationMinutes }
        : {}),
      ...(dto.metaTitle !== undefined
        ? { metaTitle: dto.metaTitle?.trim() ?? null }
        : {}),
      ...(dto.metaDescription !== undefined
        ? { metaDescription: dto.metaDescription?.trim() ?? null }
        : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
    });
  }

  async remove(id: number) {
    const song = await this.prisma.orm.public.Song.where({ id }).first();
    if (!song) {
      throw new NotFoundException('Song not found');
    }
    await this.prisma.orm.public.Song.where({ id }).deleteFirst();
    return { deleted: true, id };
  }
}
