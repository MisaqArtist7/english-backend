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
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { ApplyInstructorDto } from './dto/apply-instructor.dto.js';
import { UpdateInstructorProfileDto } from './dto/update-instructor-profile.dto.js';
import { VerifyInstructorDto } from './dto/verify-instructor.dto.js';
import { InstructorsService } from './instructors.service.js';

@ApiTags('Instructors')
@Controller('instructors')
export class InstructorsController {
  constructor(private readonly instructorsService: InstructorsService) {}

  @Get()
  @ApiOperation({ summary: 'List all verified instructors (public)' })
  @ApiQuery({
    name: 'language',
    required: false,
    enum: ['english', 'german'],
    description: 'Optional language filter',
  })
  findAllVerified(@Query('language') language?: string) {
    return this.instructorsService.findAllVerified(language);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user instructor profile' })
  getMyProfile(@CurrentUser() user: JwtPayload) {
    return this.instructorsService.getMyProfile(user.sub);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update authenticated user instructor profile' })
  updateMyProfile(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateInstructorProfileDto,
  ) {
    return this.instructorsService.updateMyProfile(user.sub, dto);
  }

  @Post('apply')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Apply to become an instructor' })
  apply(@CurrentUser() user: JwtPayload, @Body() dto: ApplyInstructorDto) {
    return this.instructorsService.apply(user.sub, dto);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Get a verified instructor public profile by slug' })
  findBySlug(@Param('slug') slug: string) {
    return this.instructorsService.findBySlug(slug);
  }

  @Patch(':id/verify')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Approve or revoke instructor verification (Admin only)',
  })
  setVerification(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VerifyInstructorDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.instructorsService.setVerification(id, dto, admin.sub);
  }
}
