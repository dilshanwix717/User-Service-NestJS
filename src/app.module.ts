/**
 * @file app.module.ts
 * @description Root module for the User Service. Imports and configures all feature
 * modules, database connections, and cross-cutting concerns.
 *
 * Architecture Role: Application Composition Root — wires together all layers.
 * Global providers are registered in the same order as Auth Service:
 *   APP_GUARD → APP_INTERCEPTOR × 3 → APP_FILTER × 2 → APP_PIPE
 *
 * Middleware chain: LoggingMiddleware → ApiKeyMiddleware → Guards → Interceptors
 */

import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD, APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { makeCounterProvider } from '@willsoto/nestjs-prometheus';

// Configuration
import { validate } from './config/env.validation';
import appConfig from './config/app.config';
import databaseConfig from './config/database.config';
import redisConfig from './config/redis.config';
import rabbitmqConfig from './config/rabbitmq.config';
import rateLimitConfig from './config/rate-limit.config';

// Entities
import { UserProfile } from './entities/user-profile.entity';
import { UserActivityLog } from './entities/user-activity-log.entity';

// Repositories
import { UserProfileRepository } from './repositories/user-profile.repository';
import { UserActivityLogRepository } from './repositories/user-activity-log.repository';

// Clients
import { RedisClient } from './clients/redis.client';
import { RabbitMQClient } from './clients/rabbitmq.client';

// Services
import { UserService } from './services/user.service';
import { AdminService } from './services/admin.service';
import { EventConsumerService } from './services/event-consumer.service';
import { EventPublisherService } from './services/event-publisher.service';
import { CacheService } from './services/cache.service';
import { HealthService } from './services/health.service';

// Controllers
import { UserController } from './controllers/user.controller';
import { AdminController } from './controllers/admin.controller';
import { HealthController } from './controllers/health.controller';

// Metrics
import { MetricsModule } from './metrics/metrics.module';

// Scheduled Jobs
import { SoftDeleteCleanupJob } from './jobs/soft-delete-cleanup.job';

// Cross-Cutting Concerns
import { ApiKeyMiddleware } from './middlewares/api-key.middleware';
import { LoggingMiddleware } from './middlewares/logging.middleware';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';
import { ResponseInterceptor } from './interceptors/response.interceptor';
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import { TimeoutInterceptor } from './interceptors/timeout.interceptor';
import { HttpExceptionFilter } from './filters/http-exception.filter';
import { TypeOrmExceptionFilter } from './filters/typeorm-exception.filter';
import { CustomValidationPipe } from './pipes/validation.pipe';

@Module({
  imports: [
    // ---------- Configuration ----------
    ConfigModule.forRoot({
      isGlobal: true,
      validate,
      load: [
        appConfig,
        databaseConfig,
        redisConfig,
        rabbitmqConfig,
        rateLimitConfig,
      ],
    }),

    // ---------- Database ----------
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('database.host'),
        port: configService.get<number>('database.port'),
        username: configService.get<string>('database.username'),
        password: configService.get<string>('database.password'),
        database: configService.get<string>('database.database'),
        ssl: configService.get<boolean>('database.ssl') ? { rejectUnauthorized: false } : false,
        entities: [UserProfile, UserActivityLog],
        // Use synchronize only in development — use migrations in production
        synchronize: configService.get<string>('app.nodeEnv') === 'development',
        extra: {
          min: configService.get<number>('database.poolMin', 2),
          max: configService.get<number>('database.poolMax', 10),
          idleTimeoutMillis: 30000,
        },
        logging: configService.get<string>('app.nodeEnv') === 'development'
          ? ['query', 'error']
          : ['error'],
      }),
    }),

    TypeOrmModule.forFeature([UserProfile, UserActivityLog]),

    // ---------- Scheduled Jobs ----------
    ScheduleModule.forRoot(),

    // ---------- Rate Limiting ----------
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ([{
        ttl: configService.get<number>('rateLimit.general.ttl', 60) * 1000,
        limit: configService.get<number>('rateLimit.general.limit', 100),
      }]),
    }),

    // ---------- Metrics ----------
    MetricsModule,
  ],

  controllers: [
    UserController,
    AdminController,
    HealthController,
  ],

  providers: [
    // Repositories
    UserProfileRepository,
    UserActivityLogRepository,

    // Integration Clients
    RedisClient,
    RabbitMQClient,

    // Services
    UserService,
    AdminService,
    EventConsumerService,
    EventPublisherService,
    CacheService,
    HealthService,

    // Scheduled Jobs
    SoftDeleteCleanupJob,

    // Prometheus custom counters
    makeCounterProvider({
      name: 'user_profiles_created_total',
      help: 'Total number of user profiles created',
    }),
    makeCounterProvider({
      name: 'user_profiles_updated_total',
      help: 'Total number of user profiles updated',
    }),
    makeCounterProvider({
      name: 'user_profiles_deleted_total',
      help: 'Total number of user profiles soft-deleted',
    }),

    // ── Global Guard (runs first) ───────────────────────────────────────────
    {
      provide: APP_GUARD,
      useClass: InternalApiKeyGuard,
    },

    // ── Global Interceptors (order matters) ────────────────────────────────
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TimeoutInterceptor,
    },

    // ── Global Exception Filters (most specific first) ─────────────────────
    {
      provide: APP_FILTER,
      useClass: TypeOrmExceptionFilter,
    },
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },

    // ── Global Validation Pipe ─────────────────────────────────────────────
    {
      provide: APP_PIPE,
      useClass: CustomValidationPipe,
    },
  ],
})
export class AppModule implements NestModule {
  /**
   * Configure middleware chain for all routes.
   * Execution order: LoggingMiddleware → ApiKeyMiddleware → Guards → Interceptors
   * Matches Auth Service's configure() method exactly.
   */
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(LoggingMiddleware)
      .forRoutes('*');
    consumer
      .apply(ApiKeyMiddleware)
      .exclude('health/(.*)', 'health', 'metrics')
      .forRoutes('*');
  }
}
