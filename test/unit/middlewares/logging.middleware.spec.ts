/**
 * @file logging.middleware.spec.ts
 * @description Unit tests for LoggingMiddleware — trace ID propagation and request logging.
 */

import { LoggingMiddleware } from '../../../src/middlewares/logging.middleware';
import { Request, Response, NextFunction } from 'express';
import { EventEmitter } from 'events';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

jest.mock('../../../src/utils/trace-id.util', () => ({
  extractOrGenerateTraceId: jest.fn().mockReturnValue('generated-trace-id'),
  TRACE_ID_HEADER: 'x-request-id',
}));

import { logger } from '../../../src/utils/logger.util';
import { extractOrGenerateTraceId } from '../../../src/utils/trace-id.util';

describe('LoggingMiddleware', () => {
  let middleware: LoggingMiddleware;
  let mockNext: jest.Mock;
  let mockSetHeader: jest.Mock;
  let res: Partial<Response> & EventEmitter;

  const createReq = (traceHeader?: string): Partial<Request> => ({
    method: 'GET',
    originalUrl: '/users',
    path: '/users',
    ip: '127.0.0.1',
    get: jest.fn().mockReturnValue('Mozilla/5.0'),
    headers: traceHeader ? { 'x-request-id': traceHeader } : {},
  } as any);

  beforeEach(() => {
    middleware = new LoggingMiddleware();
    mockNext = jest.fn();
    mockSetHeader = jest.fn();

    res = Object.assign(new EventEmitter(), {
      setHeader: mockSetHeader,
      statusCode: 200,
    }) as any;

    jest.clearAllMocks();
    (extractOrGenerateTraceId as jest.Mock).mockReturnValue('generated-trace-id');
  });

  it('should call next()', () => {
    middleware.use(createReq() as Request, res as Response, mockNext as NextFunction);
    expect(mockNext).toHaveBeenCalledTimes(1);
  });

  it('should attach traceId to the request object', () => {
    const req = createReq() as any;
    middleware.use(req as Request, res as Response, mockNext as NextFunction);
    expect(req.traceId).toBe('generated-trace-id');
  });

  it('should set X-Request-ID response header', () => {
    middleware.use(createReq() as Request, res as Response, mockNext as NextFunction);
    expect(mockSetHeader).toHaveBeenCalledWith('x-request-id', 'generated-trace-id');
  });

  it('should log "Incoming request" with method, path, and traceId', () => {
    middleware.use(createReq() as Request, res as Response, mockNext as NextFunction);

    expect(logger.info).toHaveBeenCalledWith(
      'Incoming request',
      expect.objectContaining({
        method: 'GET',
        path: '/users',
        traceId: 'generated-trace-id',
      }),
    );
  });

  it('should log "Request completed" on response finish event', () => {
    middleware.use(createReq() as Request, res as Response, mockNext as NextFunction);

    jest.clearAllMocks();
    res.emit('finish');

    expect(logger.info).toHaveBeenCalledWith(
      'Request completed',
      expect.objectContaining({
        method: 'GET',
        statusCode: 200,
        traceId: 'generated-trace-id',
      }),
    );
  });
});
