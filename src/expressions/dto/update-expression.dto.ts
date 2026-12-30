import { PartialType } from '@nestjs/swagger';
import { CreateExpressionDto } from './create-expression.dto.js';

export class UpdateExpressionDto extends PartialType(CreateExpressionDto) {}
