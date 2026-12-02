import { PartialType } from '@nestjs/swagger';
import { ApplyInstructorDto } from './apply-instructor.dto';

export class UpdateInstructorProfileDto extends PartialType(ApplyInstructorDto) {}
