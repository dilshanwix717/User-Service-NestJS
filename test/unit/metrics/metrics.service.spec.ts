/**
 * @file metrics.service.spec.ts
 * @description Unit tests for MetricsService — Prometheus counter increments.
 */

import { MetricsService } from '../../../src/metrics/metrics.service';

describe('MetricsService', () => {
  let service: MetricsService;
  let createdCounter: { inc: jest.Mock };
  let updatedCounter: { inc: jest.Mock };
  let deletedCounter: { inc: jest.Mock };

  beforeEach(() => {
    createdCounter = { inc: jest.fn() };
    updatedCounter = { inc: jest.fn() };
    deletedCounter = { inc: jest.fn() };

    service = new MetricsService(
      createdCounter as any,
      updatedCounter as any,
      deletedCounter as any,
    );
  });

  describe('incrementProfilesCreated()', () => {
    it('should increment the profiles_created counter', () => {
      service.incrementProfilesCreated();
      expect(createdCounter.inc).toHaveBeenCalledTimes(1);
    });
  });

  describe('incrementProfilesUpdated()', () => {
    it('should increment the profiles_updated counter', () => {
      service.incrementProfilesUpdated();
      expect(updatedCounter.inc).toHaveBeenCalledTimes(1);
    });
  });

  describe('incrementProfilesDeleted()', () => {
    it('should increment the profiles_deleted counter', () => {
      service.incrementProfilesDeleted();
      expect(deletedCounter.inc).toHaveBeenCalledTimes(1);
    });
  });

  describe('counter independence', () => {
    it('should not cross-increment counters', () => {
      service.incrementProfilesCreated();
      service.incrementProfilesCreated();

      expect(createdCounter.inc).toHaveBeenCalledTimes(2);
      expect(updatedCounter.inc).not.toHaveBeenCalled();
      expect(deletedCounter.inc).not.toHaveBeenCalled();
    });
  });
});
