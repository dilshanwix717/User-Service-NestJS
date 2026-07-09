/**
 * @file main.ts
 * @description Application entry point for the User Service. Bootstraps the NestJS
 * application with global configuration including security headers, compression,
 * CORS, Swagger documentation, and graceful shutdown.
 *
 * Startup sequence:
 * 1. Initialize OpenTelemetry tracing (BEFORE NestJS bootstrap)
 * 2. Create NestJS application from AppModule
 * 3. Apply Helmet for secure HTTP headers
 * 4. Apply compression for response size reduction
 * 5. Enable CORS
 * 6. Configure Swagger documentation at /api-docs (non-production only)
 * 7. Enable graceful shutdown hooks
 * 8. Start listening on configured port
 */

import { setupTracing } from './tracing/tracing.setup';

// Tracing MUST be initialized before any NestJS imports
// so OpenTelemetry can instrument all loaded modules
setupTracing();

import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import * as compression from 'compression';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { setupSwagger } from './config/swagger.config';
import { logger } from './utils/logger.util';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log', 'debug', 'verbose'],
  });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('app.port', 3002);
  const nodeEnv = configService.get<string>('app.nodeEnv', 'development');

  // 1. Helmet — secure HTTP headers
  app.use(helmet());

  // 2. Compression
  app.use(compression());

  // 3. CORS
  app.enableCors({
    origin: nodeEnv === 'production' ? false : true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Internal-API-Key',
      'X-Request-ID',
      'X-User-Id',
      'X-User-Roles',
    ],
  });

  // 4. Swagger (non-production only)
  if (nodeEnv !== 'production') {
    setupSwagger(app);
    logger.info('Swagger documentation available at /api-docs');
  }

  // 5. Graceful shutdown hooks
  app.enableShutdownHooks();

  // 6. Start server
  await app.listen(port);

  logger.info('User Service started successfully', {
    port,
    environment: nodeEnv,
    pid: process.pid,
  });
}

// Handle unhandled promise rejections globally
process.on('unhandledRejection', (reason: unknown) => {
  logger.error('Unhandled Promise Rejection', {
    error: reason instanceof Error ? reason.message : String(reason),
    stack: reason instanceof Error ? reason.stack : undefined,
  });
});

// Handle uncaught exceptions globally
process.on('uncaughtException', (error: Error) => {
  logger.error('Uncaught Exception', {
    error: error.message,
    stack: error.stack,
  });
  process.exit(1);
});

bootstrap();
