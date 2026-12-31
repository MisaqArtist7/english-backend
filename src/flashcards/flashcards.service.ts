import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateFlashcardDto } from './dto/create-flashcard.dto.js';
import { UpdateFlashcardDto } from './dto/update-flashcard.dto.js';

@Injectable()
export class FlashcardsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllPublished(filters: {
    language?: string;
    level?: string;
    category?: string;
  }) {
    return this.prisma.orm.public.Flashcard.where({
      status: 'published',
      ...(filters.language ? { language: filters.language.toLowerCase() } : {}),
      ...(filters.level ? { level: filters.level.toUpperCase() } : {}),
      ...(filters.category ? { category: filters.category.toLowerCase() } : {}),
    })
      .orderBy((f) => f.createdAt.desc())
      .all();
  }

  async findAllForManagement(filters: {
    language?: string;
    level?: string;
    status?: string;
  }) {
    return this.prisma.orm.public.Flashcard.where({
      ...(filters.language ? { language: filters.language.toLowerCase() } : {}),
      ...(filters.level ? { level: filters.level.toUpperCase() } : {}),
      ...(filters.status ? { status: filters.status.toLowerCase() } : {}),
    })
      .orderBy((f) => f.createdAt.desc())
      .all();
  }

  async create(dto: CreateFlashcardDto) {
    const cleanExamples = dto.examples.map((ex) => ({
      sentence: ex.sentence.trim(),
      translationFa: ex.translationFa.trim(),
    }));

    return this.prisma.orm.public.Flashcard.create({
      word: dto.word.trim(),
      phonetic: dto.phonetic?.trim() ?? null,
      partOfSpeech: dto.partOfSpeech ?? null,
      meaningFa: dto.meaningFa.trim(),
      examples: cleanExamples,
      language: dto.language ?? 'english',
      level: dto.level ?? 'B1',
      category: dto.category ?? 'daily',
      status: dto.status ?? 'published',
    });
  }

  async update(id: number, dto: UpdateFlashcardDto) {
    const existing = await this.prisma.orm.public.Flashcard.where({
      id,
    }).first();
    if (!existing) {
      throw new NotFoundException('Flashcard not found');
    }

    const cleanExamples = dto.examples
      ? dto.examples.map((ex) => ({
          sentence: ex.sentence.trim(),
          translationFa: ex.translationFa.trim(),
        }))
      : undefined;

    return this.prisma.orm.public.Flashcard.where({ id }).updateFirst({
      ...(dto.word !== undefined ? { word: dto.word.trim() } : {}),
      ...(dto.phonetic !== undefined
        ? { phonetic: dto.phonetic?.trim() ?? null }
        : {}),
      ...(dto.partOfSpeech !== undefined
        ? { partOfSpeech: dto.partOfSpeech }
        : {}),
      ...(dto.meaningFa !== undefined
        ? { meaningFa: dto.meaningFa.trim() }
        : {}),
      ...(cleanExamples !== undefined ? { examples: cleanExamples } : {}),
      ...(dto.language !== undefined ? { language: dto.language } : {}),
      ...(dto.level !== undefined ? { level: dto.level } : {}),
      ...(dto.category !== undefined ? { category: dto.category } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
    });
  }

  async remove(id: number) {
    const existing = await this.prisma.orm.public.Flashcard.where({
      id,
    }).first();
    if (!existing) {
      throw new NotFoundException('Flashcard not found');
    }
    await this.prisma.orm.public.Flashcard.where({ id }).deleteFirst();
    return { deleted: true, id };
  }
}
