/**
 * @file user-profile.repository.spec.ts
 * @description Unit tests for UserProfileRepository — data access layer for user_profiles.
 */

import { UserProfileRepository } from '../../../src/repositories/user-profile.repository';
import { UserProfile } from '../../../src/entities/user-profile.entity';
import { buildUserProfile } from '../../mocks/repositories.mock';

describe('UserProfileRepository', () => {
  let repo: UserProfileRepository;
  let mockTypeOrmRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    upsert: jest.Mock;
    findOneOrFail: jest.Mock;
    update: jest.Mock;
    find: jest.Mock;
    findAndCount: jest.Mock;
    delete: jest.Mock;
  };

  const profile = buildUserProfile();

  beforeEach(() => {
    mockTypeOrmRepo = {
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      upsert: jest.fn(),
      findOneOrFail: jest.fn(),
      update: jest.fn(),
      find: jest.fn(),
      findAndCount: jest.fn(),
      delete: jest.fn(),
    };

    repo = new UserProfileRepository(mockTypeOrmRepo as any);
  });

  describe('findById()', () => {
    it('should return the profile when found', async () => {
      mockTypeOrmRepo.findOne.mockResolvedValue(profile);
      expect(await repo.findById(profile.id)).toBe(profile);
      expect(mockTypeOrmRepo.findOne).toHaveBeenCalledWith({ where: { id: profile.id } });
    });

    it('should return null when not found', async () => {
      mockTypeOrmRepo.findOne.mockResolvedValue(null);
      expect(await repo.findById('unknown')).toBeNull();
    });
  });

  describe('findByEmail()', () => {
    it('should return the profile matching the email', async () => {
      mockTypeOrmRepo.findOne.mockResolvedValue(profile);
      expect(await repo.findByEmail(profile.email)).toBe(profile);
    });

    it('should return null when email not found', async () => {
      mockTypeOrmRepo.findOne.mockResolvedValue(null);
      expect(await repo.findByEmail('nobody@example.com')).toBeNull();
    });
  });

  describe('create()', () => {
    it('should create and save a new profile', async () => {
      mockTypeOrmRepo.create.mockReturnValue(profile);
      mockTypeOrmRepo.save.mockResolvedValue(profile);

      const result = await repo.create({ id: profile.id, email: profile.email });

      expect(mockTypeOrmRepo.create).toHaveBeenCalled();
      expect(mockTypeOrmRepo.save).toHaveBeenCalledWith(profile);
      expect(result).toBe(profile);
    });
  });

  describe('upsert()', () => {
    it('should upsert and return the profile', async () => {
      mockTypeOrmRepo.upsert.mockResolvedValue(undefined);
      mockTypeOrmRepo.findOneOrFail.mockResolvedValue(profile);

      const result = await repo.upsert({ id: profile.id, email: profile.email });

      expect(mockTypeOrmRepo.upsert).toHaveBeenCalled();
      expect(result).toBe(profile);
    });
  });

  describe('update()', () => {
    it('should update and return the updated profile', async () => {
      const updated = buildUserProfile({ firstName: 'Updated' });
      mockTypeOrmRepo.update.mockResolvedValue({ affected: 1 });
      mockTypeOrmRepo.findOne.mockResolvedValue(updated);

      const result = await repo.update(profile.id, { firstName: 'Updated' });

      expect(mockTypeOrmRepo.update).toHaveBeenCalledWith({ id: profile.id }, { firstName: 'Updated' });
      expect(result).toBe(updated);
    });

    it('should return null when profile not found after update', async () => {
      mockTypeOrmRepo.update.mockResolvedValue({ affected: 0 });
      mockTypeOrmRepo.findOne.mockResolvedValue(null);

      expect(await repo.update('nonexistent', { firstName: 'X' })).toBeNull();
    });
  });

  describe('softDelete()', () => {
    it('should set status to deleted and set deletedAt', async () => {
      mockTypeOrmRepo.update.mockResolvedValue({ affected: 1 });

      await repo.softDelete(profile.id);

      expect(mockTypeOrmRepo.update).toHaveBeenCalledWith(
        { id: profile.id },
        expect.objectContaining({ status: 'deleted', deletedAt: expect.any(Date) }),
      );
    });
  });

  describe('search()', () => {
    it('should call findAndCount with pagination and exclude deleted records', async () => {
      mockTypeOrmRepo.findAndCount.mockResolvedValue([[profile], 1]);

      const [results, count] = await repo.search({ page: 1, limit: 10, sort: 'createdAt', order: 'DESC' });

      expect(mockTypeOrmRepo.findAndCount).toHaveBeenCalled();
      expect(count).toBe(1);
      expect(results).toHaveLength(1);
    });

    it('should apply search text filter when provided', async () => {
      mockTypeOrmRepo.findAndCount.mockResolvedValue([[], 0]);

      await repo.search({ page: 1, limit: 10, sort: 'createdAt', order: 'ASC', search: 'john' });

      const callArgs = mockTypeOrmRepo.findAndCount.mock.calls[0][0];
      expect(Array.isArray(callArgs.where)).toBe(true);
    });

    it('should apply status filter when provided', async () => {
      mockTypeOrmRepo.findAndCount.mockResolvedValue([[], 0]);

      await repo.search({ page: 1, limit: 10, sort: 'createdAt', order: 'ASC', status: 'active' });

      const callArgs = mockTypeOrmRepo.findAndCount.mock.calls[0][0];
      expect(callArgs.where).toBeDefined();
    });
  });

  describe('findSoftDeletedBefore()', () => {
    it('should return only profiles deleted before the given date', async () => {
      const deletedProfile = buildUserProfile({ deletedAt: new Date('2024-01-01'), status: 'deleted' });
      const recentProfile = buildUserProfile({ id: 'p2', deletedAt: new Date('2025-12-31'), status: 'deleted' });

      mockTypeOrmRepo.find.mockResolvedValue([deletedProfile, recentProfile]);

      const cutoff = new Date('2025-01-01');
      const result = await repo.findSoftDeletedBefore(cutoff);

      expect(result).toContain(deletedProfile);
      expect(result).not.toContain(recentProfile);
    });
  });

  describe('hardDeleteByIds()', () => {
    it('should call delete with the given ids', async () => {
      mockTypeOrmRepo.delete.mockResolvedValue({ affected: 2 });

      await repo.hardDeleteByIds(['id1', 'id2']);

      expect(mockTypeOrmRepo.delete).toHaveBeenCalledWith(['id1', 'id2']);
    });

    it('should not call delete when ids array is empty', async () => {
      await repo.hardDeleteByIds([]);
      expect(mockTypeOrmRepo.delete).not.toHaveBeenCalled();
    });
  });

  describe('bulkUpdateStatus()', () => {
    it('should update status for all given ids and return affected count', async () => {
      mockTypeOrmRepo.update.mockResolvedValue({ affected: 3 });

      const result = await repo.bulkUpdateStatus(['id1', 'id2', 'id3'], 'suspended');

      expect(mockTypeOrmRepo.update).toHaveBeenCalledWith(['id1', 'id2', 'id3'], { status: 'suspended' });
      expect(result).toBe(3);
    });

    it('should return 0 when ids array is empty', async () => {
      expect(await repo.bulkUpdateStatus([], 'suspended')).toBe(0);
      expect(mockTypeOrmRepo.update).not.toHaveBeenCalled();
    });

    it('should include deletedAt when provided', async () => {
      const deletedAt = new Date();
      mockTypeOrmRepo.update.mockResolvedValue({ affected: 1 });

      await repo.bulkUpdateStatus(['id1'], 'deleted', deletedAt);

      expect(mockTypeOrmRepo.update).toHaveBeenCalledWith(
        ['id1'],
        expect.objectContaining({ status: 'deleted', deletedAt }),
      );
    });
  });
});
