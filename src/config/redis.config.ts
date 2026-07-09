/**
 * Redis Configuration Namespace
 *
 * Registers the 'redis' configuration namespace with NestJS ConfigModule.
 * Provides connection settings for the Redis instance used for user profile
 * caching (cache-aside pattern) with a fail-open policy.
 *
 * The application connects to Redis via ioredis using the URL format.
 *
 * Inject via: @Inject(redisConfig.KEY) or configService.get('redis')
 */

import { registerAs } from '@nestjs/config';

const redisConfig = registerAs('redis', () => ({
  /** Full Redis connection URL (e.g. redis://localhost:6379 or rediss://… for TLS) */
  url: process.env.REDIS_URL ?? 'redis://localhost:6379',

  /** Prefix prepended to every Redis key to namespace and avoid collisions */
  keyPrefix: process.env.REDIS_KEY_PREFIX ?? 'user:',

  /** Whether to enable TLS when connecting to Redis */
  tls: process.env.REDIS_TLS === 'true',

  /** TTL in seconds for user profile cache entries */
  cacheTtlSeconds: parseInt(process.env.CACHE_TTL_SECONDS ?? '300', 10),
}));

export default redisConfig;
