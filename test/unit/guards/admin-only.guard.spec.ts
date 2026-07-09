/**
 * @file admin-only.guard.spec.ts
 * @description Unit tests for AdminOnlyGuard — checks X-User-Roles header for 'admin' role.
 */

import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { AdminOnlyGuard } from '../../../src/guards/admin-only.guard';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('AdminOnlyGuard', () => {
  let guard: AdminOnlyGuard;

  const createContext = (headers: Record<string, string> = {}): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ headers, path: '/v1/admin/users', method: 'GET' }),
      }),
    } as unknown as ExecutionContext);

  beforeEach(() => {
    guard = new AdminOnlyGuard();
  });

  describe('with admin role', () => {
    it('should return true when X-User-Roles contains "admin"', () => {
      expect(guard.canActivate(createContext({ 'x-user-roles': 'admin' }))).toBe(true);
    });

    it('should return true for comma-separated roles including admin', () => {
      expect(guard.canActivate(createContext({ 'x-user-roles': 'user,admin,moderator' }))).toBe(true);
    });

    it('should be case-insensitive for role matching', () => {
      expect(guard.canActivate(createContext({ 'x-user-roles': 'ADMIN' }))).toBe(true);
    });
  });

  describe('without admin role', () => {
    it('should throw ForbiddenException when X-User-Roles header is missing', () => {
      expect(() => guard.canActivate(createContext({}))).toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when roles do not include admin', () => {
      expect(() =>
        guard.canActivate(createContext({ 'x-user-roles': 'user,moderator' })),
      ).toThrow(ForbiddenException);
    });

    it('should include error code in ForbiddenException', () => {
      try {
        guard.canActivate(createContext({}));
        fail('Expected ForbiddenException to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ForbiddenException);
        const response = (err as ForbiddenException).getResponse() as any;
        expect(response.errorCode).toBeDefined();
      }
    });
  });
});
