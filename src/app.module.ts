import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { CoursesModule } from './courses/courses.module';
import { DiscussionsModule } from './discussions/discussions.module';
import { InstructorsModule } from './instructors/instructors.module';
import { PrismaModule } from './prisma/prisma.module';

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
    InstructorsModule,
    CoursesModule,
    DiscussionsModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
