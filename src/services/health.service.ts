/**
 * @file health.service.ts
 * @description Checks PostgreSQL, Redis, and RabbitMQ connectivity for
 *              liveness/readiness probes.
 */

import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { RedisClient } from '../clients/redis.client';
import { RabbitMQClient } from '../clients/rabbitmq.client';
import {
  HealthCheckResult,
  DependencyHealth,
  HealthStatus,
} from '../interfaces/health-check.interface';
import { logger } from '../utils/logger.util';

@Injectable()
export class HealthService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly redisClient: RedisClient,
    private readonly rabbitMQClient: RabbitMQClient,
  ) {}

  /**
   * Check liveness — returns true if the process is running.
   * No dependency checks — just confirms the NestJS app is up.
   */
  isAlive(): boolean {
    return true;
  }

  /**
   * Full readiness check — verifies all dependencies are reachable.
   * Returns overall status and per-dependency details.
   */
  async checkReadiness(): Promise<HealthCheckResult> {
    const [postgres, redis, rabbitmq] = await Promise.all([
      this.checkPostgres(),
      this.checkRedis(),
      this.checkRabbitMQ(),
    ]);

    const dependencies: DependencyHealth[] = [postgres, redis, rabbitmq];

    const hasUnhealthy = dependencies.some((d) => d.status === 'unhealthy');
    const status: HealthStatus = hasUnhealthy ? 'unhealthy' : 'healthy';

    return {
      status,
      dependencies,
      timestamp: new Date().toISOString(),
    };
  }

  private async checkPostgres(): Promise<DependencyHealth> {
    const start = Date.now();
    try {
      await this.dataSource.query('SELECT 1');
      return {
        name: 'postgres',
        status: 'healthy',
        responseTimeMs: Date.now() - start,
      };
    } catch (error) {
      logger.error('PostgreSQL health check failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      return {
        name: 'postgres',
        status: 'unhealthy',
        message: error instanceof Error ? error.message : 'Connection failed',
        responseTimeMs: Date.now() - start,
      };
    }
  }

  private async checkRedis(): Promise<DependencyHealth> {
    const start = Date.now();
    try {
      const alive = await this.redisClient.ping();
      return {
        name: 'redis',
        status: alive ? 'healthy' : 'unhealthy',
        responseTimeMs: Date.now() - start,
      };
    } catch (error) {
      return {
        name: 'redis',
        status: 'unhealthy',
        message: error instanceof Error ? error.message : 'Connection failed',
        responseTimeMs: Date.now() - start,
      };
    }
  }

  private async checkRabbitMQ(): Promise<DependencyHealth> {
    const start = Date.now();
    try {
      const alive = await this.rabbitMQClient.ping();
      return {
        name: 'rabbitmq',
        status: alive ? 'healthy' : 'unhealthy',
        responseTimeMs: Date.now() - start,
      };
    } catch (error) {
      return {
        name: 'rabbitmq',
        status: 'unhealthy',
        message: error instanceof Error ? error.message : 'Connection failed',
        responseTimeMs: Date.now() - start,
      };
    }
  }
}
