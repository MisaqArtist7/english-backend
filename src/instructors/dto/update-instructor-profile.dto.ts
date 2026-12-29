import { PartialType } from '@nestjs/swagger';
import { ApplyInstructorDto } from './apply-instructor.dto.js';

export class UpdateInstructorProfileDto extends PartialType(ApplyInstructorDto) {}
