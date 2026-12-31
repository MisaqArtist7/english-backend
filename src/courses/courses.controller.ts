import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import {
  CoursesService,
  type UploadedCourseMediaFile,
} from './courses.service.js';
import { CreateCourseDto } from './dto/create-course.dto.js';
import { CreateLessonDto } from './dto/create-lesson.dto.js';
import { UpdateCourseDto } from './dto/update-course.dto.js';
import { UpdateLessonDto } from './dto/update-lesson.dto.js';

@ApiTags('Courses')
@Controller('courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @Get()
  @ApiOperation({ summary: 'List all published recorded courses' })
  @ApiQuery({ name: 'language', required: false, enum: ['english', 'german'] })
  @ApiQuery({
    name: 'level',
    required: false,
    enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  })
  findAllPublished(
    @Query('language') language?: string,
    @Query('level') level?: string,
  ) {
    return this.coursesService.findAllPublished({ language, level });
  }

  @Get('manage')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List courses (draft/published/archived) for Admin / Instructor',
  })
  @ApiQuery({ name: 'language', required: false, enum: ['english', 'german'] })
  @ApiQuery({
    name: 'level',
    required: false,
    enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['draft', 'published', 'archived'],
  })
  findAllForManagement(
    @CurrentUser() user: JwtPayload,
    @Query('language') language?: string,
    @Query('level') level?: string,
    @Query('status') status?: string,
  ) {
    return this.coursesService.findAllForManagement(user, {
      language,
      level,
      status,
    });
  }

  @Post('upload')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiQuery({
    name: 'type',
    required: true,
    enum: ['thumbnail', 'video', 'attachment'],
  })
  @ApiOperation({
    summary: 'Upload course thumbnail, lesson video, or attachment',
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 500 * 1024 * 1024 },
    }),
  )
  uploadMedia(
    @UploadedFile() file: UploadedCourseMediaFile | undefined,
    @Query('type') type: string,
    @Req() req: Request,
  ) {
    if (type !== 'thumbnail' && type !== 'video' && type !== 'attachment') {
      throw new BadRequestException(
        'type query param must be thumbnail, video, or attachment',
      );
    }
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    return this.coursesService.saveUploadedMedia(file, type, baseUrl);
  }

  @Get('my-enrollments')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List courses the current student is enrolled in' })
  getMyEnrolledCourses(@CurrentUser() user: JwtPayload) {
    return this.coursesService.getMyEnrolledCourses(user.sub);
  }

  @Get(':slug')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Get course details & syllabus (masks paid lesson video URLs unless enrolled)',
  })
  findBySlug(
    @Param('slug') slug: string,
    @CurrentUser() user?: JwtPayload,
  ) {
    return this.coursesService.findBySlug(slug, user);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new recorded course (Verified Instructor)' })
  createCourse(@CurrentUser() user: JwtPayload, @Body() dto: CreateCourseDto) {
    return this.coursesService.createCourse(user, dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a course (Owner Instructor or Admin)' })
  updateCourse(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateCourseDto,
  ) {
    return this.coursesService.updateCourse(id, user, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a course (Admin only)' })
  deleteCourse(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.coursesService.deleteCourse(id, user);
  }

  @Post(':id/lessons')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add a lesson to a course (Owner Instructor or Admin)' })
  addLesson(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateLessonDto,
  ) {
    return this.coursesService.addLesson(id, user, dto);
  }

  @Get('lessons/:lessonId/access')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Verify enrollment / preview permission and return authorized lesson media URLs',
  })
  getLessonMediaAccess(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @CurrentUser() user?: JwtPayload,
  ) {
    return this.coursesService.getLessonMediaAccess(lessonId, user);
  }

  @Patch('lessons/:lessonId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a lesson (Owner Instructor or Admin)' })
  updateLesson(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateLessonDto,
  ) {
    return this.coursesService.updateLesson(lessonId, user, dto);
  }

  @Delete('lessons/:lessonId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a lesson (Owner Instructor or Admin)' })
  deleteLesson(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.coursesService.deleteLesson(lessonId, user);
  }
}
