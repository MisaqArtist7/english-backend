import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service.js';

@ApiTags('SEO')
@Controller('seo')
export class SeoController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('sitemap')
  @ApiOperation({
    summary:
      'Return slugs and updatedAt timestamps for all public indexable pages (for dynamic sitemap.xml)',
  })
  async getSitemapData() {
    const [instructors, courses, liveClasses, podcasts, placementTests] =
      await Promise.all([
        this.prisma.orm.public.InstructorProfile.where({ isVerified: true })
          .select('slug', 'updatedAt')
          .all(),
        this.prisma.orm.public.Course.where({ status: 'published' })
          .select('slug', 'updatedAt')
          .all(),
        this.prisma.orm.public.LiveClass.where({ status: 'open' })
          .select('slug', 'updatedAt')
          .all(),
        this.prisma.orm.public.Podcast.where({ status: 'published' })
          .select('slug', 'updatedAt')
          .all(),
        this.prisma.orm.public.PlacementTest.where({ isActive: true })
          .select('slug', 'updatedAt')
          .all(),
      ]);

    return {
      instructors,
      courses,
      liveClasses,
      podcasts,
      placementTests,
    };
  }
}
