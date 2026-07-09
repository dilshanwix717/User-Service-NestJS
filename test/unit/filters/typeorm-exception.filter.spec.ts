/**
 * @file typeorm-exception.filter.spec.ts
 * @description Unit tests for TypeOrmExceptionFilter — maps DB errors to HTTP responses.
 */

import { ArgumentsHost, HttpStatus } from '@nestjs/common';
import { QueryFailedError, EntityNotFoundError } from 'typeorm';
import { TypeOrmExceptionFilter } from '../../../src/filters/typeorm-exception.filter';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('TypeOrmExceptionFilter', () => {
  let filter: TypeOrmExceptionFilter;
  let mockJson: jest.Mock;
  let mockStatus: jest.Mock;

  const createHost = (traceId?: string): ArgumentsHost => {
    mockJson = jest.fn();
    mockStatus = jest.fn().mockReturnValue({ json: mockJson });

    return {
      switchToHttp: () => ({
        getRequest: () => ({ traceId, originalUrl: '/test', method: 'POST' }),
        getResponse: () => ({ status: mockStatus }),
      }),
    } as unknown as ArgumentsHost;
  };

  beforeEach(() => {
    filter = new TypeOrmExceptionFilter();
  });

  describe('QueryFailedError — unique constraint (23505)', () => {
    it('should respond with 409 Conflict', () => {
      const exception = new QueryFailedError('INSERT ...', [], new Error('duplicate key'));
      (exception as any).code = '23505';

      filter.catch(exception, createHost('trace-1'));

      expect(mockStatus).toHaveBeenCalledWith(HttpStatus.CONFLICT);
      expect(mockJson).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          errorCode: 'USER_ALREADY_EXISTS',
        }),
      );
    });
  });

  describe('EntityNotFoundError', () => {
    it('should respond with 404 Not Found', () => {
      const exception = new EntityNotFoundError('UserProfile', { id: 'abc' });

      filter.catch(exception, createHost('trace-2'));

      expect(mockStatus).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
      expect(mockJson).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          errorCode: 'USER_NOT_FOUND',
        }),
      );
    });
  });

  describe('Generic QueryFailedError (non-unique)', () => {
    it('should respond with 500 Internal Server Error', () => {
      const exception = new QueryFailedError('SELECT ...', [], new Error('db error'));
      (exception as any).code = '42P01'; // table does not exist

      filter.catch(exception, createHost('trace-3'));

      expect(mockStatus).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(mockJson).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          errorCode: 'INTERNAL_SERVER_ERROR',
        }),
      );
    });
  });

  describe('response envelope', () => {
    it('should include traceId, data: null, and timestamp', () => {
      const exception = new EntityNotFoundError('UserProfile', {});
      filter.catch(exception, createHost('tid-xyz'));

      const call = mockJson.mock.calls[0][0];
      expect(call.traceId).toBe('tid-xyz');
      expect(call.data).toBeNull();
      expect(call.timestamp).toBeDefined();
    });
  });
});
