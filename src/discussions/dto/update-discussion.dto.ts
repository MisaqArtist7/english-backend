import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import {
  CreateDiscussionDto,
  DISCUSSION_STATUSES,
} from './create-discussion.dto.js';

export class UpdateDiscussionDto extends PartialType(CreateDiscussionDto) {
  @ApiPropertyOptional({ enum: DISCUSSION_STATUSES })
  @IsOptional()
  @IsIn(DISCUSSION_STATUSES)
  status?: string;
}
