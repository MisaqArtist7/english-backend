import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AiModule } from './ai/ai.module';
import { AuthModule } from './auth/auth.module';
import { CommentsModule } from './comments/comments.module';
import { CoursesModule } from './courses/courses.module';
import { DiscussionsModule } from './discussions/discussions.module';
import { InstructorsModule } from './instructors/instructors.module';
import { LiveClassesModule } from './live-classes/live-classes.module';
import { OrdersModule } from './orders/orders.module';
import { PlacementModule } from './placement/placement.module';
import { PodcastsModule } from './podcasts/podcasts.module';
import { PrismaModule } from './prisma/prisma.module';
import { SeoModule } from './seo/seo.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        process.env.NODE_ENV === 'production' ? '.env.prod' : '.env.local',
        '.env',
      ],
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    InstructorsModule,
    CoursesModule,
    DiscussionsModule,
    LiveClassesModule,
    OrdersModule,
    PodcastsModule,
    CommentsModule,
    PlacementModule,
    SeoModule,
    AiModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
