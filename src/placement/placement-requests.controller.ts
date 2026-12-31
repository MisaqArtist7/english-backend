import {
  Body,
  Controller,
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
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { AssignPlacementInstructorDto } from './dto/assign-placement-instructor.dto.js';
import { CreatePlacementRequestDto } from './dto/create-placement-request.dto.js';
import { SubmitPlacementReviewDto } from './dto/submit-placement-review.dto.js';
import { UpdatePlacementRequestStatusDto } from './dto/update-placement-request-status.dto.js';
import { PLACEMENT_REQUEST_STATUSES } from './placement.constants.js';
import { PlacementRequestsService } from './placement-requests.service.js';

@ApiTags('Placement Requests (Instructor-Assisted via Bale/Eitaa)')
@ApiBearerAuth()
@Controller('placement-requests')
@UseGuards(JwtAuthGuard)
export class PlacementRequestsController {
  constructor(
    private readonly placementRequestsService: PlacementRequestsService,
  ) {}

  @Post()
  @ApiOperation({
    summary:
      'Submit a complete instructor-assisted placement request (Bale or Eitaa)',
  })
  createRequest(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreatePlacementRequestDto,
  ) {
    return this.placementRequestsService.createRequest(user.sub, dto);
  }

  @Get('my')
  @ApiOperation({
    summary: 'List current student complete placement requests & confirmed results',
  })
  getMyRequests(@CurrentUser() user: JwtPayload) {
    return this.placementRequestsService.getMyRequests(user.sub);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel current student own placement request' })
  cancelMyRequest(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.placementRequestsService.cancelMyRequest(id, user.sub);
  }

  @Get('assigned')
  @UseGuards(RolesGuard)
  @Roles('instructor', 'admin')
  @ApiOperation({
    summary:
      'List placement requests assigned to the current instructor (with student online history)',
  })
  listAssigned(@CurrentUser() user: JwtPayload) {
    return this.placementRequestsService.listAssignedForInstructor(user);
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles('admin')
  @ApiOperation({
    summary: 'List all placement requests with optional status filter (Admin)',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: PLACEMENT_REQUEST_STATUSES,
  })
  listAllForAdmin(@Query('status') status?: string) {
    return this.placementRequestsService.listAllForAdmin(status);
  }

  @Patch(':id/assign')
  @UseGuards(RolesGuard)
  @Roles('admin')
  @ApiOperation({
    summary: 'Assign or reassign a verified instructor to a placement request (Admin)',
  })
  assignInstructor(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignPlacementInstructorDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.placementRequestsService.assignInstructor(id, dto, admin.sub);
  }

  @Patch(':id/status')
  @UseGuards(RolesGuard)
  @Roles('instructor', 'admin')
  @ApiOperation({
    summary: 'Update placement request status via validated workflow transitions',
  })
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdatePlacementRequestStatusDto,
  ) {
    return this.placementRequestsService.updateStatus(id, user, dto);
  }

  @Post(':id/review')
  @UseGuards(RolesGuard)
  @Roles('instructor', 'admin')
  @ApiOperation({
    summary:
      'Submit instructor skill evaluation & confirm final CEFR level (completes request)',
  })
  submitReview(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtPayload,
    @Body() dto: SubmitPlacementReviewDto,
  ) {
    return this.placementRequestsService.submitReview(id, user, dto);
  }
}
