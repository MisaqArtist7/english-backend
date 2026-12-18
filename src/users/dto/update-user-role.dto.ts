import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString } from 'class-validator';

export const ASSIGNABLE_ROLES = ['student', 'instructor', 'admin'] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export class UpdateUserRoleDto {
  @ApiProperty({
    enum: ASSIGNABLE_ROLES,
    example: 'instructor',
    description: 'Target role name to assign to the user',
  })
  @IsString()
  @IsIn(ASSIGNABLE_ROLES, {
    message: 'role must be one of: student, instructor, admin',
  })
  role: AssignableRole;
}
