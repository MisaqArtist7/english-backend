import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePodcastDto } from './dto/create-podcast.dto';
import { UpdatePodcastDto } from './dto/update-podcast.dto';

@Injectable()
export class PodcastsService {
  constructor(private readonly prisma: PrismaService) {}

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

    return this.prisma.orm.public.Podcast.where({ id }).update({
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

    await this.prisma.orm.public.Podcast.where({ id }).delete();
    return { deleted: true, id };
  }
}
