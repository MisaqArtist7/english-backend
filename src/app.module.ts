import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AiModule } from './ai/ai.module.js';
import { AnalyticsModule } from './analytics/analytics.module.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { BooksModule } from './books/books.module.js';
import { CommentsModule } from './comments/comments.module.js';
import { CoursesModule } from './courses/courses.module.js';
import { DiscussionsModule } from './discussions/discussions.module.js';
import { ExpressionsModule } from './expressions/expressions.module.js';
import { FlashcardsModule } from './flashcards/flashcards.module.js';
import { InstructorsModule } from './instructors/instructors.module.js';
import { LiveClassesModule } from './live-classes/live-classes.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { PlacementModule } from './placement/placement.module.js';
import { PodcastsModule } from './podcasts/podcasts.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { SchedulingModule } from './scheduling/scheduling.module.js';
import { SeoModule } from './seo/seo.module.js';
import { SongsModule } from './songs/songs.module.js';
import { StorageModule } from './storage/storage.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        process.env.NODE_ENV === 'production' ? '.env.prod' : '.env.local',
        '.env',
      ],
    }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60_000,
        limit: 60,
      },
    ]),
    PrismaModule,
    AuditModule,
    StorageModule,
    NotificationsModule,
    AuthModule,
    UsersModule,
    InstructorsModule,
    CoursesModule,
    DiscussionsModule,
    LiveClassesModule,
    SchedulingModule,
    OrdersModule,
    PaymentsModule,
    PodcastsModule,
    BooksModule,
    ExpressionsModule,
    SongsModule,
    FlashcardsModule,
    CommentsModule,
    PlacementModule,
    SeoModule,
    AiModule,
    AnalyticsModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
