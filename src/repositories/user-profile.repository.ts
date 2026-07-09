/**
 * @file user-profile.repository.ts
 * @description Data access layer for user_profiles table.
 *
 * Uses the composition pattern (wraps @InjectRepository) — does NOT extend
 * Repository<UserProfile>. This matches the Auth Service repository pattern
 * and keeps the repository layer decoupled from TypeORM internals.
 */

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere, ILike, IsNull, Not } from 'typeorm';
import { UserProfile } from '../entities/user-profile.entity';
import { SORT_FIELD_MAP } from '../dtos/admin/search-users.dto';

export interface SearchUsersOptions {
  page: number;
  limit: number;
  sort: string;
  order: 'ASC' | 'DESC';
  search?: string;
  status?: string;
}

@Injectable()
export class UserProfileRepository {
  constructor(
    @InjectRepository(UserProfile)
    private readonly repo: Repository<UserProfile>,
  ) {}

  /**
   * Find a user profile by its UUID.
   * Returns null if not found (does NOT throw EntityNotFoundError).
   */
  async findById(id: string): Promise<UserProfile | null> {
    return this.repo.findOne({ where: { id } });
  }

  /**
   * Find a user profile by email address.
   * Returns null if not found.
   */
  async findByEmail(email: string): Promise<UserProfile | null> {
    return this.repo.findOne({ where: { email } });
  }

  /**
   * Create and persist a new user profile.
   * @param data - Partial UserProfile data (id must be provided)
   */
  async create(data: Partial<UserProfile>): Promise<UserProfile> {
    const profile = this.repo.create(data);
    return this.repo.save(profile);
  }

  /**
   * Upsert a user profile by ID. Used by the RabbitMQ event consumer to
   * handle race conditions between synchronous POST /users and async events.
   * @param data - Partial UserProfile data (id must be provided)
   */
  async upsert(data: Partial<UserProfile>): Promise<UserProfile> {
    await this.repo.upsert(data as UserProfile, { conflictPaths: ['id'] });
    return this.repo.findOneOrFail({ where: { id: data.id } });
  }

  /**
   * Update a user profile by ID.
   * @param id - Profile UUID
   * @param data - Fields to update
   * @returns The updated profile, or null if not found
   */
  async update(id: string, data: Partial<UserProfile>): Promise<UserProfile | null> {
    await this.repo.update({ id }, data);
    return this.repo.findOne({ where: { id } });
  }

  /**
   * Soft-delete a user profile by setting status = 'deleted' and deleted_at = now().
   * @param id - Profile UUID
   */
  async softDelete(id: string): Promise<void> {
    await this.repo.update(
      { id },
      {
        status: 'deleted',
        deletedAt: new Date(),
      },
    );
  }

  /**
   * Search user profiles with pagination, sorting, and optional text/status filters.
   * Excludes soft-deleted profiles from results.
   */
  async search(options: SearchUsersOptions): Promise<[UserProfile[], number]> {
    const { page, limit, sort, order, search, status } = options;
    const skip = (page - 1) * limit;

    const where: FindOptionsWhere<UserProfile>[] = [];

    if (search) {
      const searchConditions: FindOptionsWhere<UserProfile>[] = [
        { email: ILike(`%${search}%`), deletedAt: IsNull() },
        { firstName: ILike(`%${search}%`), deletedAt: IsNull() },
        { lastName: ILike(`%${search}%`), deletedAt: IsNull() },
      ];

      if (status) {
        searchConditions.forEach((cond) => {
          cond.status = status;
        });
      }

      where.push(...searchConditions);
    } else {
      const condition: FindOptionsWhere<UserProfile> = { deletedAt: IsNull() };
      if (status) condition.status = status;
      where.push(condition);
    }

    // NEW: translate snake_case sort param → camelCase entity property
    // Falls back to 'createdAt' if an unmapped value somehow gets through
    const sortField = SORT_FIELD_MAP[sort] ?? 'createdAt';

    return this.repo.findAndCount({
      where,
      order: { [sortField]: order }, // was: { [sort]: order }
      skip,
      take: limit,
    });
  }

  /**
   * Find profiles that have been soft-deleted before a given date.
   * Used by the cleanup cron job to purge stale records.
   *
   * @param before - Profiles deleted before this date will be returned
   */
  async findSoftDeletedBefore(before: Date): Promise<UserProfile[]> {
    return this.repo
      .find({
        where: {
          deletedAt: Not(IsNull()),
        },
      })
      .then((profiles) => profiles.filter((p) => p.deletedAt !== null && p.deletedAt < before));
  }

  /**
   * Permanently delete profiles by their IDs.
   * Only used by the cleanup cron job after the retention period has passed.
   *
   * @param ids - Array of profile UUIDs to permanently delete
   */
  async hardDeleteByIds(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.repo.delete(ids);
  }

  /**
   * Bulk update status for multiple profiles.
   *
   * @param ids - Array of profile UUIDs
   * @param status - New status value
   * @param deletedAt - Optional deleted_at timestamp (for delete action)
   */
  async bulkUpdateStatus(ids: string[], status: string, deletedAt?: Date): Promise<number> {
    if (ids.length === 0) return 0;
    const result = await this.repo.update(ids, {
      status,
      ...(deletedAt ? { deletedAt } : {}),
    });
    return result.affected ?? 0;
  }
}
