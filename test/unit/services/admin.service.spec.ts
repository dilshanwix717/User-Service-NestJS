/**
 * @file admin.service.spec.ts
 * @description Unit tests for AdminService — user search, admin update, bulk actions.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { AdminService } from '../../../src/services/admin.service';
import { UserProfileRepository } from '../../../src/repositories/user-profile.repository';
import { UserActivityLogRepository } from '../../../src/repositories/user-activity-log.repository';
import { CacheService } from '../../../src/services/cache.service';
import { EventPublisherService } from '../../../src/services/event-publisher.service';
import { buildUserProfile } from '../../mocks/repositories.mock';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('AdminService', () => {
  let service: AdminService;
  let userProfileRepo: jest.Mocked<UserProfileRepository>;
  let activityLogRepo: jest.Mocked<UserActivityLogRepository>;
  let cacheService: jest.Mocked<CacheService>;
  let eventPublisher: jest.Mocked<EventPublisherService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminService,
        {
          provide: UserProfileRepository,
          useValue: {
            findById: jest.fn(),
            search: jest.fn(),
            update: jest.fn(),
            bulkUpdateStatus: jest.fn(),
          },
        },
        {
          provide: UserActivityLogRepository,
          useValue: { logChange: jest.fn() },
        },
        {
          provide: CacheService,
          useValue: { invalidateProfile: jest.fn() },
        },
        {
          provide: EventPublisherService,
          useValue: {
            publishStatusChanged: jest.fn(),
            publishProfileUpdated: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(AdminService);
    userProfileRepo = module.get(UserProfileRepository);
    activityLogRepo = module.get(UserActivityLogRepository);
    cacheService = module.get(CacheService);
    eventPublisher = module.get(EventPublisherService);

    jest.clearAllMocks();
  });

  // ── searchUsers ────────────────────────────────────────────────────────────

  describe('searchUsers', () => {
    it('should return paginated results', async () => {
      const profiles = [buildUserProfile({ id: '1' }), buildUserProfile({ id: '2' })];
      userProfileRepo.search.mockResolvedValue([profiles, 2]);

      const result = await service.searchUsers({ page: 1, limit: 20 } as any);

      expect(result.items).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.page).toBe(1);
      expect(result.totalPages).toBe(1);
    });

    it('should calculate totalPages correctly', async () => {
      userProfileRepo.search.mockResolvedValue([[], 45]);

      const result = await service.searchUsers({ page: 1, limit: 20 } as any);

      expect(result.totalPages).toBe(3); // ceil(45/20)
    });
  });

  // ── getUser ────────────────────────────────────────────────────────────────

  describe('getUser', () => {
    it('should return user by id', async () => {
      const profile = buildUserProfile();
      userProfileRepo.findById.mockResolvedValue(profile);

      const result = await service.getUser('uuid-1');

      expect(result).toEqual(profile);
    });

    it('should throw NotFoundException when user does not exist', async () => {
      userProfileRepo.findById.mockResolvedValue(null);

      await expect(service.getUser('uuid-1')).rejects.toThrow(NotFoundException);
    });
  });

  // ── adminUpdateUser ────────────────────────────────────────────────────────

  describe('adminUpdateUser', () => {
    it('should update status and publish status-changed event', async () => {
      const existing = buildUserProfile({ status: 'active' });
      const updated = buildUserProfile({ status: 'suspended' });
      userProfileRepo.findById.mockResolvedValue(existing);
      userProfileRepo.update.mockResolvedValue(updated);
      cacheService.invalidateProfile.mockResolvedValue();
      activityLogRepo.logChange.mockResolvedValue({} as any);
      eventPublisher.publishStatusChanged.mockResolvedValue();

      const result = await service.adminUpdateUser(
        'uuid-1',
        { status: 'suspended' } as any,
        'admin-1',
        'trace-1',
      );

      expect(result).toEqual(updated);
      expect(activityLogRepo.logChange).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'STATUS_CHANGED' }),
      );
      expect(eventPublisher.publishStatusChanged).toHaveBeenCalledWith(
        'uuid-1',
        'active',
        'suspended',
        'trace-1',
      );
    });

    it('should throw NotFoundException when user does not exist', async () => {
      userProfileRepo.findById.mockResolvedValue(null);

      await expect(
        service.adminUpdateUser('uuid-1', {} as any, 'admin-1'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ── bulkAction ─────────────────────────────────────────────────────────────

  describe('bulkAction', () => {
    it('should suspend multiple users and return affected count', async () => {
      userProfileRepo.bulkUpdateStatus.mockResolvedValue(3);
      cacheService.invalidateProfile.mockResolvedValue();
      activityLogRepo.logChange.mockResolvedValue({} as any);

      const dto = { user_ids: ['id-1', 'id-2', 'id-3'], action: 'suspend' as const };
      const count = await service.bulkAction(dto, 'admin-1', 'trace-1');

      expect(count).toBe(3);
      expect(userProfileRepo.bulkUpdateStatus).toHaveBeenCalledWith(
        dto.user_ids,
        'suspended',
        undefined,
      );
      expect(cacheService.invalidateProfile).toHaveBeenCalledTimes(3);
    });

    it('should delete multiple users and pass deletedAt timestamp', async () => {
      userProfileRepo.bulkUpdateStatus.mockResolvedValue(2);
      cacheService.invalidateProfile.mockResolvedValue();
      activityLogRepo.logChange.mockResolvedValue({} as any);

      const dto = { user_ids: ['id-1', 'id-2'], action: 'delete' as const };
      await service.bulkAction(dto, 'admin-1');

      expect(userProfileRepo.bulkUpdateStatus).toHaveBeenCalledWith(
        dto.user_ids,
        'deleted',
        expect.any(Date),
      );
    });
  });
});
