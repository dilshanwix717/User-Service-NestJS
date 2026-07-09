/**
 * @file health-check.interface.ts
 * @description TypeScript type contracts for health check responses.
 */

export type HealthStatus = 'healthy' | 'unhealthy' | 'degraded';

export interface DependencyHealth {
  /** Name of the dependency (e.g., 'postgres', 'redis', 'rabbitmq') */
  name: string;

  /** Health status of the dependency */
  status: HealthStatus;

  /** Optional message with additional detail */
  message?: string;

  /** Response time in milliseconds (for connectivity checks) */
  responseTimeMs?: number;
}

export interface HealthCheckResult {
  /** Overall service health status */
  status: HealthStatus;

  /** Individual dependency health statuses */
  dependencies: DependencyHealth[];

  /** ISO 8601 timestamp of the check */
  timestamp: string;
}
