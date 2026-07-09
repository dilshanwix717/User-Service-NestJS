/**
 * @file health.controller.spec.ts
 * @description Unit tests for HealthController — liveness and readiness probes.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { HealthController } from '../../../src/controllers/health.controller';
import { HealthService } from '../../../src/services/health.service';
import { HealthCheckResult } from '../../../src/interfaces/health-check.interface';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('HealthController', () => {
  let controller: HealthController;
  let healthService: jest.Mocked<HealthService>;

  const mockHealthResult: HealthCheckResult = {
    status: 'healthy',
    uptime: 3600,
    timestamp: new Date().toISOString(),
    checks: {
      database: { status: 'healthy' },
      redis: { status: 'healthy' },
      rabbitmq: { status: 'healthy' },
    },
  } as any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: {
            checkReadiness: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get(HealthController);
    healthService = module.get(HealthService);
  });

  describe('check()', () => {
    it('should return the health check result from HealthService', async () => {
      healthService.checkReadiness.mockResolvedValue(mockHealthResult);

      const result = await controller.check();

      expect(healthService.checkReadiness).toHaveBeenCalledTimes(1);
      expect(result).toBe(mockHealthResult);
    });
  });

  describe('live()', () => {
    it('should return { status: "ok" } immediately', () => {
      const result = controller.live();

      expect(result).toEqual({ status: 'ok' });
    });
  });

  describe('ready()', () => {
    it('should return the health check result from HealthService', async () => {
      healthService.checkReadiness.mockResolvedValue(mockHealthResult);

      const result = await controller.ready();

      expect(healthService.checkReadiness).toHaveBeenCalledTimes(1);
      expect(result).toBe(mockHealthResult);
    });
  });
});
