/**
 * @file user-activity-log.repository.ts
 * @description Data access layer for user_activity_logs table.
 *
 * Append-only repository — no update or delete methods.
 * Uses the composition pattern (wraps @InjectRepository) — does NOT extend Repository.
 */

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserActivityLog } from '../entities/user-activity-log.entity';

export interface LogChangeOptions {
  userId: string;
  action: string;
  changes?: Record<string, { old: unknown; new: unknown }> | null;
  performedBy?: string | null;
  ipAddress?: string | null;
  traceId?: string | null;
}

@Injectable()
export class UserActivityLogRepository {
  constructor(
    @InjectRepository(UserActivityLog)
    private readonly repo: Repository<UserActivityLog>,
  ) {}

  /**
   * Append a new activity log entry.
   * This is the only write operation on this repository — the log is immutable.
   *
   * @param options - Log entry data
   */
  async logChange(options: LogChangeOptions): Promise<UserActivityLog> {
    const entry = this.repo.create({
      userId: options.userId,
      action: options.action,
      changes: options.changes ?? null,
      performedBy: options.performedBy ?? null,
      ipAddress: options.ipAddress ?? null,
      traceId: options.traceId ?? null,
    });
    return this.repo.save(entry);
  }

  /**
   * Find activity log entries for a specific user, ordered by most recent first.
   *
   * @param userId - User profile UUID
   * @param limit - Maximum number of entries to return
   */
  async findByUserId(userId: string, limit = 50): Promise<UserActivityLog[]> {
    return this.repo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }
}
