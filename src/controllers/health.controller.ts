/**
 * @file health.controller.ts
 * @description Liveness and readiness probe endpoints.
 *
 * All endpoints decorated with @PublicInternal() — bypass InternalApiKeyGuard.
 * Used by Docker HEALTHCHECK and Kubernetes probes.
 */

import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { HealthService } from '../services/health.service';
import { PublicInternal } from '../decorators/public-internal.decorator';
import { HealthCheckResult } from '../interfaces/health-check.interface';

@ApiTags('health')
@PublicInternal()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Full health status including all dependencies' })
  @ApiResponse({ status: 200, description: 'Service health status' })
  async check(): Promise<HealthCheckResult> {
    return this.healthService.checkReadiness();
  }

  @Get('live')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Liveness probe — returns 200 if process is running' })
  @ApiResponse({ status: 200, description: 'Service is alive' })
  live(): { status: string } {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe — checks all dependency connectivity' })
  @ApiResponse({ status: 200, description: 'Service is ready' })
  @ApiResponse({ status: 503, description: 'One or more dependencies are unhealthy' })
  async ready(): Promise<HealthCheckResult> {
    return this.healthService.checkReadiness();
  }
}
