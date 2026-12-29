import { Module } from '@nestjs/common';
import { LiveClassesController } from './live-classes.controller.js';
import { LiveClassesService } from './live-classes.service.js';

@Module({
  controllers: [LiveClassesController],
  providers: [LiveClassesService],
  exports: [LiveClassesService],
})
export class LiveClassesModule {}
