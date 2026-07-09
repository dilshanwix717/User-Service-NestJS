/**
 * @file admin.service.ts
 * @description Admin user management — search, list, bulk actions, status changes.
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { UserProfileRepository } from '../repositories/user-profile.repository';
import { UserActivityLogRepository } from '../repositories/user-activity-log.repository';
import { CacheService } from './cache.service';
import { EventPublisherService } from './event-publisher.service';
import { AdminUpdateUserDto } from '../dtos/admin/admin-update-user.dto';
import { SearchUsersDto } from '../dtos/admin/search-users.dto';
import { BulkActionDto } from '../dtos/admin/bulk-action.dto';
import { UserProfile } from '../entities/user-profile.entity';
import { PaginatedResult } from '../interfaces/pagination.interface';
import { ErrorMessages } from '../constants/error-messages.constant';
import { UserStatus } from '../constants/user-status.constant';
import { logger } from '../utils/logger.util';
import { CacheKeys } from '@/constants/cache-keys.constant';

@Injectable()
export class AdminService {
  constructor(
    private readonly userProfileRepository: UserProfileRepository,
    private readonly activityLogRepository: UserActivityLogRepository,
    private readonly cacheService: CacheService,
    private readonly eventPublisher: EventPublisherService,
  ) {}

  /**
   * Search and list user profiles with pagination and filters.
   */
  async searchUsers(dto: SearchUsersDto): Promise<PaginatedResult<UserProfile>> {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const sort = dto.sort ?? 'created_at';
    const order = dto.order ?? 'DESC';

    // Step 1 — build a deterministic cache key from all the resolved params
    // Defaults are applied BEFORE building the key so that:
    //   { page: 1 }  and  { page: 1, limit: 20 }  produce the same key
    const cacheKey = CacheKeys.USER_SEARCH({
      page,
      limit,
      sort,
      order,
      q: dto.search,
      status: dto.status,
    });

    // Step 2 — check cache first
    const cached = await this.cacheService.getSearch(cacheKey);
    if (cached) {
      logger.debug('Search cache hit', { cacheKey });
      return cached; // hit → done, skip DB
    }

    // Step 3 — cache miss, query the DB
    const [items, total] = await this.userProfileRepository.search({
      page,
      limit,
      sort,
      order,
      search: dto.search,
      status: dto.status,
    });

    const result: PaginatedResult<UserProfile> = {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };

    // Step 4 — populate cache so the next identical search is a hit
    await this.cacheService.setSearch(cacheKey, result);

    // Step 5 — return
    return result;
  }

  /**
   * Get any user's full profile (including soft-deleted, for admin visibility).
   *
   * @throws NotFoundException if the profile does not exist
   */
  async getUser(id: string): Promise<UserProfile> {
    const profile = await this.userProfileRepository.findById(id);
    if (!profile) {
      throw new NotFoundException({
        message: ErrorMessages.USER_NOT_FOUND,
        errorCode: 'USER_NOT_FOUND',
      });
    }
    return profile;
  }

  /**
   * Admin update — can update status in addition to profile fields.
   *
   * @throws NotFoundException if the profile does not exist
   */
  async adminUpdateUser(
    id: string,
    dto: AdminUpdateUserDto,
    performedBy: string,
    traceId?: string,
  ): Promise<UserProfile> {
    const existing = await this.userProfileRepository.findById(id);
    if (!existing) {
      throw new NotFoundException({
        message: ErrorMessages.USER_NOT_FOUND,
        errorCode: 'USER_NOT_FOUND',
      });
    }

    const updates: Partial<UserProfile> = {};
    const changes: Record<string, { old: unknown; new: unknown }> = {};

    if (dto.first_name !== undefined && dto.first_name !== existing.firstName) {
      changes.first_name = { old: existing.firstName, new: dto.first_name };
      updates.firstName = dto.first_name;
    }
    if (dto.last_name !== undefined && dto.last_name !== existing.lastName) {
      changes.last_name = { old: existing.lastName, new: dto.last_name };
      updates.lastName = dto.last_name;
    }
    if (dto.phone !== undefined && dto.phone !== existing.phone) {
      changes.phone = { old: existing.phone, new: dto.phone };
      updates.phone = dto.phone;
    }
    if (dto.address !== undefined && dto.address !== existing.address) {
      changes.address = { old: existing.address, new: dto.address };
      updates.address = dto.address;
    }
    if (dto.status !== undefined && dto.status !== existing.status) {
      changes.status = { old: existing.status, new: dto.status };
      updates.status = dto.status;
      if (dto.status === UserStatus.DELETED) {
        updates.deletedAt = new Date();
      }
    }

    const updated = await this.userProfileRepository.update(id, updates);
    await this.cacheService.invalidateProfile(id);

    const action =
      dto.status && dto.status !== existing.status ? 'STATUS_CHANGED' : 'PROFILE_UPDATED';

    await Promise.all([
      this.activityLogRepository.logChange({
        userId: id,
        action,
        changes: Object.keys(changes).length > 0 ? changes : null,
        performedBy,
        traceId: traceId ?? null,
      }),
      dto.status && dto.status !== existing.status
        ? this.eventPublisher.publishStatusChanged(id, existing.status, dto.status, traceId)
        : this.eventPublisher.publishProfileUpdated(id, changes, traceId),
    ]);

    logger.info('Admin updated user profile', { userId: id, action, performedBy, traceId });
    return updated!;
  }

  /**
   * Bulk suspend or delete a set of user profiles.
   *
   * @returns Number of profiles affected
   */
  async bulkAction(dto: BulkActionDto, performedBy: string, traceId?: string): Promise<number> {
    const newStatus = dto.action === 'suspend' ? UserStatus.SUSPENDED : UserStatus.DELETED;
    const deletedAt = dto.action === 'delete' ? new Date() : undefined;

    const affected = await this.userProfileRepository.bulkUpdateStatus(
      dto.user_ids,
      newStatus,
      deletedAt,
    );

    // Invalidate cache for all affected profiles
    await Promise.all(dto.user_ids.map((id) => this.cacheService.invalidateProfile(id)));

    // Log each affected user
    await Promise.all(
      dto.user_ids.map((userId) =>
        this.activityLogRepository.logChange({
          userId,
          action: 'STATUS_CHANGED',
          changes: { status: { old: 'unknown', new: newStatus } },
          performedBy,
          traceId: traceId ?? null,
        }),
      ),
    );

    logger.info('Bulk action completed', {
      action: dto.action,
      count: affected,
      performedBy,
      traceId,
    });

    return affected;
  }
}
