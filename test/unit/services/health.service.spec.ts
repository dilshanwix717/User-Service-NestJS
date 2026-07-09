/**
 * @file health.service.spec.ts
 * @description Unit tests for HealthService — PostgreSQL, Redis, and RabbitMQ
 *   health checks with aggregate status determination.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { HealthService } from '../../../src/services/health.service';
import { RedisClient } from '../../../src/clients/redis.client';
import { RabbitMQClient } from '../../../src/clients/rabbitmq.client';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('HealthService', () => {
  let service: HealthService;
  let dataSource: jest.Mocked<DataSource>;
  let redisClient: jest.Mocked<RedisClient>;
  let rabbitMQClient: jest.Mocked<RabbitMQClient>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        { provide: DataSource, useValue: { query: jest.fn() } },
        { provide: RedisClient, useValue: { ping: jest.fn() } },
        { provide: RabbitMQClient, useValue: { ping: jest.fn() } },
      ],
    }).compile();

    service = module.get(HealthService);
    dataSource = module.get(DataSource);
    redisClient = module.get(RedisClient);
    rabbitMQClient = module.get(RabbitMQClient);
    jest.clearAllMocks();
  });

  describe('isAlive', () => {
    it('should return true', () => {
      expect(service.isAlive()).toBe(true);
    });
  });

  describe('checkReadiness', () => {
    it('should return healthy when all dependencies are up', async () => {
      dataSource.query.mockResolvedValue([1]);
      redisClient.ping.mockResolvedValue(true);
      rabbitMQClient.ping.mockResolvedValue(true);

      const result = await service.checkReadiness();

      expect(result.status).toBe('healthy');
      expect(result.dependencies).toHaveLength(3);
      expect(result.dependencies.every((d) => d.status === 'healthy')).toBe(true);
    });

    it('should return unhealthy when PostgreSQL is down', async () => {
      dataSource.query.mockRejectedValue(new Error('Connection refused'));
      redisClient.ping.mockResolvedValue(true);
      rabbitMQClient.ping.mockResolvedValue(true);

      const result = await service.checkReadiness();

      expect(result.status).toBe('unhealthy');
      const postgres = result.dependencies.find((d) => d.name === 'postgres');
      expect(postgres?.status).toBe('unhealthy');
    });

    it('should return unhealthy when Redis is down', async () => {
      dataSource.query.mockResolvedValue([1]);
      redisClient.ping.mockResolvedValue(false);
      rabbitMQClient.ping.mockResolvedValue(true);

      const result = await service.checkReadiness();

      expect(result.status).toBe('unhealthy');
      const redis = result.dependencies.find((d) => d.name === 'redis');
      expect(redis?.status).toBe('unhealthy');
    });

    it('should return unhealthy when RabbitMQ is down', async () => {
      dataSource.query.mockResolvedValue([1]);
      redisClient.ping.mockResolvedValue(true);
      rabbitMQClient.ping.mockResolvedValue(false);

      const result = await service.checkReadiness();

      expect(result.status).toBe('unhealthy');
      const rabbit = result.dependencies.find((d) => d.name === 'rabbitmq');
      expect(rabbit?.status).toBe('unhealthy');
    });

    it('should include responseTimeMs for each dependency', async () => {
      dataSource.query.mockResolvedValue([1]);
      redisClient.ping.mockResolvedValue(true);
      rabbitMQClient.ping.mockResolvedValue(true);

      const result = await service.checkReadiness();

      result.dependencies.forEach((d) => {
        expect(d.responseTimeMs).toBeGreaterThanOrEqual(0);
      });
    });

    it('should include a timestamp', async () => {
      dataSource.query.mockResolvedValue([1]);
      redisClient.ping.mockResolvedValue(true);
      rabbitMQClient.ping.mockResolvedValue(true);

      const result = await service.checkReadiness();

      expect(new Date(result.timestamp).getTime()).not.toBeNaN();
    });

    it('should handle Redis ping throwing an exception', async () => {
      dataSource.query.mockResolvedValue([1]);
      redisClient.ping.mockRejectedValue(new Error('Redis error'));
      rabbitMQClient.ping.mockResolvedValue(true);

      const result = await service.checkReadiness();

      const redis = result.dependencies.find((d) => d.name === 'redis');
      expect(redis?.status).toBe('unhealthy');
    });
  });
});
