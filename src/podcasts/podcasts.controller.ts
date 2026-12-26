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
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreatePodcastDto } from './dto/create-podcast.dto';
import { UpdatePodcastDto } from './dto/update-podcast.dto';
import { PodcastsService } from './podcasts.service';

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
