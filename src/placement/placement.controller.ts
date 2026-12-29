import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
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
import { CreatePlacementQuestionDto } from './dto/create-placement-question.dto.js';
import { CreatePlacementTestDto } from './dto/create-placement-test.dto.js';
import { SubmitPlacementAttemptDto } from './dto/submit-placement-attempt.dto.js';
import { PlacementService } from './placement.service.js';

@ApiTags('Placement Tests')
@Controller('placement-tests')
export class PlacementController {
  constructor(private readonly placementService: PlacementService) {}

  @Get()
  @ApiOperation({ summary: 'List active placement tests (public)' })
  @ApiQuery({ name: 'language', required: false, enum: ['english', 'german'] })
  findAllActive(@Query('language') language?: string) {
    return this.placementService.findAllActive(language);
  }

  @Get('my-attempts')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List current user placement test attempts' })
  getMyAttempts(@CurrentUser() user: JwtPayload) {
    return this.placementService.getMyAttempts(user.sub);
  }

  @Get(':slug')
  @ApiOperation({
    summary: 'Get placement test questions by slug (hides correct answers)',
  })
  findBySlug(@Param('slug') slug: string) {
    return this.placementService.findBySlug(slug);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a placement test (Admin / Instructor)' })
  createTest(@Body() dto: CreatePlacementTestDto) {
    return this.placementService.createTest(dto);
  }

  @Post(':id/questions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add a question to a placement test (Admin / Instructor)' })
  addQuestion(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreatePlacementQuestionDto,
  ) {
    return this.placementService.addQuestion(id, dto);
  }

  @Post(':id/submit')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Submit answers and receive automated score + CEFR level (A1–C2)',
  })
  submitAttempt(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtPayload,
    @Body() dto: SubmitPlacementAttemptDto,
  ) {
    return this.placementService.submitAttempt(id, user.sub, dto);
  }
}
