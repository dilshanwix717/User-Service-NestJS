/**
 * @file admin.controller.ts
 * @description Admin-only user management endpoints.
 *
 * Route prefix: 'v1/admin/users'
 * Requires X-Internal-API-Key (global) + admin role (AdminOnlyGuard).
 */

import {
  Controller,
  Get,
  Put,
  Post,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
  HttpCode,
  HttpStatus,
  Req,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiSecurity,
  ApiParam,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AdminService } from '../services/admin.service';
import { AdminUpdateUserDto } from '../dtos/admin/admin-update-user.dto';
import { SearchUsersDto } from '../dtos/admin/search-users.dto';
import { BulkActionDto } from '../dtos/admin/bulk-action.dto';
import { AdminOnlyGuard } from '../guards/admin-only.guard';
import { UserProfile } from '../entities/user-profile.entity';
import { PaginatedResult } from '../interfaces/pagination.interface';

@ApiTags('admin/users')
@ApiSecurity('internal-api-key')
@UseGuards(AdminOnlyGuard)
@Controller('v1/admin/users')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get()
  @ApiOperation({ summary: 'Search and list users with pagination and filters' })
  @ApiResponse({ status: 200, description: 'Paginated user list' })
  async search(
    @Query() query: SearchUsersDto,
  ): Promise<PaginatedResult<UserProfile>> {
    return this.adminService.searchUsers(query);
  }

  @Get(':id')
  @ApiOperation({ summary: "Get any user's full profile" })
  @ApiParam({ name: 'id', description: 'User UUID', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'User profile' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<UserProfile> {
    return this.adminService.getUser(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Admin update user profile (can update status)' })
  @ApiParam({ name: 'id', description: 'User UUID', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'User updated' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: AdminUpdateUserDto,
    @Req() req: Request,
  ): Promise<UserProfile> {
    const traceId = (req as any)['traceId'] as string;
    const performedBy = (req.headers['x-user-id'] as string) ?? 'admin';
    return this.adminService.adminUpdateUser(id, dto, performedBy, traceId);
  }

  @Post('bulk-action')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bulk suspend or delete users' })
  @ApiResponse({ status: 200, description: 'Bulk action result with affected count' })
  async bulkAction(
    @Body() dto: BulkActionDto,
    @Req() req: Request,
  ): Promise<{ affected: number }> {
    const traceId = (req as any)['traceId'] as string;
    const performedBy = (req.headers['x-user-id'] as string) ?? 'admin';
    const affected = await this.adminService.bulkAction(dto, performedBy, traceId);
    return { affected };
  }
}
