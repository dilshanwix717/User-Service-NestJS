/**
 * =============================================================================
 * Redis Client Service
 * =============================================================================
 *
 * Purpose:
 *   Provides a centralized Redis client for the User Service, handling user
 *   profile caching with a cache-aside pattern. Wraps ioredis as an
 *   @Injectable() NestJS service with full lifecycle management.
 *
 * Role in User Service:
 *   - Profile Caching: Caches full UserProfile objects by ID (key: `profile:{id}`)
 *     with a 300s TTL. Reads populate the cache on miss; writes invalidate.
 *   - Health Checks: Exposes a ping() method for readiness probes.
 *
 * Fail-Open Policy:
 *   If Redis is unreachable, cache reads return null (cache miss) and writes
 *   are silently skipped. The service degrades to direct DB reads — no errors
 *   are thrown. A warning is logged so monitoring can alert on Redis outages.
 *
 * =============================================================================
 */

import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { logger } from '../utils/logger.util';

@Injectable()
export class RedisClient implements OnModuleInit, OnModuleDestroy {
  private client!: Redis;

  constructor(private readonly configService: ConfigService) {}

  /**
   * Initializes the Redis connection when the NestJS module starts.
   */
  async onModuleInit(): Promise<void> {
    const url = this.configService.get<string>('redis.url');
    const keyPrefix = this.configService.get<string>('redis.keyPrefix');
    const tls = this.configService.get<boolean>('redis.tls');

    this.client = new Redis(url!, {
      keyPrefix,
      tls: tls ? {} : undefined,
      retryStrategy(times: number): number {
        const delay = Math.min(times * 100, 2000);
        logger.warn(`Redis reconnect attempt #${times}, next retry in ${delay}ms`);
        return delay;
      },
      maxRetriesPerRequest: 3,
      lazyConnect: false,
    });

    this.client.on('connect', () => {
      logger.info('Redis client connected successfully');
    });

    this.client.on('error', (err: Error) => {
      logger.error('Redis client error', { error: err.message, stack: err.stack });
    });

    this.client.on('close', () => {
      logger.warn('Redis connection closed');
    });

    this.client.on('reconnecting', (delay: number) => {
      logger.info('Redis client reconnecting', { delayMs: delay });
    });
  }

  /**
   * Gracefully disconnects from Redis when the NestJS module is destroyed.
   */
  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      logger.info('Disconnecting Redis client...');
      await this.client.quit();
      logger.info('Redis client disconnected');
    }
  }

  /**
   * Sets a key-value pair in Redis with an optional TTL.
   * Fail-open: on Redis error, logs a warning and returns without throwing.
   */
  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    try {
      if (ttlSeconds !== undefined && ttlSeconds > 0) {
        await this.client.set(key, value, 'EX', ttlSeconds);
      } else {
        await this.client.set(key, value);
      }
    } catch (error) {
      logger.warn('Redis set failed — fail-open, continuing without cache', {
        key,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Retrieves a value from Redis by key.
   * Fail-open: on Redis error, returns null (cache miss).
   */
  async get(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch (error) {
      logger.warn('Redis get failed — fail-open, treating as cache miss', {
        key,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Deletes a key from Redis.
   * Fail-open: on Redis error, logs a warning and returns without throwing.
   */
  async del(key: string): Promise<void> {
    try {
      await this.client.del(key);
    } catch (error) {
      logger.warn('Redis del failed — fail-open, cache may be stale', {
        key,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Health check: verifies Redis connectivity by sending a PING command.
   *
   * @returns true if Redis responds with PONG, false otherwise.
   */
  async ping(): Promise<boolean> {
    try {
      const result = await this.client.ping();
      return result === 'PONG';
    } catch {
      return false;
    }
  }

  /**
   * Returns the raw ioredis client instance for advanced operations.
   */
  getClient(): Redis {
    return this.client;
  }
}
