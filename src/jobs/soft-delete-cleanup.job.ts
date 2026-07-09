/**
 * @file soft-delete-cleanup.job.ts
 * @description Cron job that permanently purges soft-deleted user profiles
 *              after the configured retention period (default: 90 days).
 *
 * Runs daily at 02:00 UTC to avoid peak traffic hours.
 * Logs the number of profiles purged for audit purposes.
 */

import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { UserProfileRepository } from '../repositories/user-profile.repository';
import { logger } from '../utils/logger.util';

@Injectable()
export class SoftDeleteCleanupJob {
  private readonly retentionDays: number;

  constructor(
    private readonly userProfileRepository: UserProfileRepository,
    private readonly configService: ConfigService,
  ) {
    this.retentionDays = this.configService.get<number>(
      'app.softDeleteRetentionDays',
      90,
    );
  }

  /**
   * Runs daily at 02:00 UTC.
   * Finds profiles soft-deleted more than `retentionDays` ago and permanently deletes them.
   */
  @Cron('0 2 * * *', { name: 'soft-delete-cleanup', timeZone: 'UTC' })
  async run(): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - this.retentionDays);

    logger.info('Soft-delete cleanup job started', {
      retentionDays: this.retentionDays,
      cutoffDate: cutoffDate.toISOString(),
    });

    try {
      const profilesToDelete =
        await this.userProfileRepository.findSoftDeletedBefore(cutoffDate);

      if (profilesToDelete.length === 0) {
        logger.info('Soft-delete cleanup: no profiles to purge');
        return;
      }

      const ids = profilesToDelete.map((p) => p.id);
      await this.userProfileRepository.hardDeleteByIds(ids);

      logger.info('Soft-delete cleanup completed', {
        purgedCount: ids.length,
        cutoffDate: cutoffDate.toISOString(),
      });
    } catch (error) {
      logger.error('Soft-delete cleanup job failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
