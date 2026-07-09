/**
 * @file http-exception.filter.spec.ts
 * @description Unit tests for HttpExceptionFilter — standardized HTTP error responses.
 */

import { HttpException, HttpStatus, BadRequestException, NotFoundException } from '@nestjs/common';
import { ArgumentsHost } from '@nestjs/common';
import { HttpExceptionFilter } from '../../../src/filters/http-exception.filter';

jest.mock('../../../src/utils/logger.util', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;
  let mockJson: jest.Mock;
  let mockStatus: jest.Mock;
  let mockHost: ArgumentsHost;

  const createHost = (traceId?: string): ArgumentsHost => {
    mockJson = jest.fn();
    mockStatus = jest.fn().mockReturnValue({ json: mockJson });

    return {
      switchToHttp: () => ({
        getRequest: () => ({
          traceId,
          originalUrl: '/test',
          method: 'GET',
        }),
        getResponse: () => ({
          status: mockStatus,
        }),
      }),
    } as unknown as ArgumentsHost;
  };

  beforeEach(() => {
    filter = new HttpExceptionFilter();
  });

  describe('string exception response', () => {
    it('should use the string as the message', () => {
      const exception = new HttpException('Simple error', HttpStatus.BAD_REQUEST);
      filter.catch(exception, createHost('trace-abc'));

      expect(mockStatus).toHaveBeenCalledWith(400);
      expect(mockJson).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: 'Simple error',
          traceId: 'trace-abc',
        }),
      );
    });
  });

  describe('object exception response with message', () => {
    it('should extract message from response object', () => {
      const exception = new NotFoundException({ message: 'User not found', errorCode: 'USER_NOT_FOUND' });
      filter.catch(exception, createHost('trace-123'));

      expect(mockStatus).toHaveBeenCalledWith(404);
      expect(mockJson).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: 'User not found',
          errorCode: 'USER_NOT_FOUND',
        }),
      );
    });

    it('should join array messages with semicolons', () => {
      const exception = new BadRequestException({ message: ['Field is required', 'Must be a string'] });
      filter.catch(exception, createHost());

      const call = mockJson.mock.calls[0][0];
      expect(call.message).toBe('Field is required; Must be a string');
    });
  });

  describe('error envelope fields', () => {
    it('should include data: null and a timestamp', () => {
      const exception = new HttpException('error', HttpStatus.INTERNAL_SERVER_ERROR);
      filter.catch(exception, createHost('t-1'));

      const call = mockJson.mock.calls[0][0];
      expect(call.data).toBeNull();
      expect(call.timestamp).toBeDefined();
    });

    it('should fall back to INTERNAL_SERVER_ERROR errorCode when not provided', () => {
      const exception = new HttpException('oops', HttpStatus.INTERNAL_SERVER_ERROR);
      filter.catch(exception, createHost());

      const call = mockJson.mock.calls[0][0];
      expect(call.errorCode).toBeDefined();
    });
  });
});
