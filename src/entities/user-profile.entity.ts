/**
 * @file user-profile.entity.ts
 * @description TypeORM entity for the user_profiles table.
 *
 * Key design decisions:
 * - `id` uses @PrimaryColumn (NOT @PrimaryGeneratedColumn) — the UUID value is
 *   set from the Auth Service's credential ID at creation time
 * - `status` uses VARCHAR(20) with lowercase values ('active', 'suspended', 'deleted')
 *   because the API Gateway sends `status: 'active'` (lowercase). PostgreSQL enum
 *   types are avoided to prevent migration pain when adding new statuses.
 * - No speculative columns — only fields present in the Gateway's UserProfile contract
 */

import { Entity, Column, PrimaryColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('user_profiles')
@Index('IDX_user_profiles_email', ['email'], { unique: true })
@Index('IDX_user_profiles_status', ['status'])
@Index('IDX_user_profiles_created_at', ['createdAt'])
export class UserProfile {
  /**
   * User profile ID — NOT auto-generated.
   * Set to the Auth Service credential ID to maintain 1:1 relationship
   * across service boundaries without cross-database foreign keys.
   */
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  /** User's email address — denormalized from Auth Service for query convenience */
  @Column({ type: 'varchar', length: 255, unique: true, nullable: false })
  email: string;

  /** User's first name */
  @Column({ type: 'varchar', length: 100, nullable: false, name: 'first_name' })
  firstName: string;

  /** User's last name */
  @Column({ type: 'varchar', length: 100, nullable: false, name: 'last_name' })
  lastName: string;

  /** User's phone number */
  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  /** User's address */
  @Column({ type: 'varchar', length: 500, nullable: true })
  address: string | null;

  /**Users Date of Birth */
  @Column({ type: 'date', nullable: true, name: 'date_of_birth' })
  dateOfBirth: string | null;

  /**
   * Account status — stored as lowercase string.
   * Values: 'active', 'suspended', 'deleted'
   */
  @Column({ type: 'varchar', length: 20, nullable: false, default: 'active' })
  status: string;

  /** Soft delete timestamp — null if not deleted */
  @Column({ type: 'timestamp', nullable: true, name: 'deleted_at' })
  deletedAt: Date | null;

  /** Profile creation timestamp — set automatically by TypeORM */
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  /** Profile last update timestamp — auto-updated by TypeORM on every save */
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
