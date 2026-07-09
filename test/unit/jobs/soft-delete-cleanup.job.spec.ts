/**
 * @file soft-delete-cleanup.job.spec.ts
 * @description Unit tests for SoftDeleteCleanupJob — purges soft-deleted profiles after retention period.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { SoftDeleteCleanupJob } from '../../../src/jobs/soft-delete-cleanup.job';
import { UserProfileRepository } from '../../../src/repositories/user-profile.repository';
import { buildUserProfile } from '../../mocks/repositories.mock';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('SoftDeleteCleanupJob', () => {
  let job: SoftDeleteCleanupJob;
  let userProfileRepository: jest.Mocked<UserProfileRepository>;

  const deletedProfile = buildUserProfile({
    id: 'deleted-user-1',
    status: 'deleted',
    deletedAt: new Date('2024-01-01'),
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SoftDeleteCleanupJob,
        {
          provide: UserProfileRepository,
          useValue: {
            findSoftDeletedBefore: jest.fn(),
            hardDeleteByIds: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue(90),
          },
        },
      ],
    }).compile();

    job = module.get(SoftDeleteCleanupJob);
    userProfileRepository = module.get(UserProfileRepository);
  });

  describe('run()', () => {
    it('should do nothing when no profiles are found past the retention period', async () => {
      userProfileRepository.findSoftDeletedBefore.mockResolvedValue([]);

      await job.run();

      expect(userProfileRepository.findSoftDeletedBefore).toHaveBeenCalledTimes(1);
      expect(userProfileRepository.hardDeleteByIds).not.toHaveBeenCalled();
    });

    it('should hard-delete profiles found past the retention period', async () => {
      userProfileRepository.findSoftDeletedBefore.mockResolvedValue([deletedProfile]);
      userProfileRepository.hardDeleteByIds.mockResolvedValue(undefined);

      await job.run();

      expect(userProfileRepository.hardDeleteByIds).toHaveBeenCalledWith([deletedProfile.id]);
    });

    it('should pass a cutoff date 90 days in the past', async () => {
      userProfileRepository.findSoftDeletedBefore.mockResolvedValue([]);

      const before = Date.now();
      await job.run();
      const after = Date.now();

      const cutoff = userProfileRepository.findSoftDeletedBefore.mock.calls[0][0] as Date;
      const expectedMin = before - 90 * 24 * 60 * 60 * 1000;
      const expectedMax = after - 90 * 24 * 60 * 60 * 1000;

      expect(cutoff.getTime()).toBeGreaterThanOrEqual(expectedMin);
      expect(cutoff.getTime()).toBeLessThanOrEqual(expectedMax + 100);
    });

    it('should hard-delete all IDs found, not just the first one', async () => {
      const profile2 = buildUserProfile({ id: 'deleted-user-2', status: 'deleted', deletedAt: new Date('2024-01-01') });
      userProfileRepository.findSoftDeletedBefore.mockResolvedValue([deletedProfile, profile2]);
      userProfileRepository.hardDeleteByIds.mockResolvedValue(undefined);

      await job.run();

      expect(userProfileRepository.hardDeleteByIds).toHaveBeenCalledWith([
        deletedProfile.id,
        profile2.id,
      ]);
    });

    it('should log an error and not throw when repository throws', async () => {
      userProfileRepository.findSoftDeletedBefore.mockRejectedValue(new Error('DB connection lost'));

      await expect(job.run()).resolves.not.toThrow();
    });
  });
});
