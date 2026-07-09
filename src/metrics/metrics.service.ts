/**
 * @file metrics.service.ts
 * @description Custom Prometheus counters for user profile operations.
 */

import { Injectable } from '@nestjs/common';
import { Counter, Registry } from 'prom-client';
import { InjectMetric } from '@willsoto/nestjs-prometheus';

@Injectable()
export class MetricsService {
  constructor(
    @InjectMetric('user_profiles_created_total')
    private readonly profilesCreatedCounter: Counter<string>,

    @InjectMetric('user_profiles_updated_total')
    private readonly profilesUpdatedCounter: Counter<string>,

    @InjectMetric('user_profiles_deleted_total')
    private readonly profilesDeletedCounter: Counter<string>,
  ) {}

  incrementProfilesCreated(): void {
    this.profilesCreatedCounter.inc();
  }

  incrementProfilesUpdated(): void {
    this.profilesUpdatedCounter.inc();
  }

  incrementProfilesDeleted(): void {
    this.profilesDeletedCounter.inc();
  }
}
