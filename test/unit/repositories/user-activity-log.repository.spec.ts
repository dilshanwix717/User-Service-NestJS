/**
 * @file user-activity-log.repository.spec.ts
 * @description Unit tests for UserActivityLogRepository — append-only activity log data access.
 */

import { UserActivityLogRepository, LogChangeOptions } from '../../../src/repositories/user-activity-log.repository';
import { UserActivityLog } from '../../../src/entities/user-activity-log.entity';

describe('UserActivityLogRepository', () => {
  let repo: UserActivityLogRepository;
  let mockTypeOrmRepo: {
    create: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
  };

  const mockLog: UserActivityLog = {
    id: 'log-uuid-1',
    userId: 'user-uuid-1',
    action: 'PROFILE_CREATED',
    changes: null,
    performedBy: null,
    ipAddress: null,
    traceId: 'trace-123',
    createdAt: new Date('2024-01-01'),
  } as UserActivityLog;

  beforeEach(() => {
    mockTypeOrmRepo = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
    };

    repo = new UserActivityLogRepository(mockTypeOrmRepo as any);
  });

  describe('logChange()', () => {
    it('should create and save a new log entry', async () => {
      const options: LogChangeOptions = {
        userId: 'user-uuid-1',
        action: 'PROFILE_CREATED',
        traceId: 'trace-123',
      };

      mockTypeOrmRepo.create.mockReturnValue(mockLog);
      mockTypeOrmRepo.save.mockResolvedValue(mockLog);

      const result = await repo.logChange(options);

      expect(mockTypeOrmRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: options.userId,
          action: options.action,
          traceId: options.traceId,
          changes: null,
          performedBy: null,
          ipAddress: null,
        }),
      );
      expect(mockTypeOrmRepo.save).toHaveBeenCalledWith(mockLog);
      expect(result).toBe(mockLog);
    });

    it('should include optional fields when provided', async () => {
      const options: LogChangeOptions = {
        userId: 'user-uuid-1',
        action: 'PROFILE_UPDATED',
        changes: { firstName: { old: 'John', new: 'Jane' } },
        performedBy: 'admin-id',
        ipAddress: '192.168.1.1',
        traceId: 'trace-456',
      };

      mockTypeOrmRepo.create.mockReturnValue({ ...mockLog, ...options });
      mockTypeOrmRepo.save.mockResolvedValue({ ...mockLog, ...options });

      await repo.logChange(options);

      expect(mockTypeOrmRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          changes: { firstName: { old: 'John', new: 'Jane' } },
          performedBy: 'admin-id',
          ipAddress: '192.168.1.1',
        }),
      );
    });
  });

  describe('findByUserId()', () => {
    it('should query logs for the given userId ordered by createdAt DESC', async () => {
      mockTypeOrmRepo.find.mockResolvedValue([mockLog]);

      const result = await repo.findByUserId('user-uuid-1');

      expect(mockTypeOrmRepo.find).toHaveBeenCalledWith({
        where: { userId: 'user-uuid-1' },
        order: { createdAt: 'DESC' },
        take: 50,
      });
      expect(result).toEqual([mockLog]);
    });

    it('should respect the custom limit parameter', async () => {
      mockTypeOrmRepo.find.mockResolvedValue([]);

      await repo.findByUserId('user-uuid-1', 10);

      expect(mockTypeOrmRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ take: 10 }),
      );
    });
  });
});
