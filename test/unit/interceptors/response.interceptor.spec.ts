/**
 * @file response.interceptor.spec.ts
 * @description Unit tests for ResponseInterceptor — wraps responses in ServiceResponse envelope.
 */

import { ExecutionContext, CallHandler } from '@nestjs/common';
import { ResponseInterceptor } from '../../../src/interceptors/response.interceptor';
import { of } from 'rxjs';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('ResponseInterceptor', () => {
  let interceptor: ResponseInterceptor<unknown>;

  const createContext = (traceId = 'trace-resp'): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ traceId }),
      }),
    } as unknown as ExecutionContext);

  const createHandler = (data: any): CallHandler => ({
    handle: () => of(data),
  });

  beforeEach(() => {
    interceptor = new ResponseInterceptor();
  });

  it('should wrap data in ServiceResponse envelope with success: true', (done) => {
    const data = { id: '1', email: 'test@example.com' };

    interceptor.intercept(createContext(), createHandler(data)).subscribe({
      next: (result) => {
        expect(result).toEqual(
          expect.objectContaining({
            success: true,
            message: 'Success',
            data,
            traceId: 'trace-resp',
          }),
        );
        done();
      },
    });
  });

  it('should set data to null when the handler returns null', (done) => {
    interceptor.intercept(createContext(), createHandler(null)).subscribe({
      next: (result) => {
        expect(result.data).toBeNull();
        done();
      },
    });
  });

  it('should set data to null when the handler returns undefined', (done) => {
    interceptor.intercept(createContext(), createHandler(undefined)).subscribe({
      next: (result) => {
        expect(result.data).toBeNull();
        done();
      },
    });
  });

  it('should include a timestamp in the response', (done) => {
    interceptor.intercept(createContext(), createHandler({})).subscribe({
      next: (result) => {
        expect(result.timestamp).toBeDefined();
        expect(() => new Date(result.timestamp as string)).not.toThrow();
        done();
      },
    });
  });

  it('should attach the correct traceId from the request', (done) => {
    interceptor.intercept(createContext('custom-trace'), createHandler({})).subscribe({
      next: (result) => {
        expect(result.traceId).toBe('custom-trace');
        done();
      },
    });
  });
});
