import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import {
  PLACEMENT_REQUEST_STATUSES,
  type PlacementRequestStatus,
} from '../placement.constants.js';

export class UpdatePlacementRequestStatusDto {
  @ApiProperty({
    enum: PLACEMENT_REQUEST_STATUSES,
    example: 'in_progress',
  })
  @IsIn(PLACEMENT_REQUEST_STATUSES)
  status: PlacementRequestStatus;

  @ApiPropertyOptional({
    example: 'سوالات مرحله اول در بله ارسال شد، منتظر ویس زبان‌آموز هستم.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  instructorNotes?: string;

  @ApiPropertyOptional({
    example: 'https://ble.ir/instructor_handle',
  })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  communicationLink?: string;
}
