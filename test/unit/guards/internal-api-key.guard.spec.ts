/**
 * @file internal-api-key.guard.spec.ts
 * @description Unit tests for InternalApiKeyGuard — validates X-Internal-API-Key
 *   header, supports @PublicInternal() bypass, and uses constant-time comparison.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { InternalApiKeyGuard } from '../../../src/guards/internal-api-key.guard';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('InternalApiKeyGuard', () => {
  let guard: InternalApiKeyGuard;
  let reflector: jest.Mocked<Reflector>;

  const MOCK_API_KEY = 'test-internal-api-key-secret';

  const createContext = (headers: Record<string, string> = {}): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ headers, path: '/test', method: 'GET' }),
      }),
      getHandler: () => jest.fn(),
      getClass: () => jest.fn(),
    } as unknown as ExecutionContext);

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InternalApiKeyGuard,
        { provide: Reflector, useValue: { getAllAndOverride: jest.fn() } },
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue(MOCK_API_KEY) } },
      ],
    }).compile();

    guard = module.get(InternalApiKeyGuard);
    reflector = module.get(Reflector);
    jest.clearAllMocks();
  });

  describe('valid API key', () => {
    it('should allow request with correct API key', () => {
      reflector.getAllAndOverride.mockReturnValue(false);

      expect(
        guard.canActivate(createContext({ 'x-internal-api-key': MOCK_API_KEY })),
      ).toBe(true);
    });
  });

  describe('missing API key', () => {
    it('should throw UnauthorizedException when header is absent', () => {
      reflector.getAllAndOverride.mockReturnValue(false);

      expect(() => guard.canActivate(createContext({}))).toThrow(UnauthorizedException);
    });
  });

  describe('invalid API key', () => {
    it('should throw UnauthorizedException for wrong key', () => {
      reflector.getAllAndOverride.mockReturnValue(false);

      expect(() =>
        guard.canActivate(createContext({ 'x-internal-api-key': 'wrong-key' })),
      ).toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException when key length differs', () => {
      reflector.getAllAndOverride.mockReturnValue(false);

      expect(() =>
        guard.canActivate(createContext({ 'x-internal-api-key': 'short' })),
      ).toThrow(UnauthorizedException);
    });
  });

  describe('@PublicInternal() bypass', () => {
    it('should allow request without API key when endpoint is @PublicInternal()', () => {
      reflector.getAllAndOverride.mockReturnValue(true);

      expect(guard.canActivate(createContext({}))).toBe(true);
    });
  });
});
