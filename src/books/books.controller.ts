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
import { BooksService, type UploadedBookMediaFile } from './books.service.js';
import { CreateBookDto } from './dto/create-book.dto.js';
import { UpdateBookDto } from './dto/update-book.dto.js';

@ApiTags('Books')
@Controller('books')
export class BooksController {
  constructor(private readonly booksService: BooksService) {}

  @Get()
  @ApiOperation({ summary: 'List published books' })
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
    return this.booksService.findAllPublished({ language, level, category });
  }

  @Get('manage')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all books for Admin / Instructor' })
  findAllForManagement(
    @Query('language') language?: string,
    @Query('level') level?: string,
    @Query('status') status?: string,
  ) {
    return this.booksService.findAllForManagement({ language, level, status });
  }

  @Post('upload')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiQuery({ name: 'type', required: true, enum: ['cover', 'file', 'audio'] })
  @ApiOperation({ summary: 'Upload book cover, PDF/EPUB file, or audio' })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 50 * 1024 * 1024 },
    }),
  )
  uploadMedia(
    @UploadedFile() file: UploadedBookMediaFile | undefined,
    @Query('type') type: string,
    @Req() req: Request,
  ) {
    if (type !== 'cover' && type !== 'file' && type !== 'audio') {
      throw new BadRequestException(
        'type query param must be cover, file, or audio',
      );
    }
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    return this.booksService.saveUploadedMedia(file, type, baseUrl);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Get published book detail by slug' })
  findBySlug(@Param('slug') slug: string) {
    return this.booksService.findBySlug(slug);
  }

  @Post(':id/download')
  @ApiOperation({ summary: 'Increment book download count and return file URL' })
  incrementDownload(@Param('id', ParseIntPipe) id: number) {
    return this.booksService.incrementDownload(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a book (Admin / Instructor)' })
  create(@Body() dto: CreateBookDto) {
    return this.booksService.create(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'instructor')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a book (Admin / Instructor)' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBookDto) {
    return this.booksService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a book (Admin only)' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.booksService.remove(id);
  }
}
