import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCommentDto } from './dto/create-comment.dto.js';

@Injectable()
export class CommentsService {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureTargetExists(type: string, id: number): Promise<void> {
    if (type === 'course') {
      const course = await this.prisma.orm.public.Course.where({ id }).first();
      if (!course) {
        throw new NotFoundException('Course not found');
      }
      return;
    }

    const podcast = await this.prisma.orm.public.Podcast.where({ id }).first();
    if (!podcast) {
      throw new NotFoundException('Podcast not found');
    }
  }

  async findApproved(commentableType: string, commentableId: number) {
    if (commentableType !== 'course' && commentableType !== 'podcast') {
      throw new BadRequestException('commentableType must be "course" or "podcast"');
    }

    const rows = await this.prisma.orm.public.Comment.where({
      commentableType,
      commentableId,
      isApproved: true,
    })
      .include('user', (u) => u.select('id', 'fullName', 'avatarUrl'))
      .orderBy((c) => c.createdAt.asc())
      .all();

    // Assemble nested tree from flat approved list
    type CommentNode = (typeof rows)[number] & { replies: CommentNode[] };
    const map = new Map<number, CommentNode>();
    const roots: CommentNode[] = [];

    for (const row of rows) {
      map.set(row.id, { ...row, replies: [] });
    }

    for (const node of map.values()) {
      if (node.parentId && map.has(node.parentId)) {
        map.get(node.parentId)!.replies.push(node);
      } else if (!node.parentId) {
        roots.push(node);
      }
    }

    return roots;
  }

  async create(userId: number, dto: CreateCommentDto) {
    await this.ensureTargetExists(dto.commentableType, dto.commentableId);

    if (dto.parentId) {
      const parent = await this.prisma.orm.public.Comment.where({
        id: dto.parentId,
      }).first();

      if (
        !parent ||
        parent.commentableType !== dto.commentableType ||
        parent.commentableId !== dto.commentableId
      ) {
        throw new BadRequestException('Invalid parent comment for this resource');
      }
    }

    return this.prisma.orm.public.Comment.create({
      userId,
      parentId: dto.parentId ?? null,
      commentableType: dto.commentableType,
      commentableId: dto.commentableId,
      body: dto.body.trim(),
      isApproved: false,
    });
  }

  async listPending() {
    return this.prisma.orm.public.Comment.where({ isApproved: false })
      .include('user', (u) => u.select('id', 'fullName', 'phone'))
      .orderBy((c) => c.createdAt.asc())
      .all();
  }

  async approve(id: number) {
    const comment = await this.prisma.orm.public.Comment.where({ id }).first();
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    return this.prisma.orm.public.Comment.where({ id }).updateFirst({
      isApproved: true,
    });
  }

  async remove(id: number) {
    const comment = await this.prisma.orm.public.Comment.where({ id }).first();
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    await this.prisma.orm.public.Comment.where({ id }).deleteFirst();
    return { deleted: true, id };
  }
}
