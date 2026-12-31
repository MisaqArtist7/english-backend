import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateUserStatusDto {
  @ApiProperty({
    example: true,
    description: 'Set true to ban/suspend user, false to unban',
  })
  @IsBoolean()
  isBanned: boolean;

  @ApiPropertyOptional({
    example: 'Violation of community guidelines',
    description: 'Optional reason recorded in audit log',
  })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
