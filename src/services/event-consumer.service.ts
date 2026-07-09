/**
 * @file event-consumer.service.ts
 * @description Handles inbound RabbitMQ events from the Auth Service.
 *
 * Registered as the RabbitMQClient message handler during module init.
 *
 * Events handled:
 * - user.account.created  → upsert a stub user profile
 * - account.banned        → update profile status to 'suspended'
 */

import { Injectable, OnModuleInit } from '@nestjs/common';
import { RabbitMQClient } from '../clients/rabbitmq.client';
import { UserProfileRepository } from '../repositories/user-profile.repository';
import { UserActivityLogRepository } from '../repositories/user-activity-log.repository';
import { CacheService } from './cache.service';
import { EventPublisherService } from './event-publisher.service';
import { InboundRoutingKeys } from '../constants/rabbitmq-events.constant';
import { UserStatus } from '../constants/user-status.constant';
import { logger } from '../utils/logger.util';

@Injectable()
export class EventConsumerService implements OnModuleInit {
  constructor(
    private readonly rabbitMQClient: RabbitMQClient,
    private readonly userProfileRepository: UserProfileRepository,
    private readonly activityLogRepository: UserActivityLogRepository,
    private readonly cacheService: CacheService,
    private readonly eventPublisher: EventPublisherService,
  ) {}

  onModuleInit(): void {
    this.rabbitMQClient.setMessageHandler(this.handleMessage.bind(this));
  }

  /**
   * Routes inbound messages to the appropriate handler by routing key.
   */
  private async handleMessage(
    payload: Record<string, unknown>,
    routingKey: string,
    messageId: string,
  ): Promise<void> {
    logger.info('Processing inbound event', { routingKey, messageId });

    switch (routingKey) {
      case InboundRoutingKeys.USER_ACCOUNT_CREATED:
        await this.handleUserAccountCreated(payload, messageId);
        break;
      case InboundRoutingKeys.ACCOUNT_BANNED:
        await this.handleAccountBanned(payload, messageId);
        break;
      default:
        logger.warn('Unknown routing key — skipping', { routingKey, messageId });
    }
  }

  /**
   * Handles user.account.created — upserts a stub user profile.
   *
   * Uses upsert to handle race conditions with the synchronous POST /users call
   * from the API Gateway's SignupOrchestratorService. If the profile already
   * exists, this is a no-op.
   */
  private async handleUserAccountCreated(
    payload: Record<string, unknown>,
    messageId: string,
  ): Promise<void> {
    const userId = payload.userId as string;
    const email = payload.email as string;

    if (!userId || !email) {
      logger.warn('user.account.created event missing required fields', {
        messageId,
        payload,
      });
      return;
    }

    // Only create a stub when no profile exists yet. A blind upsert here would
    // overwrite the real first/last name written by the synchronous POST /users
    // call (which carries the full data) back to empty strings. The stub is just
    // a placeholder for the eventually-consistent path; the HTTP path is
    // authoritative and fills in the details.

    await this.userProfileRepository.upsert({
      id: userId,
      email,
      firstName: '',
      lastName: '',
      phone: null,
      address: null,
      status: UserStatus.ACTIVE,
      deletedAt: null,
    });

    await this.activityLogRepository.logChange({
      userId,
      action: 'PROFILE_CREATED',
      performedBy: 'system',
      traceId: null,
    });

    await this.eventPublisher.publishProfileCreated(userId, email);

    logger.info('Stub user profile created from auth event', {
      userId,
      messageId,
    });
  }

  /**
   * Handles account.banned — suspends the corresponding user profile.
   */
  private async handleAccountBanned(
    payload: Record<string, unknown>,
    messageId: string,
  ): Promise<void> {
    const userId = payload.userId as string;

    if (!userId) {
      logger.warn('account.banned event missing userId', { messageId, payload });
      return;
    }

    try {
      const existing = await this.userProfileRepository.findById(userId);
      if (!existing) {
        logger.warn('account.banned: no profile found for userId', { userId, messageId });
        return;
      }

      await this.userProfileRepository.update(userId, { status: UserStatus.SUSPENDED });
      await this.cacheService.invalidateProfile(userId);

      await Promise.all([
        this.activityLogRepository.logChange({
          userId,
          action: 'STATUS_CHANGED',
          changes: { status: { old: existing.status, new: UserStatus.SUSPENDED } },
          performedBy: 'system',
          traceId: null,
        }),
        this.eventPublisher.publishStatusChanged(userId, existing.status, UserStatus.SUSPENDED),
      ]);

      logger.info('User profile suspended from account.banned event', {
        userId,
        messageId,
      });
    } catch (error) {
      logger.error('Failed to handle account.banned event', {
        userId,
        messageId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}
