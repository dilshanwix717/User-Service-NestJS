/**
 * @file user.service.ts
 * @description Core CRUD business logic for user profiles.
 *
 * Responsibilities:
 * - Create / get / update / soft-delete user profiles
 * - Invalidate Redis cache on every write
 * - Publish domain events after mutations
 * - Append activity log entries
 * - Return snake_case shapes matching Gateway's UserProfile interface
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { UserProfileRepository } from '../repositories/user-profile.repository';
import { UserActivityLogRepository } from '../repositories/user-activity-log.repository';
import { CacheService } from './cache.service';
import { EventPublisherService } from './event-publisher.service';
import { CreateUserDto } from '../dtos/user/create-user.dto';
import { UpdateUserDto } from '../dtos/user/update-user.dto';
import { UserProfile } from '../entities/user-profile.entity';
import { ErrorMessages } from '../constants/error-messages.constant';
import { UserStatus } from '../constants/user-status.constant';
import { logger } from '../utils/logger.util';

@Injectable()
export class UserService {
  constructor(
    private readonly userProfileRepository: UserProfileRepository,
    private readonly activityLogRepository: UserActivityLogRepository,
    private readonly cacheService: CacheService,
    private readonly eventPublisher: EventPublisherService,
  ) {}

  /**
   * Creates a new user profile.
   * Called by POST /users from the API Gateway's signup orchestrator.
   *
   * Idempotent: if a stub profile already exists for this user_id (created by the
   * async user.account.created event), it is completed with the full data instead
   * of failing. A duplicate email belonging to a different user still throws 409.
   */
  async createProfile(dto: CreateUserDto, traceId?: string): Promise<UserProfile> {
    const profileData = {
      id: dto.user_id,
      email: dto.email,
      firstName: dto.first_name,
      lastName: dto.last_name,
      phone: dto.phone ?? null,
      address: dto.address ?? null,
      dateOfBirth: dto.date_of_birth ?? null,
      status: dto.status ?? UserStatus.ACTIVE,
      deletedAt: null,
    };

    // A stub profile may already exist for this user_id — the async
    // `user.account.created` event consumer upserts an empty-name stub and races
    // with this synchronous POST /users call. This HTTP path carries the
    // authoritative full data, so fill in the stub idempotently instead of
    // throwing a 409. (Previously the 409 made the gateway roll back the auth
    // record while the stub profile lingered, leaving an orphan and blocking the
    // email forever.)
    const existing = await this.userProfileRepository.findById(dto.user_id);
    if (existing) {
      const updated = await this.userProfileRepository.update(dto.user_id, profileData);
      logger.info('User profile completed from existing stub', {
        userId: dto.user_id,
        traceId,
      });
      return updated ?? existing;
    }

    let profile: UserProfile;
    try {
      profile = await this.userProfileRepository.create(profileData);
    } catch (error) {
      // Lost the race: the event consumer inserted the stub for this same id
      // between our findById and create. Fall back to updating that row. A
      // genuine duplicate email on a *different* id still surfaces as a 409.
      if ((error as { code?: string }).code === '23505') {
        const stub = await this.userProfileRepository.findById(dto.user_id);
        if (stub) {
          const updated = await this.userProfileRepository.update(dto.user_id, profileData);
          logger.info('User profile completed from raced stub', {
            userId: dto.user_id,
            traceId,
          });
          return updated ?? stub;
        }
      }
      throw error;
    }

    await Promise.all([
      this.activityLogRepository.logChange({
        userId: profile.id,
        action: 'PROFILE_CREATED',
        performedBy: 'system',
        traceId: traceId ?? null,
      }),
      this.eventPublisher.publishProfileCreated(profile.id, profile.email, traceId),
    ]);

    logger.info('User profile created', { userId: profile.id, traceId });
    return profile;
  }

  /**
   * Get a user profile by ID.
   * Cache-aside: check Redis first, fall back to DB, populate cache on miss.
   *
   * @throws NotFoundException if the profile does not exist or is soft-deleted
   */
  async getProfile(id: string): Promise<UserProfile> {
    const cached = await this.cacheService.getProfile(id);
    if (cached) return cached;

    const profile = await this.userProfileRepository.findById(id);

    if (!profile || profile.status === UserStatus.DELETED) {
      throw new NotFoundException({
        message: ErrorMessages.USER_NOT_FOUND,
        errorCode: 'USER_NOT_FOUND',
      });
    }

    await this.cacheService.setProfile(profile);
    return profile;
  }

  async getAge(id: string): Promise<number> {
    const profile = await this.getProfile(id);

    if (!profile.dateOfBirth) {
      throw new NotFoundException({
        message: 'Date of birth not set for this user',
        errorCode: 'DATE_OF_BIRTH_NOT_FOUND',
      });
    }

    return this.calculateAge(profile.dateOfBirth);
  }

  private calculateAge(dateOfBirth: string | Date): number {
    const birthDate = new Date(dateOfBirth);
    const today = new Date();

    let age = today.getFullYear() - birthDate.getFullYear();

    const hasBirthdayPassedThisYear =
      today.getMonth() > birthDate.getMonth() ||
      (today.getMonth() === birthDate.getMonth() && today.getDate() >= birthDate.getDate());

    if (!hasBirthdayPassedThisYear) {
      age--;
    }

    return age;
  }

  /**
   * Update a user profile's mutable fields.
   *
   * @throws NotFoundException if the profile does not exist or is soft-deleted
   */
  async updateProfile(id: string, dto: UpdateUserDto, traceId?: string): Promise<UserProfile> {
    const existing = await this.userProfileRepository.findById(id);

    if (!existing || existing.status === UserStatus.DELETED) {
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

    if (dto.date_of_birth !== undefined && dto.date_of_birth !== existing.dateOfBirth) {
      changes.date_of_birth = { old: existing.dateOfBirth, new: dto.date_of_birth };
      updates.dateOfBirth = dto.date_of_birth;
    }

    const updated = await this.userProfileRepository.update(id, updates);

    await this.cacheService.invalidateProfile(id);

    // NEW: fire a dedicated DOB event — fire-and-forget, won't throw
    // DOB changed → publish AFTER the write committed
    if (changes.date_of_birth) {
      await this.eventPublisher.publishDobUpdated(
        id,
        existing.dateOfBirth as string,
        dto.date_of_birth as string,
        traceId,
      );
    }
    await Promise.all([
      this.activityLogRepository.logChange({
        userId: id,
        action: 'PROFILE_UPDATED',
        changes: Object.keys(changes).length > 0 ? changes : null,
        performedBy: 'system',
        traceId: traceId ?? null,
      }),
      this.eventPublisher.publishProfileUpdated(id, changes, traceId),
    ]);

    logger.info('User profile updated', { userId: id, traceId });
    return updated!;
  }

  /**
   * Soft-delete a user profile.
   * Sets status = 'deleted' and deleted_at = now().
   *
   * @throws NotFoundException if the profile does not exist or is already deleted
   */
  async deleteProfile(id: string, traceId?: string): Promise<void> {
    const existing = await this.userProfileRepository.findById(id);

    if (!existing || existing.status === UserStatus.DELETED) {
      throw new NotFoundException({
        message: ErrorMessages.USER_NOT_FOUND,
        errorCode: 'USER_NOT_FOUND',
      });
    }

    await this.userProfileRepository.softDelete(id);
    await this.cacheService.invalidateProfile(id);

    await Promise.all([
      this.activityLogRepository.logChange({
        userId: id,
        action: 'PROFILE_DELETED',
        performedBy: 'system',
        traceId: traceId ?? null,
      }),
      this.eventPublisher.publishProfileDeleted(id, traceId),
    ]);

    logger.info('User profile soft-deleted', { userId: id, traceId });
  }
}
