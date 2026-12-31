import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class AssignPlacementInstructorDto {
  @ApiProperty({
    example: 1,
    description: 'Verified InstructorProfile ID to assign to this request',
  })
  @IsInt()
  @Min(1)
  instructorId: number;

  @ApiPropertyOptional({
    example: 'https://ble.ir/instructor_handle',
    description: 'Optional custom Bale or Eitaa contact link for this instructor',
  })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  communicationLink?: string;

  @ApiPropertyOptional({
    description: 'Optional custom instructions shown to the student',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  communicationInstructions?: string;
}
