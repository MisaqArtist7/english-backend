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
import { CreatePodcastDto } from './dto/create-podcast.dto.js';
import { UpdatePodcastDto } from './dto/update-podcast.dto.js';

export interface UploadedMediaFile {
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
export class PodcastsService {
  constructor(private readonly prisma: PrismaService) {}

  async saveUploadedMedia(
    file: UploadedMediaFile | undefined,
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
    const dirPath = join(process.cwd(), 'uploads', 'podcasts', subFolder);
    await mkdir(dirPath, { recursive: true });

    const filename = `${Date.now()}-${randomUUID()}${safeExt}`;
    await writeFile(join(dirPath, filename), file.buffer);

    const normalizedBase = baseUrl.replace(/\/+$/, '');
    return {
      url: `${normalizedBase}/uploads/podcasts/${subFolder}/${filename}`,
      filename,
      size: file.size,
      mimeType: file.mimetype,
    };
  }

  async findAllPublished(filters: { language?: string; level?: string }) {
    return this.prisma.orm.public.Podcast.where({
      status: 'published',
      ...(filters.language ? { language: filters.language.toLowerCase() } : {}),
      ...(filters.level ? { level: filters.level.toUpperCase() } : {}),
    })
      .orderBy((p) => p.createdAt.desc())
      .all();
  }

  async findAllForManagement(filters: {
    language?: string;
    level?: string;
    status?: string;
  }) {
    return this.prisma.orm.public.Podcast.where({
      ...(filters.language ? { language: filters.language.toLowerCase() } : {}),
      ...(filters.level ? { level: filters.level.toUpperCase() } : {}),
      ...(filters.status ? { status: filters.status.toLowerCase() } : {}),
    })
      .orderBy((p) => p.createdAt.desc())
      .all();
  }

  async findBySlug(slug: string) {
    const podcast = await this.prisma.orm.public.Podcast.where({
      slug,
      status: 'published',
    }).first();

    if (!podcast) {
      throw new NotFoundException('Podcast not found');
    }

    return podcast;
  }

  async create(dto: CreatePodcastDto) {
    const existing = await this.prisma.orm.public.Podcast.where({
      slug: dto.slug,
    }).first();
    if (existing) {
      throw new ConflictException('A podcast with this slug already exists');
    }

    return this.prisma.orm.public.Podcast.create({
      title: dto.title.trim(),
      slug: dto.slug,
      description: dto.description?.trim() ?? null,
      transcription: dto.transcription,
      audioUrl: dto.audioUrl,
      coverImageUrl: dto.coverImageUrl ?? null,
      episodeNumber: dto.episodeNumber ?? null,
      language: dto.language,
      level: dto.level,
      durationMinutes: dto.durationMinutes ?? null,
      metaTitle: dto.metaTitle?.trim() ?? null,
      metaDescription: dto.metaDescription?.trim() ?? null,
      status: dto.status ?? 'draft',
    });
  }

  async update(id: number, dto: UpdatePodcastDto) {
    const podcast = await this.prisma.orm.public.Podcast.where({ id }).first();
    if (!podcast) {
      throw new NotFoundException('Podcast not found');
    }

    if (dto.slug && dto.slug !== podcast.slug) {
      const slugTaken = await this.prisma.orm.public.Podcast.where({
        slug: dto.slug,
      }).first();
      if (slugTaken) {
        throw new ConflictException('A podcast with this slug already exists');
      }
    }

    return this.prisma.orm.public.Podcast.where({ id }).updateFirst({
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description?.trim() ?? null }
        : {}),
      ...(dto.transcription !== undefined
        ? { transcription: dto.transcription }
        : {}),
      ...(dto.audioUrl !== undefined ? { audioUrl: dto.audioUrl } : {}),
      ...(dto.coverImageUrl !== undefined
        ? { coverImageUrl: dto.coverImageUrl }
        : {}),
      ...(dto.episodeNumber !== undefined
        ? { episodeNumber: dto.episodeNumber }
        : {}),
      ...(dto.language !== undefined ? { language: dto.language } : {}),
      ...(dto.level !== undefined ? { level: dto.level } : {}),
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
    const podcast = await this.prisma.orm.public.Podcast.where({ id }).first();
    if (!podcast) {
      throw new NotFoundException('Podcast not found');
    }

    await this.prisma.orm.public.Podcast.where({ id }).deleteFirst();
    return { deleted: true, id };
  }
}
