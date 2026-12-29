import { PartialType } from '@nestjs/swagger';
import { CreateLiveClassDto } from './create-live-class.dto.js';

export class UpdateLiveClassDto extends PartialType(CreateLiveClassDto) {}
