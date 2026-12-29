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
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { DiscussionsService } from './discussions.service.js';
import { CreateDiscussionDto } from './dto/create-discussion.dto.js';
import { UpdateDiscussionDto } from './dto/update-discussion.dto.js';

@ApiTags('Free Discussions')
@Controller('discussions')
export class DiscussionsController {
  constructor(private readonly discussionsService: DiscussionsService) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List upcoming free discussion sessions (masks meetingUrl unless booked)',
  })
  @ApiQuery({ name: 'language', required: false, enum: ['english', 'german'] })
  @ApiQuery({
    name: 'level',
    required: false,
    enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  })
  findAllUpcoming(
    @Query('language') language?: string,
    @Query('level') level?: string,
    @CurrentUser() user?: JwtPayload,
  ) {
    return this.discussionsService.findAllUpcoming({ language, level }, user);
  }

  @Get('my-bookings')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List current user discussion bookings' })
  getMyBookings(@CurrentUser() user: JwtPayload) {
    return this.discussionsService.getMyBookings(user.sub);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get discussion session details & questions' })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user?: JwtPayload,
  ) {
    return this.discussionsService.findOne(id, user);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Schedule a new free discussion session (Verified Instructor)',
  })
  createSession(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateDiscussionDto,
  ) {
    return this.discussionsService.createSession(user, dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Update a discussion session (Owner Instructor or Admin)',
  })
  updateSession(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateDiscussionDto,
  ) {
    return this.discussionsService.updateSession(id, user, dto);
  }

  @Post(':id/book')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Reserve a seat in a discussion session (deducts 1 credit)',
  })
  bookSession(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.discussionsService.bookSession(id, user.sub);
  }

  @Delete(':id/book')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Cancel a booking before session start (refunds 1 credit)',
  })
  cancelBooking(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.discussionsService.cancelBooking(id, user.sub);
  }
}
