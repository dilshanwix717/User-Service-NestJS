/**
 * @file pagination.interface.ts
 * @description Generic paginated result wrapper for list endpoints.
 */

export interface PaginatedResult<T> {
  /** Array of items for the current page */
  items: T[];

  /** Total number of items across all pages */
  total: number;

  /** Current page number (1-indexed) */
  page: number;

  /** Number of items per page */
  limit: number;

  /** Total number of pages */
  totalPages: number;
}
