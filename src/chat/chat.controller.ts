import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { ChatService } from './chat.service.js';
import {
  CreateChatMessageDto,
  CreateChatRoomDto,
  UpdateChatRoomDto,
} from './dto/chat.dto.js';

@ApiTags('Group Chat (Language Practice Rooms)')
@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get('rooms')
  @ApiOperation({ summary: 'List active language practice chat rooms' })
  listRooms() {
    return this.chatService.listRooms();
  }

  @Post('rooms')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new chat room (Admin only)' })
  createRoom(@Body() dto: CreateChatRoomDto) {
    return this.chatService.createRoom(dto);
  }

  @Patch('rooms/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update room title or daily topic (Admin / Instructor)' })
  updateRoom(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateChatRoomDto,
  ) {
    return this.chatService.updateRoom(id, dto);
  }

  @Get('rooms/:slug/messages')
  @ApiOperation({ summary: 'Fetch messages for a chat room (supports afterId polling)' })
  @ApiQuery({ name: 'afterId', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  listMessages(
    @Param('slug') slug: string,
    @Query('afterId') afterId?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedAfterId =
      afterId && Number.isFinite(Number(afterId)) ? Number(afterId) : undefined;
    const parsedLimit =
      limit && Number.isFinite(Number(limit)) ? Number(limit) : 60;
    return this.chatService.listMessages(slug, parsedAfterId, parsedLimit);
  }

  @Post('rooms/:slug/messages')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Send a message to a chat room (Authenticated users)' })
  sendMessage(
    @Param('slug') slug: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateChatMessageDto,
  ) {
    return this.chatService.sendMessage(slug, user, dto);
  }

  @Delete('messages/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a chat message (Owner, Instructor, or Admin)' })
  deleteMessage(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.chatService.deleteMessage(id, user);
  }
}
