/**
 * @file cache.service.spec.ts
 * @description Unit tests for CacheService — cache-aside get/set/invalidate,
 *   fail-open on Redis errors, JSON parse error handling.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { CacheService } from '../../../src/services/cache.service';
import { RedisClient } from '../../../src/clients/redis.client';
import { buildUserProfile } from '../../mocks/repositories.mock';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('CacheService', () => {
  let service: CacheService;
  let redisClient: jest.Mocked<RedisClient>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CacheService,
        {
          provide: RedisClient,
          useValue: { get: jest.fn(), set: jest.fn(), del: jest.fn() },
        },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue(300) },
        },
      ],
    }).compile();

    service = module.get(CacheService);
    redisClient = module.get(RedisClient);
    jest.clearAllMocks();
  });

  describe('getProfile', () => {
    it('should return parsed profile on cache hit', async () => {
      const profile = buildUserProfile();
      redisClient.get.mockResolvedValue(JSON.stringify(profile));

      const result = await service.getProfile('uuid-1');

      expect(result).toMatchObject({ id: profile.id, email: profile.email });
    });

    it('should return null on cache miss', async () => {
      redisClient.get.mockResolvedValue(null);

      const result = await service.getProfile('uuid-1');

      expect(result).toBeNull();
    });

    it('should return null when JSON is invalid (fail-open)', async () => {
      redisClient.get.mockResolvedValue('not-valid-json{{{');

      const result = await service.getProfile('uuid-1');

      expect(result).toBeNull();
    });
  });

  describe('setProfile', () => {
    it('should serialize profile and store with TTL', async () => {
      const profile = buildUserProfile();
      redisClient.set.mockResolvedValue();

      await service.setProfile(profile);

      expect(redisClient.set).toHaveBeenCalledWith(
        `profile:${profile.id}`,
        JSON.stringify(profile),
        300,
      );
    });
  });

  describe('invalidateProfile', () => {
    it('should delete the cache key', async () => {
      redisClient.del.mockResolvedValue();

      await service.invalidateProfile('uuid-1');

      expect(redisClient.del).toHaveBeenCalledWith('profile:uuid-1');
    });
  });
});
