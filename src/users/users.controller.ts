import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { UpdateUserRoleDto } from './dto/update-user-role.dto.js';
import { UpdateUserStatusDto } from './dto/update-user-status.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('Users (Admin)')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('roles')
  @ApiOperation({ summary: 'List all available system roles (Admin only)' })
  listRoles() {
    return this.usersService.listRoles();
  }

  @Get()
  @ApiOperation({ summary: 'List all users with their roles (Admin only)' })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'role', required: false, type: String })
  @ApiQuery({ name: 'includeDeleted', required: false, type: Boolean })
  findAll(
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('includeDeleted') includeDeleted?: string,
  ) {
    return this.usersService.findAll(
      search,
      role,
      includeDeleted === 'true',
    );
  }

  @Patch(':id/role')
  @ApiOperation({ summary: 'Change a user access role (Admin only)' })
  updateRole(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserRoleDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.usersService.updateUserRole(id, dto, admin.sub);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Ban or unban a user account (Admin only)' })
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.usersService.updateUserStatus(id, dto, admin.sub);
  }

  @Delete(':id')
  @ApiOperation({
    summary:
      'Soft-delete a user account while preserving financial & educational history (Admin only)',
  })
  softDelete(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.usersService.softDeleteUser(id, admin.sub);
  }
}
