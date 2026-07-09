/**
 * @file timeout.interceptor.spec.ts
 * @description Unit tests for TimeoutInterceptor — enforces per-request timeout.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionContext, CallHandler, RequestTimeoutException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TimeoutInterceptor } from '../../../src/interceptors/timeout.interceptor';
import { of, delay } from 'rxjs';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('TimeoutInterceptor', () => {
  let interceptor: TimeoutInterceptor;

  const createContext = (): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'GET',
          originalUrl: '/users',
          traceId: 'trace-timeout',
        }),
      }),
    } as unknown as ExecutionContext);

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TimeoutInterceptor,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue(100), // 100ms timeout for tests
          },
        },
      ],
    }).compile();

    interceptor = module.get(TimeoutInterceptor);
  });

  it('should pass through when response arrives within timeout', (done) => {
    const data = { id: '1' };
    const handler: CallHandler = { handle: () => of(data) };

    interceptor.intercept(createContext(), handler).subscribe({
      next: (result) => {
        expect(result).toBe(data);
        done();
      },
    });
  });

  it('should throw RequestTimeoutException when handler exceeds timeout', (done) => {
    const handler: CallHandler = { handle: () => of({}).pipe(delay(200)) }; // 200ms > 100ms timeout

    interceptor.intercept(createContext(), handler).subscribe({
      error: (err) => {
        expect(err).toBeInstanceOf(RequestTimeoutException);
        done();
      },
    });
  }, 1000);

  it('should re-throw non-timeout errors unchanged', (done) => {
    const customError = new Error('Custom service error');
    const handler: CallHandler = {
      handle: () =>
        new (require('rxjs').Observable)((observer: any) => {
          observer.error(customError);
        }),
    };

    interceptor.intercept(createContext(), handler).subscribe({
      error: (err) => {
        expect(err).toBe(customError);
        done();
      },
    });
  });
});
