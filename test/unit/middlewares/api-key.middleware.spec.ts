/**
 * @file api-key.middleware.spec.ts
 * @description Unit tests for ApiKeyMiddleware — validates X-Internal-API-Key header.
 */

import { ConfigService } from '@nestjs/config';
import { ApiKeyMiddleware } from '../../../src/middlewares/api-key.middleware';
import { Request, Response, NextFunction } from 'express';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('ApiKeyMiddleware', () => {
  const MOCK_API_KEY = 'test-internal-api-key-secret';
  let middleware: ApiKeyMiddleware;
  let mockJson: jest.Mock;
  let mockStatus: jest.Mock;
  let mockNext: jest.Mock;
  let mockRes: Partial<Response>;

  const createReq = (headers: Record<string, string> = {}): Partial<Request> => ({
    headers,
    path: '/test',
    method: 'GET',
    ip: '127.0.0.1',
  } as any);

  beforeEach(() => {
    const configService = {
      get: jest.fn().mockReturnValue(MOCK_API_KEY),
    } as unknown as ConfigService;

    middleware = new ApiKeyMiddleware(configService);

    mockJson = jest.fn();
    mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    mockNext = jest.fn();
    mockRes = { status: mockStatus } as any;
  });

  describe('valid API key', () => {
    it('should call next() when the correct API key is provided', () => {
      middleware.use(
        createReq({ 'x-internal-api-key': MOCK_API_KEY }) as Request,
        mockRes as Response,
        mockNext as NextFunction,
      );

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockStatus).not.toHaveBeenCalled();
    });
  });

  describe('missing API key', () => {
    it('should respond with 401 when X-Internal-API-Key header is absent', () => {
      middleware.use(
        createReq({}) as Request,
        mockRes as Response,
        mockNext as NextFunction,
      );

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockStatus).toHaveBeenCalledWith(401);
      expect(mockJson).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    });
  });

  describe('invalid API key', () => {
    it('should respond with 401 when an incorrect API key is provided', () => {
      middleware.use(
        createReq({ 'x-internal-api-key': 'wrong-key-value' }) as Request,
        mockRes as Response,
        mockNext as NextFunction,
      );

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockStatus).toHaveBeenCalledWith(401);
    });

    it('should respond with 401 when key length differs (not just content)', () => {
      middleware.use(
        createReq({ 'x-internal-api-key': 'short' }) as Request,
        mockRes as Response,
        mockNext as NextFunction,
      );

      expect(mockStatus).toHaveBeenCalledWith(401);
    });
  });
});
