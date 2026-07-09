/**
 * @file redis.mock.ts
 * @description Mock RedisClient for unit/integration tests. Uses an in-memory Map
 * to simulate SET/GET/DEL with TTL support and fail-open testing.
 */

interface StoredValue {
  value: string;
  expiresAt?: number;
}

export class MockRedisClient {
  private store = new Map<string, StoredValue>();
  private connected = true;

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (!this.connected) return; // fail-open
    const entry: StoredValue = { value };
    if (ttlSeconds) {
      entry.expiresAt = Date.now() + ttlSeconds * 1000;
    }
    this.store.set(key, entry);
  }

  async get(key: string): Promise<string | null> {
    if (!this.connected) return null; // fail-open
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async del(key: string): Promise<void> {
    if (!this.connected) return; // fail-open
    this.store.delete(key);
  }

  async ping(): Promise<boolean> {
    return this.connected;
  }

  getClient(): null {
    return null;
  }

  // ── Test helpers ──────────────────────────────────────────────────────────

  reset(): void {
    this.store.clear();
    this.connected = true;
  }

  setConnected(connected: boolean): void {
    this.connected = connected;
  }

  getStore(): Map<string, StoredValue> {
    return this.store;
  }

  hasKey(key: string): boolean {
    return this.store.has(key);
  }
}
