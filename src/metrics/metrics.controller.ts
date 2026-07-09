/**
 * @file metrics.controller.ts
 * @description Prometheus metrics scrape endpoint.
 *
 * @PublicInternal() — bypasses InternalApiKeyGuard so Prometheus can scrape freely.
 */

import { Controller, Get, Res } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Response } from 'express';
import { register } from 'prom-client';
import { PublicInternal } from '../decorators/public-internal.decorator';

@ApiTags('metrics')
@PublicInternal()
@Controller('metrics')
export class MetricsController {
  @Get()
  @ApiOperation({ summary: 'Prometheus metrics scrape endpoint' })
  @ApiResponse({ status: 200, description: 'Prometheus text format metrics' })
  async getMetrics(@Res() res: Response): Promise<void> {
    res.setHeader('Content-Type', register.contentType);
    res.end(await register.metrics());
  }
}
