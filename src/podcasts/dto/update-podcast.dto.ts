import { PartialType } from '@nestjs/swagger';
import { CreatePodcastDto } from './create-podcast.dto.js';

export class UpdatePodcastDto extends PartialType(CreatePodcastDto) {}
