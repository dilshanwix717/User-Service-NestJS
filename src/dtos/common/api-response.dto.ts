import { ServiceResponse } from '../../interfaces/service-response.interface';

/**
 * Static helper for constructing ServiceResponse objects in services/controllers.
 * Provides typed factory methods for success and error responses.
 */
export class ApiResponseDto {
  static success<T>(data: T, message = 'Success'): ServiceResponse<T> {
    return { success: true, message, data };
  }

  static error(
    message: string,
    errorCode?: string,
    traceId?: string,
  ): ServiceResponse<null> {
    return { success: false, message, data: null, errorCode, traceId };
  }
}
