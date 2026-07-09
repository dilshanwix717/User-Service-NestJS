/**
 * @file user-status.constant.ts
 * @description User account status constants for the User Service.
 *
 * Stored as lowercase strings (not a PostgreSQL enum) because the API Gateway's
 * SignupOrchestratorService sends `status: 'active'` (lowercase). Using VARCHAR
 * avoids migration pain when adding new statuses.
 */

export const UserStatus = {
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  DELETED: 'deleted',
} as const;

export type UserStatusType = (typeof UserStatus)[keyof typeof UserStatus];
