/**
 * @file metrics.controller.spec.ts
 * @description Unit tests for MetricsController — Prometheus scrape endpoint.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { MetricsController } from '../../../src/metrics/metrics.controller';
import { Registry } from 'prom-client';
import { Response } from 'express';

describe('MetricsController', () => {
  let controller: MetricsController;
  let mockRegistry: jest.Mocked<Registry>;

  beforeEach(async () => {
    mockRegistry = {
      metrics: jest.fn().mockResolvedValue('# HELP user_profiles_created_total\nuser_profiles_created_total 0\n'),
      contentType: 'text/plain; version=0.0.4; charset=utf-8',
    } as unknown as jest.Mocked<Registry>;

    const module: TestingModule = await Test.createTestingModule({
      controllers: [MetricsController],
      providers: [
        {
          provide: 'PROM_REGISTRY_DEFAULT',
          useValue: mockRegistry,
        },
      ],
    }).compile();

    controller = module.get(MetricsController);
  });

  describe('getMetrics()', () => {
    it('should set Content-Type header and send prometheus text output', async () => {
      const mockEnd = jest.fn();
      const mockSetHeader = jest.fn();
      const mockRes = { setHeader: mockSetHeader, end: mockEnd } as unknown as Response;

      await controller.getMetrics(mockRes);

      expect(mockSetHeader).toHaveBeenCalledWith(
        'Content-Type',
        'text/plain; version=0.0.4; charset=utf-8',
      );
      expect(mockEnd).toHaveBeenCalledWith(
        expect.stringContaining('user_profiles_created_total'),
      );
    });

    it('should call registry.metrics() to gather metric data', async () => {
      const mockRes = { setHeader: jest.fn(), end: jest.fn() } as unknown as Response;

      await controller.getMetrics(mockRes);

      expect(mockRegistry.metrics).toHaveBeenCalledTimes(1);
    });
  });
});
