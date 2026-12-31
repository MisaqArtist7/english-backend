import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { CreateLiveClassSessionDto } from './dto/create-live-class-session.dto.js';
import { RecordAttendanceDto } from './dto/record-attendance.dto.js';
import { SetAvailabilityDto } from './dto/set-availability.dto.js';
import { UpdateLiveClassSessionDto } from './dto/update-live-class-session.dto.js';
import { SchedulingService } from './scheduling.service.js';

@ApiTags('Scheduling & Class Sessions')
@Controller('scheduling')
export class SchedulingController {
  constructor(private readonly schedulingService: SchedulingService) {}

  @Get('my-calendar')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Get authenticated student upcoming sessions across live classes & discussions',
  })
  getMyCalendar(@CurrentUser() user: JwtPayload) {
    return this.schedulingService.getMyCalendar(user.sub);
  }

  @Get('live-classes/:liveClassId/sessions')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'List sessions of a live class (masks meetingUrl unless enrolled, owner, or admin)',
  })
  listSessions(
    @Param('liveClassId', ParseIntPipe) liveClassId: number,
    @CurrentUser() user?: JwtPayload,
  ) {
    return this.schedulingService.listSessionsForLiveClass(liveClassId, user);
  }

  @Post('live-classes/:liveClassId/sessions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Schedule a new session for a live class (Owner Instructor or Admin)',
  })
  createSession(
    @Param('liveClassId', ParseIntPipe) liveClassId: number,
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateLiveClassSessionDto,
  ) {
    return this.schedulingService.createSession(liveClassId, user, dto);
  }

  @Patch('sessions/:sessionId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Reschedule, cancel, or update a live class session',
  })
  updateSession(
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateLiveClassSessionDto,
  ) {
    return this.schedulingService.updateSession(sessionId, user, dto);
  }

  @Post('sessions/:sessionId/attendance')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Record student attendance for a session' })
  recordAttendance(
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @CurrentUser() user: JwtPayload,
    @Body() dto: RecordAttendanceDto,
  ) {
    return this.schedulingService.recordAttendance(sessionId, user, dto);
  }

  @Get('sessions/:sessionId/attendance')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get attendance roster for a session' })
  getSessionAttendance(
    @Param('sessionId', ParseIntPipe) sessionId: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.schedulingService.getSessionAttendance(sessionId, user);
  }

  @Get('instructors/:instructorId/availability')
  @ApiOperation({ summary: 'Get weekly availability slots of an instructor' })
  getInstructorAvailability(
    @Param('instructorId', ParseIntPipe) instructorId: number,
  ) {
    return this.schedulingService.getInstructorAvailability(instructorId);
  }

  @Put('availability')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Set weekly availability schedule (Verified Instructor)',
  })
  setAvailability(
    @CurrentUser() user: JwtPayload,
    @Body() dto: SetAvailabilityDto,
  ) {
    return this.schedulingService.setInstructorAvailability(user, dto);
  }
}
