/**
 * @file redis.client.spec.ts
 * @description Unit tests for RedisClient — caching with fail-open policy.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { RedisClient } from '../../../src/clients/redis.client';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

// Mock ioredis
const mockRedisInstance = {
  set: jest.fn(),
  get: jest.fn(),
  del: jest.fn(),
  ping: jest.fn(),
  quit: jest.fn(),
  on: jest.fn(),
};

jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => mockRedisInstance);
});

describe('RedisClient', () => {
  let service: RedisClient;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RedisClient,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const map: Record<string, any> = {
                'redis.url': 'redis://localhost:6379',
                'redis.keyPrefix': 'user:',
                'redis.tls': false,
              };
              return map[key];
            }),
          },
        },
      ],
    }).compile();

    service = module.get(RedisClient);
    await service.onModuleInit();
  });

  describe('set()', () => {
    it('should call redis SET with EX when TTL is provided', async () => {
      mockRedisInstance.set.mockResolvedValue('OK');

      await service.set('key1', 'value1', 300);

      expect(mockRedisInstance.set).toHaveBeenCalledWith('key1', 'value1', 'EX', 300);
    });

    it('should call redis SET without EX when no TTL is provided', async () => {
      mockRedisInstance.set.mockResolvedValue('OK');

      await service.set('key1', 'value1');

      expect(mockRedisInstance.set).toHaveBeenCalledWith('key1', 'value1');
    });

    it('should not throw when redis set fails (fail-open)', async () => {
      mockRedisInstance.set.mockRejectedValue(new Error('Redis connection refused'));

      await expect(service.set('key1', 'value1', 300)).resolves.not.toThrow();
    });
  });

  describe('get()', () => {
    it('should return the cached value when key exists', async () => {
      mockRedisInstance.get.mockResolvedValue('{"id":"1"}');

      const result = await service.get('key1');

      expect(result).toBe('{"id":"1"}');
    });

    it('should return null when key does not exist', async () => {
      mockRedisInstance.get.mockResolvedValue(null);

      expect(await service.get('missing-key')).toBeNull();
    });

    it('should return null when redis get fails (fail-open)', async () => {
      mockRedisInstance.get.mockRejectedValue(new Error('Redis connection refused'));

      expect(await service.get('key1')).toBeNull();
    });
  });

  describe('del()', () => {
    it('should call redis DEL with the given key', async () => {
      mockRedisInstance.del.mockResolvedValue(1);

      await service.del('key1');

      expect(mockRedisInstance.del).toHaveBeenCalledWith('key1');
    });

    it('should not throw when redis del fails (fail-open)', async () => {
      mockRedisInstance.del.mockRejectedValue(new Error('Redis connection refused'));

      await expect(service.del('key1')).resolves.not.toThrow();
    });
  });

  describe('ping()', () => {
    it('should return true when redis responds with PONG', async () => {
      mockRedisInstance.ping.mockResolvedValue('PONG');

      expect(await service.ping()).toBe(true);
    });

    it('should return false when redis responds with non-PONG', async () => {
      mockRedisInstance.ping.mockResolvedValue('ERR');

      expect(await service.ping()).toBe(false);
    });

    it('should return false when redis ping throws', async () => {
      mockRedisInstance.ping.mockRejectedValue(new Error('Connection refused'));

      expect(await service.ping()).toBe(false);
    });
  });

  describe('getClient()', () => {
    it('should return the underlying ioredis client instance', () => {
      const client = service.getClient();
      expect(client).toBe(mockRedisInstance);
    });
  });

  describe('onModuleDestroy()', () => {
    it('should call quit() on the redis client', async () => {
      mockRedisInstance.quit.mockResolvedValue('OK');

      await service.onModuleDestroy();

      expect(mockRedisInstance.quit).toHaveBeenCalledTimes(1);
    });
  });
});
