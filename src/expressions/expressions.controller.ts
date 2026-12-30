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
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { CreateExpressionDto } from './dto/create-expression.dto.js';
import { UpdateExpressionDto } from './dto/update-expression.dto.js';
import { ExpressionsService } from './expressions.service.js';

@ApiTags('Expressions (Idioms & Proverbs)')
@Controller('expressions')
export class ExpressionsController {
  constructor(private readonly expressionsService: ExpressionsService) {}

  @Get()
  @ApiOperation({ summary: 'List published idioms or proverbs' })
  @ApiQuery({ name: 'type', required: false, enum: ['idiom', 'proverb'] })
  @ApiQuery({ name: 'language', required: false, enum: ['english', 'german'] })
  @ApiQuery({
    name: 'level',
    required: false,
    enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  })
  @ApiQuery({ name: 'category', required: false })
  findAllPublished(
    @Query('type') type?: string,
    @Query('language') language?: string,
    @Query('level') level?: string,
    @Query('category') category?: string,
  ) {
    return this.expressionsService.findAllPublished({
      type,
      language,
      level,
      category,
    });
  }

  @Get('manage')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all expressions for Admin / Instructor' })
  findAllForManagement(
    @Query('type') type?: string,
    @Query('language') language?: string,
    @Query('level') level?: string,
    @Query('status') status?: string,
  ) {
    return this.expressionsService.findAllForManagement({
      type,
      language,
      level,
      status,
    });
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create an idiom or proverb (Admin / Instructor)' })
  create(@Body() dto: CreateExpressionDto) {
    return this.expressionsService.create(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an idiom or proverb (Admin / Instructor)' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateExpressionDto,
  ) {
    return this.expressionsService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete an idiom or proverb (Admin only)' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.expressionsService.remove(id);
  }
}
