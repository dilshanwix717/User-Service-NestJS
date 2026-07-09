/**
 * @file user-activity-log.entity.ts
 * @description TypeORM entity for the user_activity_logs table.
 *
 * Append-only audit log. Records are never updated or soft-deleted.
 * Actions: PROFILE_CREATED, PROFILE_UPDATED, STATUS_CHANGED, PROFILE_DELETED
 */

import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { UserProfile } from './user-profile.entity';

@Entity('user_activity_logs')
@Index('IDX_activity_logs_user_id_created_at', ['userId', 'createdAt'])
@Index('IDX_activity_logs_action', ['action'])
export class UserActivityLog {
  /** Auto-generated UUID primary key */
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Reference to the user profile this log entry belongs to */
  @Column({ type: 'uuid', nullable: false, name: 'user_id' })
  userId: string;

  @ManyToOne(() => UserProfile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: UserProfile;

  /**
   * The action that was performed.
   * Values: PROFILE_CREATED, PROFILE_UPDATED, STATUS_CHANGED, PROFILE_DELETED
   */
  @Column({ type: 'varchar', length: 100, nullable: false })
  action: string;

  /**
   * JSON diff of changed fields.
   * Shape: `{ fieldName: { old: any, new: any } }`
   * Null for creation events where there's no previous state.
   */
  @Column({ type: 'jsonb', nullable: true })
  changes: Record<string, { old: unknown; new: unknown }> | null;

  /**
   * ID of the user or system that performed the action.
   * 'system' for automated operations (e.g. RabbitMQ consumer, cron job).
   */
  @Column({ type: 'varchar', length: 255, nullable: true, name: 'performed_by' })
  performedBy: string | null;

  /** IP address of the requester (from X-Forwarded-For or req.ip) */
  @Column({ type: 'varchar', length: 45, nullable: true, name: 'ip_address' })
  ipAddress: string | null;

  /** Distributed tracing correlation ID */
  @Column({ type: 'varchar', length: 36, nullable: true, name: 'trace_id' })
  traceId: string | null;

  /** Log entry creation timestamp — set automatically by TypeORM */
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
