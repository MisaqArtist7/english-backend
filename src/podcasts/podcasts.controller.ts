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
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { CreatePodcastDto } from './dto/create-podcast.dto.js';
import { UpdatePodcastDto } from './dto/update-podcast.dto.js';
import {
  PodcastsService,
  type UploadedMediaFile,
} from './podcasts.service.js';

@ApiTags('Podcasts')
@Controller('podcasts')
export class PodcastsController {
  constructor(private readonly podcastsService: PodcastsService) {}

  @Get()
  @ApiOperation({ summary: 'List published SEO podcasts' })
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
    return this.podcastsService.findAllPublished({ language, level });
  }

  @Get('manage')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List all podcasts (draft & published) for Admin / Instructor',
  })
  @ApiQuery({ name: 'language', required: false, enum: ['english', 'german'] })
  @ApiQuery({
    name: 'level',
    required: false,
    enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'published'] })
  findAllForManagement(
    @Query('language') language?: string,
    @Query('level') level?: string,
    @Query('status') status?: string,
  ) {
    return this.podcastsService.findAllForManagement({
      language,
      level,
      status,
    });
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Get published podcast with full transcription by slug' })
  findBySlug(@Param('slug') slug: string) {
    return this.podcastsService.findBySlug(slug);
  }

  @Post('upload')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiQuery({ name: 'type', required: true, enum: ['audio', 'cover'] })
  @ApiOperation({
    summary: 'Upload podcast audio or cover image (Admin / Instructor)',
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 50 * 1024 * 1024 },
    }),
  )
  uploadMedia(
    @UploadedFile() file: UploadedMediaFile | undefined,
    @Query('type') type: string,
    @Req() req: Request,
  ) {
    if (type !== 'audio' && type !== 'cover') {
      throw new BadRequestException('type query param must be audio or cover');
    }
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    return this.podcastsService.saveUploadedMedia(file, type, baseUrl);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a podcast episode (Admin / Instructor)' })
  create(@Body() dto: CreatePodcastDto) {
    return this.podcastsService.create(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a podcast episode (Admin / Instructor)' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePodcastDto,
  ) {
    return this.podcastsService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a podcast episode (Admin only)' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.podcastsService.remove(id);
  }
}
