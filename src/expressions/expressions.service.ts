import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateExpressionDto } from './dto/create-expression.dto.js';
import { UpdateExpressionDto } from './dto/update-expression.dto.js';

@Injectable()
export class ExpressionsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllPublished(filters: {
    type?: string;
    language?: string;
    level?: string;
    category?: string;
  }) {
    return this.prisma.orm.public.Expression.where({
      status: 'published',
      ...(filters.type ? { type: filters.type.toLowerCase() } : {}),
      ...(filters.language ? { language: filters.language.toLowerCase() } : {}),
      ...(filters.level ? { level: filters.level.toUpperCase() } : {}),
      ...(filters.category ? { category: filters.category.toLowerCase() } : {}),
    })
      .orderBy((e) => e.createdAt.desc())
      .all();
  }

  async findAllForManagement(filters: {
    type?: string;
    language?: string;
    level?: string;
    status?: string;
  }) {
    return this.prisma.orm.public.Expression.where({
      ...(filters.type ? { type: filters.type.toLowerCase() } : {}),
      ...(filters.language ? { language: filters.language.toLowerCase() } : {}),
      ...(filters.level ? { level: filters.level.toUpperCase() } : {}),
      ...(filters.status ? { status: filters.status.toLowerCase() } : {}),
    })
      .orderBy((e) => e.createdAt.desc())
      .all();
  }

  async create(dto: CreateExpressionDto) {
    return this.prisma.orm.public.Expression.create({
      type: dto.type,
      phrase: dto.phrase.trim(),
      meaningFa: dto.meaningFa.trim(),
      literalMeaningFa: dto.literalMeaningFa?.trim() ?? null,
      exampleSentence: dto.exampleSentence.trim(),
      exampleMeaningFa: dto.exampleMeaningFa?.trim() ?? null,
      language: dto.language ?? 'english',
      level: dto.level ?? 'B1',
      category: dto.category ?? 'daily',
      status: dto.status ?? 'published',
    });
  }

  async update(id: number, dto: UpdateExpressionDto) {
    const existing = await this.prisma.orm.public.Expression.where({
      id,
    }).first();
    if (!existing) {
      throw new NotFoundException('Expression not found');
    }

    return this.prisma.orm.public.Expression.where({ id }).updateFirst({
      ...(dto.type !== undefined ? { type: dto.type } : {}),
      ...(dto.phrase !== undefined ? { phrase: dto.phrase.trim() } : {}),
      ...(dto.meaningFa !== undefined
        ? { meaningFa: dto.meaningFa.trim() }
        : {}),
      ...(dto.literalMeaningFa !== undefined
        ? { literalMeaningFa: dto.literalMeaningFa?.trim() ?? null }
        : {}),
      ...(dto.exampleSentence !== undefined
        ? { exampleSentence: dto.exampleSentence.trim() }
        : {}),
      ...(dto.exampleMeaningFa !== undefined
        ? { exampleMeaningFa: dto.exampleMeaningFa?.trim() ?? null }
        : {}),
      ...(dto.language !== undefined ? { language: dto.language } : {}),
      ...(dto.level !== undefined ? { level: dto.level } : {}),
      ...(dto.category !== undefined ? { category: dto.category } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
    });
  }

  async remove(id: number) {
    const existing = await this.prisma.orm.public.Expression.where({
      id,
    }).first();
    if (!existing) {
      throw new NotFoundException('Expression not found');
    }
    await this.prisma.orm.public.Expression.where({ id }).deleteFirst();
    return { deleted: true, id };
  }
}
