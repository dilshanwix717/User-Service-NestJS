/**
 * @file rabbitmq-events.constant.ts
 * @description RabbitMQ exchange names, routing keys, and queue names for the User Service.
 *
 * Inbound: User Service consumes from Auth Service's `auth.events` exchange.
 * Outbound: User Service publishes to its own `user.events` exchange.
 */

/** Exchange this service publishes outbound user domain events to */
export const USER_EVENTS_EXCHANGE = 'user.events';

/** Exchange the Auth Service publishes to — User Service consumes from here */
export const AUTH_EVENTS_EXCHANGE = 'auth.events';

/** Queue names */
export const Queues = {
  /** Main queue for consuming auth service events */
  AUTH_EVENTS: 'user-service.auth-events',
  /** Dead letter queue for failed auth events */
  AUTH_EVENTS_DLQ: 'user-service.auth-events.dlq',
} as const;

/** Routing keys for inbound events (from Auth Service) */
export const InboundRoutingKeys = {
  USER_ACCOUNT_CREATED: 'user.account.created',
  ACCOUNT_BANNED: 'account.banned',
} as const;

/** Routing keys for outbound events (published by User Service) */
export const OutboundRoutingKeys = {
  USER_PROFILE_CREATED: 'user.profile.created',
  USER_PROFILE_UPDATED: 'user.profile.updated',
  USER_PROFILE_DELETED: 'user.profile.deleted',
  USER_STATUS_CHANGED: 'user.status.changed',
  USER_DOB_UPDATED: 'user.profile.dob_updated',
} as const;

/** Binding patterns for the auth events queue */
export const AUTH_EVENT_BINDING_PATTERNS = ['user.account.*', 'account.banned'] as const;
