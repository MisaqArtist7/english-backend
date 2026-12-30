import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateChatMessageDto,
  CreateChatRoomDto,
  UpdateChatRoomDto,
} from './dto/chat.dto.js';

const DEFAULT_ROOMS = [
  {
    title: 'انگلیسی مبتدی (A1–A2)',
    slug: 'english-beginner',
    description: 'فضای صمیمی برای شروع مکالمه انگلیسی بدون استرس اشتباه کردن.',
    dailyTopic: 'Introduce yourself in 2 simple sentences and tell us your favorite hobby!',
    language: 'english',
    level: 'A2',
  },
  {
    title: 'انگلیسی متوسط و پیشرفته (B1–C1)',
    slug: 'english-intermediate',
    description: 'بحث روزمره، اصطلاحات طبیعی و تقویت روانی مکالمه به انگلیسی.',
    dailyTopic: 'What is one skill you would love to master this year and why?',
    language: 'english',
    level: 'B1',
  },
  {
    title: 'کلاب آیلتس و مهاجرت',
    slug: 'ielts-lounge',
    description: 'تمرین سوالات پارت ۱ تا ۳ اسپیکینگ و تبادل تجربه آزمون آیلتس.',
    dailyTopic: 'Do you think working remotely makes people more productive?',
    language: 'english',
    level: 'B2',
  },
  {
    title: 'تمرین آلمانی (Deutsch Club)',
    slug: 'german-practice',
    description: 'گپ‌وگفت روزمره به زبان آلمانی برای سطوح A1 تا B2.',
    dailyTopic: 'Hallo! Was machst du heute und wie lernst du Deutsch?',
    language: 'german',
    level: 'A2',
  },
];

@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureDefaultRooms() {
    const existing = await this.prisma.orm.public.ChatRoom.where({
      isActive: true,
    }).first();
    if (existing) return;

    for (const room of DEFAULT_ROOMS) {
      const taken = await this.prisma.orm.public.ChatRoom.where({
        slug: room.slug,
      }).first();
      if (!taken) {
        await this.prisma.orm.public.ChatRoom.create({
          ...room,
          isActive: true,
        });
      }
    }
  }

  async listRooms() {
    await this.ensureDefaultRooms();
    return this.prisma.orm.public.ChatRoom.where({ isActive: true })
      .orderBy((r) => r.id.asc())
      .all();
  }

  async createRoom(dto: CreateChatRoomDto) {
    const existing = await this.prisma.orm.public.ChatRoom.where({
      slug: dto.slug,
    }).first();
    if (existing) {
      throw new ConflictException('A chat room with this slug already exists');
    }

    return this.prisma.orm.public.ChatRoom.create({
      title: dto.title.trim(),
      slug: dto.slug,
      description: dto.description?.trim() ?? null,
      dailyTopic: dto.dailyTopic?.trim() ?? null,
      language: dto.language ?? 'english',
      level: dto.level ?? 'B1',
      isActive: true,
    });
  }

  async updateRoom(id: number, dto: UpdateChatRoomDto) {
    const existing = await this.prisma.orm.public.ChatRoom.where({ id }).first();
    if (!existing) {
      throw new NotFoundException('Chat room not found');
    }

    return this.prisma.orm.public.ChatRoom.where({ id }).update({
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description?.trim() ?? null }
        : {}),
      ...(dto.dailyTopic !== undefined
        ? { dailyTopic: dto.dailyTopic?.trim() ?? null }
        : {}),
    });
  }

  async listMessages(slug: string, afterId?: number, limit = 60) {
    const room = await this.prisma.orm.public.ChatRoom.where({
      slug,
      isActive: true,
    }).first();

    if (!room) {
      throw new NotFoundException('Chat room not found');
    }

    const safeLimit = Math.max(1, Math.min(100, limit));

    const messages = await this.prisma.orm.public.ChatMessage.where({
      roomId: room.id,
    })
      .include('user', (u) =>
        u
          .select('id', 'fullName', 'avatarUrl')
          .include('userRoles', (ur) => ur.include('role')),
      )
      .include('replyTo', (r) =>
        r
          .select('id', 'body')
          .include('user', (u) => u.select('id', 'fullName')),
      )
      .orderBy((m) => m.id.desc())
      .all();

    const filtered =
      afterId !== undefined
        ? messages.filter((m) => m.id > afterId).reverse().slice(0, safeLimit)
        : messages.slice(0, safeLimit).reverse();

    return filtered.map((msg) => ({
      id: msg.id,
      roomId: msg.roomId,
      body: msg.body,
      createdAt: msg.createdAt,
      user: {
        id: msg.user?.id ?? msg.userId,
        fullName: msg.user?.fullName ?? 'کاربر',
        avatarUrl: msg.user?.avatarUrl ?? null,
        roles:
          msg.user?.userRoles
            ?.map((ur) => ur.role?.name)
            .filter((name): name is string => Boolean(name)) ?? [],
      },
      replyTo: msg.replyTo
        ? {
            id: msg.replyTo.id,
            body: msg.replyTo.body,
            userFullName: msg.replyTo.user?.fullName ?? 'کاربر',
          }
        : null,
    }));
  }

  async sendMessage(
    slug: string,
    user: JwtPayload,
    dto: CreateChatMessageDto,
  ) {
    const room = await this.prisma.orm.public.ChatRoom.where({
      slug,
      isActive: true,
    }).first();

    if (!room) {
      throw new NotFoundException('Chat room not found');
    }

    let validReplyId: number | null = null;
    if (dto.replyToId) {
      const target = await this.prisma.orm.public.ChatMessage.where({
        id: dto.replyToId,
        roomId: room.id,
      }).first();
      if (target) validReplyId = target.id;
    }

    const created = await this.prisma.orm.public.ChatMessage.create({
      roomId: room.id,
      userId: user.sub,
      replyToId: validReplyId,
      body: dto.body.trim(),
    });

    const full = await this.prisma.orm.public.ChatMessage.where({
      id: created.id,
    })
      .include('user', (u) =>
        u
          .select('id', 'fullName', 'avatarUrl')
          .include('userRoles', (ur) => ur.include('role')),
      )
      .include('replyTo', (r) =>
        r
          .select('id', 'body')
          .include('user', (u) => u.select('id', 'fullName')),
      )
      .first();

    return {
      id: created.id,
      roomId: created.roomId,
      body: created.body,
      createdAt: created.createdAt,
      user: {
        id: full?.user?.id ?? user.sub,
        fullName: full?.user?.fullName ?? 'کاربر',
        avatarUrl: full?.user?.avatarUrl ?? null,
        roles:
          full?.user?.userRoles
            ?.map((ur) => ur.role?.name)
            .filter((name): name is string => Boolean(name)) ?? user.roles,
      },
      replyTo: full?.replyTo
        ? {
            id: full.replyTo.id,
            body: full.replyTo.body,
            userFullName: full.replyTo.user?.fullName ?? 'کاربر',
          }
        : null,
    };
  }

  async deleteMessage(messageId: number, user: JwtPayload) {
    const msg = await this.prisma.orm.public.ChatMessage.where({
      id: messageId,
    }).first();
    if (!msg) {
      throw new NotFoundException('Message not found');
    }

    const isPrivileged =
      user.roles.includes('admin') || user.roles.includes('instructor');
    if (msg.userId !== user.sub && !isPrivileged) {
      throw new ForbiddenException('You can only delete your own messages');
    }

    await this.prisma.orm.public.ChatMessage.where({ id: messageId }).delete();
    return { deleted: true, id: messageId };
  }
}
