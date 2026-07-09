/**
 * @file user.controller.ts
 * @description CRUD endpoints for user profiles.
 *
 * Route prefix: 'users' (NO v1 prefix — matches API Gateway's UserServiceClient paths).
 * All endpoints require X-Internal-API-Key (enforced by global InternalApiKeyGuard).
 */

import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiSecurity, ApiParam } from '@nestjs/swagger';
import { Request } from 'express';
import { UserService } from '../services/user.service';
import { CreateUserDto } from '../dtos/user/create-user.dto';
import { UpdateUserDto } from '../dtos/user/update-user.dto';
import { UserProfile } from '../entities/user-profile.entity';
import { Audit } from '../decorators/audit.decorator';

@ApiTags('users')
@ApiSecurity('internal-api-key')
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Audit('PROFILE_CREATED')
  @ApiOperation({ summary: 'Create a user profile (called by signup orchestrator)' })
  @ApiResponse({ status: 201, description: 'Profile created successfully' })
  @ApiResponse({ status: 409, description: 'Profile already exists' })
  async create(@Body() dto: CreateUserDto, @Req() req: Request): Promise<UserProfile> {
    const traceId = (req as any)['traceId'] as string;
    return this.userService.createProfile(dto, traceId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a user profile by ID' })
  @ApiParam({ name: 'id', description: 'User UUID', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Profile found' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  async findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<UserProfile> {
    return this.userService.getProfile(id);
  }

  @Get(':id/age')
  @ApiOperation({ summary: 'Get user age by ID' })
  @ApiParam({ name: 'id', description: 'User UUID', format: 'uuid' })
  @ApiResponse({
    status: 200,
    description: 'User age returned',
    schema: {
      example: {
        age: 24,
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Profile not found or date of birth not set' })
  async getAge(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<{ age: number }> {
    const age = await this.userService.getAge(id);

    return { age };
  }

  @Put(':id')
  @Audit('PROFILE_UPDATED')
  @ApiOperation({ summary: 'Update a user profile' })
  @ApiParam({ name: 'id', description: 'User UUID', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Profile updated' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  async update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateUserDto,
    @Req() req: Request,
  ): Promise<UserProfile> {
    const traceId = (req as any)['traceId'] as string;
    return this.userService.updateProfile(id, dto, traceId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @Audit('PROFILE_DELETED')
  @ApiOperation({ summary: 'Soft-delete a user profile' })
  @ApiParam({ name: 'id', description: 'User UUID', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Profile deleted' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  async remove(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: Request,
  ): Promise<null> {
    const traceId = (req as any)['traceId'] as string;
    await this.userService.deleteProfile(id, traceId);
    return null;
  }
}
