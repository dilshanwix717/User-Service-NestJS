/**
 * @file user.service.spec.ts
 * @description Unit tests for UserService — CRUD operations, cache-aside pattern,
 *   event publishing, activity logging, and error handling.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { UserService } from '../../../src/services/user.service';
import { UserProfileRepository } from '../../../src/repositories/user-profile.repository';
import { UserActivityLogRepository } from '../../../src/repositories/user-activity-log.repository';
import { CacheService } from '../../../src/services/cache.service';
import { EventPublisherService } from '../../../src/services/event-publisher.service';
import { CreateUserDto } from '../../../src/dtos/user/create-user.dto';
import { UpdateUserDto } from '../../../src/dtos/user/update-user.dto';
import { buildUserProfile } from '../../mocks/repositories.mock';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('UserService', () => {
  let service: UserService;
  let userProfileRepo: jest.Mocked<UserProfileRepository>;
  let activityLogRepo: jest.Mocked<UserActivityLogRepository>;
  let cacheService: jest.Mocked<CacheService>;
  let eventPublisher: jest.Mocked<EventPublisherService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: UserProfileRepository,
          useValue: {
            findById: jest.fn(),
            findByEmail: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            softDelete: jest.fn(),
          },
        },
        {
          provide: UserActivityLogRepository,
          useValue: { logChange: jest.fn() },
        },
        {
          provide: CacheService,
          useValue: {
            getProfile: jest.fn(),
            setProfile: jest.fn(),
            invalidateProfile: jest.fn(),
          },
        },
        {
          provide: EventPublisherService,
          useValue: {
            publishProfileCreated: jest.fn(),
            publishProfileUpdated: jest.fn(),
            publishProfileDeleted: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(UserService);
    userProfileRepo = module.get(UserProfileRepository);
    activityLogRepo = module.get(UserActivityLogRepository);
    cacheService = module.get(CacheService);
    eventPublisher = module.get(EventPublisherService);

    jest.clearAllMocks();
  });

  // ── createProfile ──────────────────────────────────────────────────────────

  describe('createProfile', () => {
    const dto: CreateUserDto = {
      user_id: 'uuid-1',
      email: 'test@example.com',
      first_name: 'John',
      last_name: 'Doe',
    };

    it('should create a profile and return it', async () => {
      const profile = buildUserProfile({ id: dto.user_id, email: dto.email });
      userProfileRepo.findById.mockResolvedValue(null);
      userProfileRepo.create.mockResolvedValue(profile);
      activityLogRepo.logChange.mockResolvedValue({} as any);
      eventPublisher.publishProfileCreated.mockResolvedValue();

      const result = await service.createProfile(dto, 'trace-1');

      expect(result).toEqual(profile);
      expect(userProfileRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ id: dto.user_id, email: dto.email }),
      );
      expect(activityLogRepo.logChange).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PROFILE_CREATED', userId: profile.id }),
      );
      expect(eventPublisher.publishProfileCreated).toHaveBeenCalledWith(
        profile.id,
        profile.email,
        'trace-1',
      );
    });

    it('should throw ConflictException when profile already exists', async () => {
      userProfileRepo.findById.mockResolvedValue(buildUserProfile());

      await expect(service.createProfile(dto, 'trace-1')).rejects.toThrow(ConflictException);
      expect(userProfileRepo.create).not.toHaveBeenCalled();
    });

    it('should default status to "active" when not provided', async () => {
      userProfileRepo.findById.mockResolvedValue(null);
      userProfileRepo.create.mockResolvedValue(buildUserProfile());
      activityLogRepo.logChange.mockResolvedValue({} as any);
      eventPublisher.publishProfileCreated.mockResolvedValue();

      await service.createProfile(dto, 'trace-1');

      expect(userProfileRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'active' }),
      );
    });
  });

  // ── getProfile ─────────────────────────────────────────────────────────────

  describe('getProfile', () => {
    it('should return profile from cache on cache hit', async () => {
      const profile = buildUserProfile();
      cacheService.getProfile.mockResolvedValue(profile);

      const result = await service.getProfile('uuid-1');

      expect(result).toEqual(profile);
      expect(userProfileRepo.findById).not.toHaveBeenCalled();
    });

    it('should query DB and populate cache on cache miss', async () => {
      const profile = buildUserProfile();
      cacheService.getProfile.mockResolvedValue(null);
      userProfileRepo.findById.mockResolvedValue(profile);
      cacheService.setProfile.mockResolvedValue();

      const result = await service.getProfile('uuid-1');

      expect(result).toEqual(profile);
      expect(userProfileRepo.findById).toHaveBeenCalledWith('uuid-1');
      expect(cacheService.setProfile).toHaveBeenCalledWith(profile);
    });

    it('should throw NotFoundException when profile does not exist', async () => {
      cacheService.getProfile.mockResolvedValue(null);
      userProfileRepo.findById.mockResolvedValue(null);

      await expect(service.getProfile('uuid-1')).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException for soft-deleted profiles', async () => {
      const deleted = buildUserProfile({ status: 'deleted', deletedAt: new Date() });
      cacheService.getProfile.mockResolvedValue(null);
      userProfileRepo.findById.mockResolvedValue(deleted);

      await expect(service.getProfile('uuid-1')).rejects.toThrow(NotFoundException);
    });
  });

  // ── updateProfile ──────────────────────────────────────────────────────────

  describe('updateProfile', () => {
    const dto: UpdateUserDto = { first_name: 'Jane', phone: '123456789' };

    it('should update and return the profile', async () => {
      const existing = buildUserProfile();
      const updated = buildUserProfile({ firstName: 'Jane', phone: '123456789' });
      userProfileRepo.findById.mockResolvedValue(existing);
      userProfileRepo.update.mockResolvedValue(updated);
      cacheService.invalidateProfile.mockResolvedValue();
      activityLogRepo.logChange.mockResolvedValue({} as any);
      eventPublisher.publishProfileUpdated.mockResolvedValue();

      const result = await service.updateProfile('uuid-1', dto, 'trace-1');

      expect(result).toEqual(updated);
      expect(cacheService.invalidateProfile).toHaveBeenCalledWith('uuid-1');
      expect(activityLogRepo.logChange).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PROFILE_UPDATED' }),
      );
    });

    it('should throw NotFoundException when profile does not exist', async () => {
      userProfileRepo.findById.mockResolvedValue(null);

      await expect(service.updateProfile('uuid-1', dto, 'trace-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw NotFoundException for soft-deleted profiles', async () => {
      userProfileRepo.findById.mockResolvedValue(
        buildUserProfile({ status: 'deleted', deletedAt: new Date() }),
      );

      await expect(service.updateProfile('uuid-1', dto, 'trace-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ── deleteProfile ──────────────────────────────────────────────────────────

  describe('deleteProfile', () => {
    it('should soft-delete the profile', async () => {
      userProfileRepo.findById.mockResolvedValue(buildUserProfile());
      userProfileRepo.softDelete.mockResolvedValue();
      cacheService.invalidateProfile.mockResolvedValue();
      activityLogRepo.logChange.mockResolvedValue({} as any);
      eventPublisher.publishProfileDeleted.mockResolvedValue();

      await service.deleteProfile('uuid-1', 'trace-1');

      expect(userProfileRepo.softDelete).toHaveBeenCalledWith('uuid-1');
      expect(cacheService.invalidateProfile).toHaveBeenCalledWith('uuid-1');
      expect(activityLogRepo.logChange).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PROFILE_DELETED' }),
      );
      expect(eventPublisher.publishProfileDeleted).toHaveBeenCalledWith('uuid-1', 'trace-1');
    });

    it('should throw NotFoundException when profile does not exist', async () => {
      userProfileRepo.findById.mockResolvedValue(null);

      await expect(service.deleteProfile('uuid-1', 'trace-1')).rejects.toThrow(
        NotFoundException,
      );
      expect(userProfileRepo.softDelete).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when profile is already deleted', async () => {
      userProfileRepo.findById.mockResolvedValue(
        buildUserProfile({ status: 'deleted', deletedAt: new Date() }),
      );

      await expect(service.deleteProfile('uuid-1', 'trace-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
