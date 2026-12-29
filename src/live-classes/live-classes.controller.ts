import {
  Body,
  Controller,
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
import { CreateLiveClassDto } from './dto/create-live-class.dto.js';
import { UpdateLiveClassDto } from './dto/update-live-class.dto.js';
import { LiveClassesService } from './live-classes.service.js';

@ApiTags('Live Classes')
@Controller('live-classes')
export class LiveClassesController {
  constructor(private readonly liveClassesService: LiveClassesService) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List available live online classes' })
  @ApiQuery({ name: 'language', required: false, enum: ['english', 'german'] })
  @ApiQuery({
    name: 'level',
    required: false,
    enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  })
  @ApiQuery({ name: 'classType', required: false, enum: ['group', 'private'] })
  findAll(
    @Query('language') language?: string,
    @Query('level') level?: string,
    @Query('classType') classType?: string,
    @CurrentUser() user?: JwtPayload,
  ) {
    return this.liveClassesService.findAll(
      { language, level, classType },
      user,
    );
  }

  @Get('my-enrollments')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List live classes the student is enrolled in' })
  getMyEnrollments(@CurrentUser() user: JwtPayload) {
    return this.liveClassesService.getMyEnrollments(user.sub);
  }

  @Get(':slug')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get live class details by slug' })
  findBySlug(@Param('slug') slug: string, @CurrentUser() user?: JwtPayload) {
    return this.liveClassesService.findBySlug(slug, user);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a live class (Verified Instructor)' })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateLiveClassDto) {
    return this.liveClassesService.create(user, dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('instructor', 'admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a live class (Owner Instructor or Admin)' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateLiveClassDto,
  ) {
    return this.liveClassesService.update(id, user, dto);
  }
}
