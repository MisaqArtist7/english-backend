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
import { CreateBookDto } from './dto/create-book.dto.js';
import { UpdateBookDto } from './dto/update-book.dto.js';

export interface UploadedBookMediaFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const ALLOWED_COVER_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const ALLOWED_BOOK_FILE_MIME: Record<string, string> = {
  'application/pdf': '.pdf',
  'application/epub+zip': '.epub',
  'application/zip': '.zip',
  'application/x-zip-compressed': '.zip',
};

const ALLOWED_AUDIO_MIME: Record<string, string> = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/wav': '.wav',
  'audio/ogg': '.ogg',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
};

const MAX_COVER_BYTES = 5 * 1024 * 1024;
const MAX_BOOK_BYTES = 50 * 1024 * 1024;

@Injectable()
export class BooksService {
  constructor(private readonly prisma: PrismaService) {}

  async saveUploadedMedia(
    file: UploadedBookMediaFile | undefined,
    kind: 'cover' | 'file' | 'audio',
    baseUrl: string,
  ) {
    if (!file || !file.buffer?.length) {
      throw new BadRequestException('No file uploaded');
    }

    const config =
      kind === 'cover'
        ? {
            allowed: ALLOWED_COVER_MIME,
            maxBytes: MAX_COVER_BYTES,
            folder: 'covers',
            sizeMsg: 'Cover image exceeds 5MB limit',
            typeMsg: 'Unsupported cover format. Allowed: JPG, PNG, WEBP, GIF',
          }
        : kind === 'file'
          ? {
              allowed: ALLOWED_BOOK_FILE_MIME,
              maxBytes: MAX_BOOK_BYTES,
              folder: 'files',
              sizeMsg: 'Book file exceeds 50MB limit',
              typeMsg: 'Unsupported book format. Allowed: PDF, EPUB, ZIP',
            }
          : {
              allowed: ALLOWED_AUDIO_MIME,
              maxBytes: MAX_BOOK_BYTES,
              folder: 'audio',
              sizeMsg: 'Audio file exceeds 50MB limit',
              typeMsg: 'Unsupported audio format. Allowed: MP3, WAV, OGG, M4A',
            };

    if (file.size > config.maxBytes) {
      throw new BadRequestException(config.sizeMsg);
    }

    const mappedExt = config.allowed[file.mimetype.toLowerCase()];
    if (!mappedExt) {
      throw new BadRequestException(config.typeMsg);
    }

    const originalExt = extname(file.originalname).toLowerCase();
    const safeExt =
      originalExt && Object.values(config.allowed).includes(originalExt)
        ? originalExt
        : mappedExt;

    const dirPath = join(process.cwd(), 'uploads', 'books', config.folder);
    await mkdir(dirPath, { recursive: true });

    const filename = `${Date.now()}-${randomUUID()}${safeExt}`;
    await writeFile(join(dirPath, filename), file.buffer);

    const normalizedBase = baseUrl.replace(/\/+$/, '');
    return {
      url: `${normalizedBase}/uploads/books/${config.folder}/${filename}`,
      filename,
      size: file.size,
      mimeType: file.mimetype,
    };
  }

  async findAllPublished(filters: {
    language?: string;
    level?: string;
    category?: string;
  }) {
    return this.prisma.orm.public.Book.where({
      status: 'published',
      ...(filters.language ? { language: filters.language.toLowerCase() } : {}),
      ...(filters.level ? { level: filters.level.toUpperCase() } : {}),
      ...(filters.category ? { category: filters.category.toLowerCase() } : {}),
    })
      .orderBy((b) => b.createdAt.desc())
      .all();
  }

  async findAllForManagement(filters: {
    language?: string;
    level?: string;
    status?: string;
  }) {
    return this.prisma.orm.public.Book.where({
      ...(filters.language ? { language: filters.language.toLowerCase() } : {}),
      ...(filters.level ? { level: filters.level.toUpperCase() } : {}),
      ...(filters.status ? { status: filters.status.toLowerCase() } : {}),
    })
      .orderBy((b) => b.createdAt.desc())
      .all();
  }

  async findBySlug(slug: string) {
    const book = await this.prisma.orm.public.Book.where({
      slug,
      status: 'published',
    }).first();

    if (!book) {
      throw new NotFoundException('Book not found');
    }

    return book;
  }

  async incrementDownload(id: number) {
    const book = await this.prisma.orm.public.Book.where({ id }).first();
    if (!book) {
      throw new NotFoundException('Book not found');
    }

    const updated = await this.prisma.orm.public.Book.where({ id }).updateFirst({
      downloadsCount: book.downloadsCount + 1,
    });

    return {
      id: book.id,
      downloadsCount: updated?.downloadsCount ?? book.downloadsCount + 1,
      fileUrl: book.fileUrl,
    };
  }

  async create(dto: CreateBookDto) {
    const existing = await this.prisma.orm.public.Book.where({
      slug: dto.slug,
    }).first();
    if (existing) {
      throw new ConflictException('A book with this slug already exists');
    }

    return this.prisma.orm.public.Book.create({
      title: dto.title.trim(),
      slug: dto.slug,
      author: dto.author?.trim() ?? null,
      description: dto.description?.trim() ?? null,
      coverImageUrl: dto.coverImageUrl ?? null,
      fileUrl: dto.fileUrl,
      audioUrl: dto.audioUrl ?? null,
      language: dto.language,
      level: dto.level,
      category: dto.category ?? 'story',
      pagesCount: dto.pagesCount ?? null,
      metaTitle: dto.metaTitle?.trim() ?? null,
      metaDescription: dto.metaDescription?.trim() ?? null,
      status: dto.status ?? 'draft',
    });
  }

  async update(id: number, dto: UpdateBookDto) {
    const book = await this.prisma.orm.public.Book.where({ id }).first();
    if (!book) {
      throw new NotFoundException('Book not found');
    }

    if (dto.slug && dto.slug !== book.slug) {
      const slugTaken = await this.prisma.orm.public.Book.where({
        slug: dto.slug,
      }).first();
      if (slugTaken) {
        throw new ConflictException('A book with this slug already exists');
      }
    }

    return this.prisma.orm.public.Book.where({ id }).updateFirst({
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
      ...(dto.author !== undefined ? { author: dto.author?.trim() ?? null } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description?.trim() ?? null }
        : {}),
      ...(dto.coverImageUrl !== undefined
        ? { coverImageUrl: dto.coverImageUrl }
        : {}),
      ...(dto.fileUrl !== undefined ? { fileUrl: dto.fileUrl } : {}),
      ...(dto.audioUrl !== undefined ? { audioUrl: dto.audioUrl } : {}),
      ...(dto.language !== undefined ? { language: dto.language } : {}),
      ...(dto.level !== undefined ? { level: dto.level } : {}),
      ...(dto.category !== undefined ? { category: dto.category } : {}),
      ...(dto.pagesCount !== undefined ? { pagesCount: dto.pagesCount } : {}),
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
    const book = await this.prisma.orm.public.Book.where({ id }).first();
    if (!book) {
      throw new NotFoundException('Book not found');
    }
    await this.prisma.orm.public.Book.where({ id }).deleteFirst();
    return { deleted: true, id };
  }
}
