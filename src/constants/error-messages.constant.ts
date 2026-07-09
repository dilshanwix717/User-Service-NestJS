/**
 * @file error-messages.constant.ts
 * @description Centralized error messages and machine-readable error codes for the User Service.
 *
 * All user-facing and internal error strings are defined here to ensure consistency
 * across controllers, services, and exception filters. The `ErrorCodes` object provides
 * stable, machine-readable identifiers that consumers (e.g., API Gateway) can rely on
 * for programmatic error handling without coupling to human-readable text.
 */

export const ErrorMessages = {
  USER_NOT_FOUND: 'User not found',
  USER_ALREADY_EXISTS: 'A user profile with the given details already exists',
  USER_SUSPENDED: 'User account is suspended',
  VALIDATION_ERROR: 'Validation failed',
  API_KEY_MISSING: 'Missing internal API key',
  API_KEY_INVALID: 'Invalid internal API key',
  INSUFFICIENT_PERMISSIONS: 'Insufficient permissions',
  INTERNAL_SERVER_ERROR: 'An unexpected error occurred',
  SERVICE_UNAVAILABLE: 'Service temporarily unavailable',
} as const;

export const ErrorCodes = {
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  USER_ALREADY_EXISTS: 'USER_ALREADY_EXISTS',
  USER_SUSPENDED: 'USER_SUSPENDED',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  API_KEY_MISSING: 'USER_API_KEY_MISSING',
  API_KEY_INVALID: 'USER_API_KEY_INVALID',
  INSUFFICIENT_PERMISSIONS: 'USER_INSUFFICIENT_PERMISSIONS',
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
} as const;
