/**
 * @file cache-keys.constant.ts
 * @description Redis key pattern functions and TTL constants for the User Service.
 *
 * Key patterns use functions to ensure type-safe, consistent key construction.
 * The key prefix (`user:`) is applied by ioredis via the `keyPrefix` config option,
 * so these functions return the suffix only (e.g., `profile:123`).
 *
 * Note: The API Gateway also caches with the same full key pattern `user:profile:{id}`
 * (TTL 300s). Gateway cache is hit first (avoiding the HTTP call entirely);
 * User Service cache avoids the DB query on cache hit.
 */

interface UserSearchParams {
  page?: number;
  limit?: number;
  sort?: string;
  order?: string;
  q?: string;
  status?: string;
}
/** Redis key suffix functions — prefix `user:` is added by ioredis keyPrefix config */
export const CacheKeys = {
  USER_PROFILE: (id: string): string => `profile:${id}`,

  /**
   * Search results cache key suffix.
   * Full key in Redis: `user:search:limit=20:order=DESC:page=1:q=bob:...`
   *
   * Keys are sorted alphabetically and undefined values are dropped,
   * so the same params always produce the same key regardless of object
   * property order.
   *
   * @param params - The search parameters passed to the list endpoint
   */
  USER_SEARCH: (params: UserSearchParams): string => {
    const defined = Object.entries(params) // Step 1: get [key, value] pairs
      .filter(([, value]) => value !== undefined) // Step 2: drop undefined
      .sort(([a], [b]) => a.localeCompare(b)) // Step 3: sort alphabetically by key
      .map(([key, value]) => `${key}=${value}`) // Step 4: format as key=value
      .join(':'); // Step 5: join with :

    return `search:${defined}`;
  },
} as const;

/** Cache TTL constants in seconds */
export const CacheTTL = {
  /** User profile cache TTL — 300 seconds (5 minutes) */
  USER_PROFILE: 300,

  /** Search results TTL — 60 seconds (shorter because lists go stale faster) */
  USER_SEARCH: 60,
} as const;
