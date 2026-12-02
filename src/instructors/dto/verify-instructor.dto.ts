import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class VerifyInstructorDto {
  @ApiProperty({
    example: true,
    description: 'Whether the instructor profile is approved by an admin',
  })
  @IsBoolean()
  isVerified: boolean;
}
