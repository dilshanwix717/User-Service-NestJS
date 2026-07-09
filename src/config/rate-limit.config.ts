/**
 * Rate Limiting Configuration Namespace
 *
 * Registers the 'rateLimit' configuration namespace with NestJS ConfigModule.
 * Defines request rate limiting policy to protect user profile endpoints
 * from abuse.
 *
 * Values are consumed by ThrottlerModule in AppModule.
 *
 * Inject via: @Inject(rateLimitConfig.KEY) or configService.get('rateLimit')
 */

import { registerAs } from '@nestjs/config';

const rateLimitConfig = registerAs('rateLimit', () => ({
  /** General rate limit for all endpoints */
  general: {
    /** Time window in seconds */
    ttl: parseInt(process.env.RATE_LIMIT_TTL_SECONDS ?? '60', 10),
    /** Max requests allowed within the window */
    limit: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS ?? '100', 10),
  },
}));

export default rateLimitConfig;
