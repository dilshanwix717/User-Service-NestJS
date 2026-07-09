/**
 * @file admin-only.guard.ts
 * @description Route-level guard that restricts access to admin users only.
 *              Checks the X-User-Roles header set by the API Gateway after
 *              JWT validation. Must be used with @UseGuards(AdminOnlyGuard).
 * @module guards/admin-only
 */

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Request } from 'express';
import { logger } from '../utils/logger.util';
import { ErrorMessages, ErrorCodes } from '../constants/error-messages.constant';

/**
 * Guard that checks the X-User-Roles header for the 'admin' role.
 * Applied at the route level on AdminController endpoints.
 *
 * The API Gateway forwards X-User-Roles after JWT validation.
 * Format: comma-separated roles (e.g., 'admin,user').
 *
 * @class AdminOnlyGuard
 * @implements {CanActivate}
 */
@Injectable()
export class AdminOnlyGuard implements CanActivate {
  /**
   * Checks whether the incoming request has admin privileges.
   *
   * @param {ExecutionContext} context - NestJS execution context
   * @returns {boolean} True if the requester has the 'admin' role
   * @throws {ForbiddenException} If the 'admin' role is not present
   */
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const rolesHeader = request.headers['x-user-roles'] as string | undefined;

    if (!rolesHeader) {
      logger.warn('Admin route accessed without X-User-Roles header', {
        path: request.path,
        method: request.method,
        traceId: (request as any)['traceId'],
      });

      throw new ForbiddenException({
        message: ErrorMessages.INSUFFICIENT_PERMISSIONS,
        errorCode: ErrorCodes.INSUFFICIENT_PERMISSIONS,
      });
    }

    const roles = rolesHeader.split(',').map((r) => r.trim().toLowerCase());

    if (!roles.includes('admin')) {
      logger.warn('Admin route accessed by non-admin user', {
        path: request.path,
        method: request.method,
        roles,
        traceId: (request as any)['traceId'],
      });

      throw new ForbiddenException({
        message: ErrorMessages.INSUFFICIENT_PERMISSIONS,
        errorCode: ErrorCodes.INSUFFICIENT_PERMISSIONS,
      });
    }

    return true;
  }
}
