/**
 * @file logging.interceptor.spec.ts
 * @description Unit tests for LoggingInterceptor — logs request entry and completion.
 */

import { ExecutionContext, CallHandler } from '@nestjs/common';
import { LoggingInterceptor } from '../../../src/interceptors/logging.interceptor';
import { of, throwError } from 'rxjs';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { logger } from '../../../src/utils/logger.util';

describe('LoggingInterceptor', () => {
  let interceptor: LoggingInterceptor;

  const createContext = (traceId = 'trace-log'): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'GET',
          originalUrl: '/users/123',
          traceId,
        }),
        getResponse: () => ({ statusCode: 200 }),
      }),
    } as unknown as ExecutionContext);

  const createHandler = (data: any = {}): CallHandler => ({
    handle: () => of(data),
  });

  const createErrorHandler = (error: Error): CallHandler => ({
    handle: () => throwError(() => error),
  });

  beforeEach(() => {
    interceptor = new LoggingInterceptor();
    jest.clearAllMocks();
  });

  it('should log "Request started" when the request begins', (done) => {
    interceptor.intercept(createContext(), createHandler()).subscribe({
      complete: () => {
        expect(logger.info).toHaveBeenCalledWith('Request started', expect.objectContaining({
          method: 'GET',
          url: '/users/123',
          traceId: 'trace-log',
        }));
        done();
      },
    });
  });

  it('should log "Request completed" on success', (done) => {
    interceptor.intercept(createContext(), createHandler()).subscribe({
      complete: () => {
        expect(logger.info).toHaveBeenCalledWith('Request completed', expect.objectContaining({
          method: 'GET',
          url: '/users/123',
          statusCode: 200,
        }));
        done();
      },
    });
  });

  it('should log "Request failed" on error', (done) => {
    const error = new Error('Something went wrong');
    (error as any).status = 500;

    interceptor.intercept(createContext(), createErrorHandler(error)).subscribe({
      error: () => {
        expect(logger.error).toHaveBeenCalledWith('Request failed', expect.objectContaining({
          method: 'GET',
          url: '/users/123',
          statusCode: 500,
        }));
        done();
      },
    });
  });

  it('should pass through the original response data unchanged', (done) => {
    const data = { id: '1', email: 'test@example.com' };

    interceptor.intercept(createContext(), createHandler(data)).subscribe({
      next: (result) => {
        expect(result).toBe(data);
        done();
      },
    });
  });
});
