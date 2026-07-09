/**
 * @file timeout.interceptor.ts
 * @description NestJS interceptor that enforces a per-request timeout
 *              using the rxjs timeout operator. Prevents long-running
 *              requests from consuming resources indefinitely.
 * @module interceptors/timeout
 */

import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  RequestTimeoutException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Observable, throwError, TimeoutError } from 'rxjs';
import { timeout, catchError } from 'rxjs/operators';
import { logger } from '../utils/logger.util';
import { Request } from 'express';

/**
 * Interceptor that enforces a configurable timeout on each request.
 * If a request exceeds the configured timeout duration, it throws
 * a RequestTimeoutException (HTTP 408).
 *
 * @class TimeoutInterceptor
 * @implements {NestInterceptor}
 */
@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  private readonly timeoutMs: number;

  constructor(private readonly configService: ConfigService) {
    this.timeoutMs = this.configService.get<number>(
      'app.requestTimeoutMs',
      30000,
    );
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest<Request>();

    return next.handle().pipe(
      timeout(this.timeoutMs),
      catchError((err) => {
        if (err instanceof TimeoutError) {
          logger.warn('Request timed out', {
            method: request.method,
            url: request.originalUrl,
            timeoutMs: this.timeoutMs,
            traceId: (request as any)['traceId'],
          });

          return throwError(
            () =>
              new RequestTimeoutException(
                `Request timed out after ${this.timeoutMs}ms`,
              ),
          );
        }

        return throwError(() => err);
      }),
    );
  }
}
