/**
 * @file repositories.mock.ts
 * @description In-memory mock implementations of UserProfileRepository and
 * UserActivityLogRepository for use in unit and integration tests.
 */

import { UserProfile } from '../../src/entities/user-profile.entity';
import { UserActivityLog } from '../../src/entities/user-activity-log.entity';
import {
  LogChangeOptions,
} from '../../src/repositories/user-activity-log.repository';
import { SearchUsersOptions } from '../../src/repositories/user-profile.repository';

let idCounter = 0;

// ─── UserProfileRepository mock ───────────────────────────────────────────────

export class MockUserProfileRepository {
  private store = new Map<string, UserProfile>();

  async findById(id: string): Promise<UserProfile | null> {
    return this.store.get(id) ?? null;
  }

  async findByEmail(email: string): Promise<UserProfile | null> {
    for (const p of this.store.values()) {
      if (p.email === email) return p;
    }
    return null;
  }

  async create(data: Partial<UserProfile>): Promise<UserProfile> {
    // Simulate unique email constraint
    if (data.email) {
      const existing = await this.findByEmail(data.email);
      if (existing) {
        const err = new Error('duplicate key value violates unique constraint');
        (err as any).code = '23505';
        throw err;
      }
    }
    const profile = {
      ...data,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as UserProfile;
    this.store.set(profile.id, profile);
    return profile;
  }

  async upsert(data: Partial<UserProfile>): Promise<UserProfile> {
    const existing = this.store.get(data.id!);
    if (existing) return existing; // no-op on duplicate
    return this.create(data);
  }

  async update(id: string, data: Partial<UserProfile>): Promise<UserProfile | null> {
    const existing = this.store.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...data, updatedAt: new Date() } as UserProfile;
    this.store.set(id, updated);
    return updated;
  }

  async softDelete(id: string): Promise<void> {
    const existing = this.store.get(id);
    if (existing) {
      this.store.set(id, {
        ...existing,
        status: 'deleted',
        deletedAt: new Date(),
        updatedAt: new Date(),
      });
    }
  }

  async search(options: SearchUsersOptions): Promise<[UserProfile[], number]> {
    const { page, limit, search, status } = options;
    let items = Array.from(this.store.values()).filter(
      (p) => p.deletedAt === null || p.deletedAt === undefined,
    );
    if (status) items = items.filter((p) => p.status === status);
    if (search) {
      const s = search.toLowerCase();
      items = items.filter(
        (p) =>
          p.email.includes(s) ||
          p.firstName.toLowerCase().includes(s) ||
          p.lastName.toLowerCase().includes(s),
      );
    }
    const total = items.length;
    const skip = (page - 1) * limit;
    return [items.slice(skip, skip + limit), total];
  }

  async findSoftDeletedBefore(before: Date): Promise<UserProfile[]> {
    return Array.from(this.store.values()).filter(
      (p) => p.deletedAt !== null && p.deletedAt !== undefined && p.deletedAt < before,
    );
  }

  async hardDeleteByIds(ids: string[]): Promise<void> {
    ids.forEach((id) => this.store.delete(id));
  }

  async bulkUpdateStatus(
    ids: string[],
    status: string,
    deletedAt?: Date,
  ): Promise<number> {
    let count = 0;
    for (const id of ids) {
      const p = this.store.get(id);
      if (p) {
        this.store.set(id, {
          ...p,
          status,
          ...(deletedAt ? { deletedAt } : {}),
          updatedAt: new Date(),
        });
        count++;
      }
    }
    return count;
  }

  /** Reset store between tests */
  reset(): void {
    this.store.clear();
    idCounter = 0;
  }

  /** Seed a profile directly for test setup */
  seed(profile: UserProfile): void {
    this.store.set(profile.id, profile);
  }

  /** Get all stored profiles */
  getAll(): UserProfile[] {
    return Array.from(this.store.values());
  }
}

// ─── UserActivityLogRepository mock ───────────────────────────────────────────

export class MockUserActivityLogRepository {
  private logs: UserActivityLog[] = [];

  async logChange(options: LogChangeOptions): Promise<UserActivityLog> {
    idCounter++;
    const entry = {
      id: `mock-log-${idCounter}`,
      userId: options.userId,
      action: options.action,
      changes: options.changes ?? null,
      performedBy: options.performedBy ?? null,
      ipAddress: options.ipAddress ?? null,
      traceId: options.traceId ?? null,
      createdAt: new Date(),
    } as UserActivityLog;
    this.logs.push(entry);
    return entry;
  }

  async findByUserId(userId: string, limit = 50): Promise<UserActivityLog[]> {
    return this.logs
      .filter((l) => l.userId === userId)
      .slice(-limit)
      .reverse();
  }

  /** Reset between tests */
  reset(): void {
    this.logs = [];
    idCounter = 0;
  }

  /** Get all logs */
  getAll(): UserActivityLog[] {
    return [...this.logs];
  }

  /** Get logs by action type */
  getByAction(action: string): UserActivityLog[] {
    return this.logs.filter((l) => l.action === action);
  }
}

// ─── Factory helpers ───────────────────────────────────────────────────────────

export function buildUserProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'user-uuid-1',
    email: 'test@example.com',
    firstName: 'John',
    lastName: 'Doe',
    phone: null,
    address: null,
    status: 'active',
    deletedAt: null,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    ...overrides,
  } as UserProfile;
}
