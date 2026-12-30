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
import { CreateFlashcardDto } from './dto/create-flashcard.dto.js';
import { UpdateFlashcardDto } from './dto/update-flashcard.dto.js';
import { FlashcardsService } from './flashcards.service.js';

@ApiTags('Flashcards (3D Flip Vocabulary Cards)')
@Controller('flashcards')
export class FlashcardsController {
  constructor(private readonly flashcardsService: FlashcardsService) {}

  @Get()
  @ApiOperation({ summary: 'List published vocabulary flashcards' })
  @ApiQuery({ name: 'language', required: false, enum: ['english', 'german'] })
  @ApiQuery({
    name: 'level',
    required: false,
    enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  })
  @ApiQuery({ name: 'category', required: false })
  findAllPublished(
    @Query('language') language?: string,
    @Query('level') level?: string,
    @Query('category') category?: string,
  ) {
    return this.flashcardsService.findAllPublished({
      language,
      level,
      category,
    });
  }

  @Get('manage')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all flashcards for Admin / Instructor' })
  findAllForManagement(
    @Query('language') language?: string,
    @Query('level') level?: string,
    @Query('status') status?: string,
  ) {
    return this.flashcardsService.findAllForManagement({
      language,
      level,
      status,
    });
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a flashcard (Admin / Instructor)' })
  create(@Body() dto: CreateFlashcardDto) {
    return this.flashcardsService.create(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a flashcard (Admin / Instructor)' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateFlashcardDto,
  ) {
    return this.flashcardsService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a flashcard (Admin only)' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.flashcardsService.remove(id);
  }
}
