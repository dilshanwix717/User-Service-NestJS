/**
 * @file cache.service.ts
 * @description User profile caching logic using cache-aside pattern.
 *
 * Fail-open: all Redis errors are caught internally by RedisClient.
 * Cache misses (including Redis failures) return null — callers fall back to DB.
 */

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisClient } from '../clients/redis.client';
import { CacheKeys, CacheTTL } from '../constants/cache-keys.constant';
import { UserProfile } from '../entities/user-profile.entity';
import { logger } from '../utils/logger.util';
import { PaginatedResult } from '@/interfaces/pagination.interface';

@Injectable()
export class CacheService {
  private readonly cacheTtlSeconds: number;

  constructor(
    private readonly redisClient: RedisClient,
    private readonly configService: ConfigService,
  ) {
    this.cacheTtlSeconds = this.configService.get<number>('redis.cacheTtlSeconds', 300);
  }

  /**
   * Get a user profile from cache.
   * Returns null on cache miss or Redis failure (fail-open).
   */
  async getProfile(id: string): Promise<UserProfile | null> {
    const key = CacheKeys.USER_PROFILE(id);
    const cached = await this.redisClient.get(key);

    if (!cached) return null;

    try {
      return JSON.parse(cached) as UserProfile;
    } catch {
      logger.warn('Failed to parse cached profile, treating as cache miss', { id });
      return null;
    }
  }

  async getSearch(key: string): Promise<PaginatedResult<UserProfile> | null> {
    // 1. Ask Redis for whatever is stored under this key
    const cached = await this.redisClient.get(key);

    // 2. Nothing there — cache miss, tell the caller to go to DB
    if (!cached) return null;

    // 3. Redis only stores strings, so we have to parse it back into an object
    try {
      return JSON.parse(cached) as PaginatedResult<UserProfile>;
    } catch {
      // 4. The stored string was somehow corrupted — treat it as a miss
      //    This is the same fail-open pattern as getProfile
      logger.warn('Failed to parse cached search result, treating as cache miss', { key });
      return null;
    }
  }

  async setSearch(key: string, result: PaginatedResult<UserProfile>): Promise<void> {
    // 1. Turn the whole PaginatedResult object into a string Redis can store
    // 2. Store it with the search-specific TTL (shorter than profile TTL)
    await this.redisClient.set(key, JSON.stringify(result), CacheTTL.USER_SEARCH);
  }
  /**
   * Store a user profile in cache with the configured TTL.
   * Silently skips on Redis failure (fail-open).
   */
  async setProfile(profile: UserProfile): Promise<void> {
    const key = CacheKeys.USER_PROFILE(profile.id);
    await this.redisClient.set(key, JSON.stringify(profile), this.cacheTtlSeconds);
  }

  /**
   * Invalidate a user profile cache entry.
   * Called on every write (update, delete, status change).
   * Silently skips on Redis failure (fail-open).
   */
  async invalidateProfile(id: string): Promise<void> {
    const key = CacheKeys.USER_PROFILE(id);
    await this.redisClient.del(key);
  }
}
