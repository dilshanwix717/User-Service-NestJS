/**
 * @file audit.decorator.ts
 * @description Custom NestJS decorator that marks controller methods for
 *              activity logging. The event type is stored as metadata and
 *              read by services to log the corresponding action.
 * @module decorators/audit
 */

import { SetMetadata } from '@nestjs/common';

/** Metadata key for the audit event type */
export const AUDIT_KEY = 'auditEvent';

/**
 * Marks a controller method for activity logging with the given event type.
 *
 * @param eventType - The activity log action (e.g., 'PROFILE_CREATED')
 *
 * @example
 * ```typescript
 * @Audit('PROFILE_CREATED')
 * @Post()
 * create(@Body() dto: CreateUserDto) { ... }
 * ```
 */
export const Audit = (eventType: string) => SetMetadata(AUDIT_KEY, eventType);
