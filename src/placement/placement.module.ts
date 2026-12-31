import { Module } from '@nestjs/common';
import { PlacementController } from './placement.controller.js';
import { PlacementService } from './placement.service.js';
import { PlacementRequestsController } from './placement-requests.controller.js';
import { PlacementRequestsService } from './placement-requests.service.js';

@Module({
  controllers: [PlacementController, PlacementRequestsController],
  providers: [PlacementService, PlacementRequestsService],
  exports: [PlacementService, PlacementRequestsService],
})
export class PlacementModule {}
